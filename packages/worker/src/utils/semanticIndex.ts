/**
 * Semantic (RAG) index for a user's desktop.
 *
 * Items are split into short passages, embedded with Workers AI and stored in
 * Vectorize (one namespace per user). Search embeds the query, asks Vectorize
 * for the nearest passages, and the agent's `searchDesktop` fuses those hits
 * with its keyword score (reciprocal rank fusion), so "receipts" finds a note
 * called "Expenses March" and long notes surface the passage that matched.
 *
 * The index is synced lazily by the user's UserDesktop DO, which owns the
 * bookkeeping (`semantic-index` in its storage: itemId → content hash + chunk
 * count). Every search diffs the live items against it, embeds what changed
 * (bounded per call, the rest continues in the background) and deletes the
 * vectors of removed or trashed items. Ids are recorded before each upsert,
 * and purge waits for a run in flight, so purge deletes every vector written;
 * if that delete fails the purge fails (and the cron retries it).
 *
 * Without the VECTORIZE or AI binding (local dev without Cloudflare
 * credentials, tests) everything reports `available: false` and search stays
 * keyword-only.
 */

import type { DesktopItem } from '../types';

/** Multilingual, 1024 dimensions. The Vectorize index must match (cosine). */
export const EMBEDDING_MODEL = '@cf/baai/bge-m3';
export const EMBEDDING_DIMENSIONS = 1024;

/** Characters per text passage and the overlap between neighbours. */
export const CHUNK_CHARS = 900;
export const CHUNK_OVERLAP = 150;
/** Passages per item (0 = the item's description, 1.. = its text). */
export const MAX_CHUNKS_PER_ITEM = 24;
/** Passages embedded per sync step (one Workers AI call each, ≤ 100). */
export const EMBED_BATCH = 48;
/** Sync steps per search before answering with what's indexed so far. */
export const MAX_BATCHES_PER_SEARCH = 2;
/** Nearest passages asked from Vectorize (topK ≤ 50 without values). */
export const QUERY_TOP_K = 30;
/** Cosine similarity below which a passage isn't related (bge-m3, measured: related 0.53–0.66, unrelated 0.39–0.47). */
export const MIN_SEMANTIC_SCORE = 0.5;

export interface IndexEntry {
  hash: string;
  chunks: number;
}

/** itemId → what's in Vectorize for it. */
export type IndexState = Record<string, IndexEntry>;

export interface ItemPassage {
  itemId: string;
  chunk: number;
  text: string;
}

export interface SemanticMatch {
  itemId: string;
  chunk: number;
  score: number;
}

export interface SemanticSearchResult {
  available: boolean;
  matches: SemanticMatch[];
  /** Items whose passages still wait to be embedded. */
  pending: number;
  reason?: string;
}

/** Vector ids are global to the index; item ids are UUIDs, so this is unique (≤ 64 bytes). */
export function vectorId(itemId: string, chunk: number): string {
  return `${itemId}:${chunk}`;
}

function clean(value: string | undefined | null): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Split text into overlapping passages, preferring to break at a paragraph,
 * sentence or word boundary near the end of each window. Linear in the input.
 */
export function chunkText(text: string, maxChunks = MAX_CHUNKS_PER_ITEM - 1): string[] {
  const source = text.replace(/\r\n?/g, '\n').trim();
  if (!source) return [];
  const chunks: string[] = [];
  let start = 0;
  while (start < source.length && chunks.length < maxChunks) {
    let end = Math.min(source.length, start + CHUNK_CHARS);
    if (end < source.length) {
      const window = source.slice(start, end);
      const floor = Math.floor(CHUNK_CHARS * 0.5);
      const breakAt = Math.max(
        window.lastIndexOf('\n\n'),
        window.lastIndexOf('. '),
        window.lastIndexOf('\n'),
      );
      if (breakAt >= floor) end = start + breakAt + 1;
      else {
        const space = window.lastIndexOf(' ');
        if (space >= floor) end = start + space;
      }
    }
    const piece = clean(source.slice(start, end));
    if (piece) chunks.push(piece);
    if (end >= source.length) break;
    start = Math.max(end - CHUNK_OVERLAP, start + 1);
  }
  return chunks;
}

/**
 * The passages an item is indexed as. Passage 0 describes the item (name,
 * kind, folder, tags, image caption and text, link); the rest are its text,
 * each prefixed with the item's name so a passage carries its context.
 * Trashed items have none.
 */
export function itemPassages(item: DesktopItem, items: Map<string, DesktopItem>): ItemPassage[] {
  if (item.isTrashed) return [];
  const folder = item.parentId ? items.get(item.parentId)?.name : undefined;
  const tags = item.userTags ?? item.imageAnalysis?.tags ?? [];
  const lines = [
    `${clean(item.name)} (${item.type}${folder ? ` in ${clean(folder)}` : ''})`,
    tags.length ? `Tags: ${tags.map(clean).join(', ')}` : '',
    item.imageAnalysis?.caption ? `Picture of: ${clean(item.imageAnalysis.caption)}` : '',
    item.imageAnalysis?.detectedText?.length ? `Text in picture: ${clean(item.imageAnalysis.detectedText.join(' ')).slice(0, 600)}` : '',
    item.url ? `Link: ${clean(item.url)}` : '',
  ].filter(Boolean);

  const passages: ItemPassage[] = [{ itemId: item.id, chunk: 0, text: lines.join('\n') }];
  const name = clean(item.name);
  chunkText(item.textContent ?? '').forEach((piece, i) => {
    passages.push({ itemId: item.id, chunk: i + 1, text: `${name}: ${piece}` });
  });
  return passages;
}

/** FNV-1a over the passages: cheap change detection, not security. */
export function passagesHash(passages: ItemPassage[]): string {
  let hash = 0x811c9dc5;
  for (const passage of passages) {
    const text = `${passage.chunk}\u0000${passage.text}\u0001`;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  }
  return `${(hash >>> 0).toString(16)}:${passages.length}`;
}

export interface SyncPlan {
  /** Items to (re-)embed, in the order they should be processed. */
  embed: Array<{ itemId: string; hash: string; passages: ItemPassage[] }>;
  /** Vector ids to delete (removed items, and chunks an edit no longer has). */
  deleteIds: string[];
  /** Items to drop from the state (deleted, trashed, or emptied). */
  forget: string[];
}

/** Diff the live items against what's indexed. Pure. */
export function planSync(items: DesktopItem[], state: IndexState): SyncPlan {
  const byId = new Map(items.map((item) => [item.id, item]));
  const plan: SyncPlan = { embed: [], deleteIds: [], forget: [] };
  const live = new Set<string>();

  // Newest first, so a big import makes the recent things searchable first.
  const ordered = [...items].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  for (const item of ordered) {
    const passages = itemPassages(item, byId);
    if (passages.length === 0) continue;
    live.add(item.id);
    const hash = passagesHash(passages);
    const indexed = state[item.id];
    if (indexed?.hash === hash) continue;
    plan.embed.push({ itemId: item.id, hash, passages });
    if (indexed && indexed.chunks > passages.length) {
      for (let c = passages.length; c < indexed.chunks; c++) plan.deleteIds.push(vectorId(item.id, c));
    }
  }

  for (const [itemId, entry] of Object.entries(state)) {
    if (live.has(itemId)) continue;
    plan.forget.push(itemId);
    for (let c = 0; c < entry.chunks; c++) plan.deleteIds.push(vectorId(itemId, c));
  }
  return plan;
}

/** Every vector id the state knows about (account purge). */
export function allVectorIds(state: IndexState): string[] {
  const ids: string[] = [];
  for (const [itemId, entry] of Object.entries(state)) {
    for (let c = 0; c < entry.chunks; c++) ids.push(vectorId(itemId, c));
  }
  return ids;
}

/** The excerpt to show for a matched passage (computed from live items; text isn't stored in Vectorize). */
export function passageExcerpt(item: DesktopItem, chunk: number, items: Map<string, DesktopItem>, max = CHUNK_CHARS): string | undefined {
  if (chunk === 0) return undefined;
  const passage = itemPassages(item, items).find((p) => p.chunk === chunk);
  if (!passage) return undefined;
  const text = passage.text.slice(clean(item.name).length + 2);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Best match per item, strongest first, above the relatedness floor. */
export function bestMatchPerItem(matches: SemanticMatch[], minScore = MIN_SEMANTIC_SCORE): SemanticMatch[] {
  const best = new Map<string, SemanticMatch>();
  for (const match of matches) {
    if (!(match.score >= minScore)) continue;
    const current = best.get(match.itemId);
    if (!current || match.score > current.score) best.set(match.itemId, match);
  }
  return [...best.values()].sort((a, b) => b.score - a.score);
}

/**
 * Reciprocal rank fusion of the keyword ranking and the semantic ranking.
 * Rank-based, so the two scores never need calibrating against each other.
 * Returns item ids, best first.
 */
export function fuseRankings(keywordIds: string[], semanticIds: string[], k = 60): string[] {
  const scores = new Map<string, number>();
  const add = (ids: string[]) => ids.forEach((id, rank) => {
    scores.set(id, (scores.get(id) ?? 0) + 1 / (k + rank + 1));
  });
  add(keywordIds);
  add(semanticIds);
  const firstSeen = new Map<string, number>();
  [...keywordIds, ...semanticIds].forEach((id, i) => { if (!firstSeen.has(id)) firstSeen.set(id, i); });
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || (firstSeen.get(a[0])! - firstSeen.get(b[0])!))
    .map(([id]) => id);
}

// ---------------------------------------------------------------------------
// I/O (used by UserDesktop)
// ---------------------------------------------------------------------------

interface EmbeddingEnv {
  AI?: Ai;
  VECTORIZE?: VectorizeIndex;
}

export function semanticIndexAvailable(env: EmbeddingEnv): env is IndexBindings {
  return Boolean(env.AI && env.VECTORIZE);
}

export async function embedTexts(ai: Ai, texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const result = await (ai as unknown as {
    run(model: string, input: { text: string[] }): Promise<{ data?: number[][] }>;
  }).run(EMBEDDING_MODEL, { text: texts });
  const vectors = result?.data;
  if (!Array.isArray(vectors) || vectors.length !== texts.length) {
    throw new Error('Embedding model returned an unexpected shape');
  }
  return vectors;
}

export async function deleteVectors(index: VectorizeIndex, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += 1000) {
    await index.deleteByIds(ids.slice(i, i + 1000));
  }
}

export interface IndexBindings {
  AI: Ai;
  VECTORIZE: VectorizeIndex;
}

export interface SyncDeps {
  env: IndexBindings;
  /** Vectorize namespace (the user's uid). */
  uid: string;
  items: DesktopItem[];
  loadState: () => Promise<IndexState>;
  saveState: (state: IndexState) => Promise<void>;
  /** False once the account was purged mid-run: stop without writing. */
  isCurrent: () => boolean;
  /** Charge the AI budget once per run that embeds; false = budget spent. */
  chargeBudget: () => Promise<boolean>;
}

/**
 * Bring the user's namespace up to date: delete stale vectors, then embed
 * changed items in at most `maxBatches` Workers AI calls. Returns how many
 * items still wait to be embedded.
 */
export async function syncIndex(deps: SyncDeps, maxBatches: number): Promise<number> {
  const { env, uid } = deps;
  const state = await deps.loadState();
  const plan = planSync(deps.items, state);
  const save = async () => {
    if (deps.isCurrent()) await deps.saveState(state);
  };

  if (plan.deleteIds.length > 0) await deleteVectors(env.VECTORIZE, plan.deleteIds);
  for (const itemId of plan.forget) delete state[itemId];
  if (plan.forget.length > 0 || plan.deleteIds.length > 0) await save();
  if (plan.embed.length === 0) return 0;
  if (!(await deps.chargeBudget())) return plan.embed.length;

  let next = 0;
  for (let batches = 0; batches < maxBatches && next < plan.embed.length; batches++) {
    const batch: SyncPlan['embed'] = [];
    let passageCount = 0;
    while (next < plan.embed.length
      && (batch.length === 0 || passageCount + plan.embed[next].passages.length <= EMBED_BATCH)) {
      passageCount += plan.embed[next].passages.length;
      batch.push(plan.embed[next++]);
    }
    const passages = batch.flatMap((entry) => entry.passages);
    const vectors = await embedTexts(env.AI, passages.map((p) => p.text));
    if (!deps.isCurrent()) return 0;
    // Record the ids BEFORE they exist in Vectorize (hash '' = not confirmed,
    // so a failed upsert is retried), so a purge always sees every vector
    // this run may have written.
    for (const entry of batch) {
      const previous = state[entry.itemId]?.chunks ?? 0;
      state[entry.itemId] = { hash: '', chunks: Math.max(previous, entry.passages.length) };
    }
    await save();
    if (!deps.isCurrent()) return 0;
    await env.VECTORIZE.upsert(passages.map((p, i) => ({
      id: vectorId(p.itemId, p.chunk),
      values: vectors[i],
      namespace: uid,
      metadata: { itemId: p.itemId, chunk: p.chunk },
    })));
    for (const entry of batch) state[entry.itemId] = { hash: entry.hash, chunks: entry.passages.length };
    await save();
  }
  return plan.embed.length - next;
}

export interface SearchDeps {
  env: IndexBindings;
  uid: string;
  items: Map<string, DesktopItem>;
  /** Runs (or joins) a sync of at most `maxBatches` batches. */
  sync: (maxBatches: number) => Promise<number>;
  /** Keeps a promise alive after the response (DurableObjectState.waitUntil). */
  waitUntil: (promise: Promise<unknown>) => void;
}

/**
 * Index on change: a save schedules one DO alarm this far out (later saves
 * don't push it back), so items are usually indexed before anyone searches
 * (Vectorize also needs ~1 minute before new vectors are queryable).
 */
export const BACKGROUND_DELAY_MS = 2 * 60 * 1000;
/** Batches per alarm run; leftovers schedule another alarm. */
export const ALARM_BATCHES = 10;
/**
 * Alarm runs that embed, per user per UTC day. Background indexing has its
 * own allowance instead of spending the chat's AI budget (embeddings cost a
 * tiny fraction of a chat turn); searches still charge the chat budget.
 */
export const BACKGROUND_RUNS_PER_DAY = 48;

export interface BackgroundAllowance {
  day: string;
  runs: number;
}

/** Take one background run from today's allowance. Pure. */
export function takeBackgroundRun(
  record: BackgroundAllowance | undefined,
  now: number,
  limit = BACKGROUND_RUNS_PER_DAY,
): { allowed: boolean; record: BackgroundAllowance } {
  const day = new Date(now).toISOString().slice(0, 10);
  const runs = record?.day === day ? record.runs : 0;
  if (runs >= limit) return { allowed: false, record: { day, runs } };
  return { allowed: true, record: { day, runs: runs + 1 } };
}

export function msUntilNextUtcDay(now: number): number {
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  return next.getTime() - now;
}

/** Background batches per search once the answer is out. */
export const BACKGROUND_BATCHES = 20;

/** Sync (bounded), embed the query, and return the live, untrashed matches. */
export async function searchIndex(deps: SearchDeps, rawQuery: string): Promise<SemanticSearchResult> {
  const query = rawQuery.replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!query) return { available: true, matches: [], pending: 0 };

  let pending = 0;
  try {
    pending = await deps.sync(MAX_BATCHES_PER_SEARCH);
    if (pending > 0) {
      deps.waitUntil(deps.sync(BACKGROUND_BATCHES).catch((error) => {
        console.error('Semantic index sync failed:', error);
      }));
    }
  } catch (error) {
    // Search whatever is indexed already.
    console.error('Semantic index sync failed:', error);
  }

  try {
    const [vector] = await embedTexts(deps.env.AI, [query]);
    const result = await deps.env.VECTORIZE.query(vector, {
      topK: QUERY_TOP_K,
      namespace: deps.uid,
      returnMetadata: 'none',
    });
    const matches: SemanticMatch[] = [];
    for (const match of result.matches) {
      const split = match.id.lastIndexOf(':');
      if (split <= 0) continue;
      const itemId = match.id.slice(0, split);
      const chunk = Number(match.id.slice(split + 1));
      const item = deps.items.get(itemId);
      if (!item || item.isTrashed || !Number.isInteger(chunk)) continue;
      matches.push({ itemId, chunk, score: match.score });
    }
    return { available: true, matches, pending };
  } catch (error) {
    console.error('Semantic search failed:', error);
    return { available: false, matches: [], pending, reason: 'Semantic search failed.' };
  }
}
