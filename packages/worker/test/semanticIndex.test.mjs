// Semantic (RAG) desktop index: passages, sync planning, rank fusion, and the
// UserDesktop sync/search/purge loop against fake Workers AI + Vectorize.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { describe, it } from 'node:test';

register(new URL('./tsModuleHooks.mjs', import.meta.url));
const {
  CHUNK_CHARS,
  MAX_CHUNKS_PER_ITEM,
  EMBED_BATCH,
  EMBEDDING_DIMENSIONS,
  chunkText,
  itemPassages,
  passagesHash,
  planSync,
  allVectorIds,
  bestMatchPerItem,
  fuseRankings,
  passageExcerpt,
  vectorId,
  syncIndex,
  searchIndex,
  takeBackgroundRun,
  msUntilNextUtcDay,
  BACKGROUND_RUNS_PER_DAY,
} = await import('../src/utils/semanticIndex.ts');

const note = (id, name, textContent, extra = {}) => ({
  id, type: 'text', name, parentId: null, isPublic: false, textContent, updatedAt: 1, ...extra,
});

describe('chunkText', () => {
  it('splits long text into overlapping passages at sentence boundaries', () => {
    const text = Array.from({ length: 80 }, (_, i) => `Sentence number ${i} is here.`).join(' ');
    const chunks = chunkText(text);
    assert.ok(chunks.length > 1);
    for (const chunk of chunks) {
      assert.ok(chunk.length <= CHUNK_CHARS, `chunk of ${chunk.length}`);
      assert.match(chunk, /\.$/, 'ends at a sentence boundary');
    }
    // Neighbours overlap, so a sentence on a boundary is whole in one of them.
    assert.ok(chunks[1].startsWith('Sentence') || chunks[1].includes('Sentence'));
    const tail = chunks[0].slice(-60);
    assert.ok(chunks[1].includes(tail.slice(tail.indexOf('Sentence'))), 'second passage repeats the end of the first');
  });

  it('caps passages per item and handles empty and unbroken text', () => {
    assert.deepEqual(chunkText(''), []);
    assert.deepEqual(chunkText('   \n '), []);
    const huge = 'x'.repeat(CHUNK_CHARS * 100);
    const chunks = chunkText(huge);
    assert.equal(chunks.length, MAX_CHUNKS_PER_ITEM - 1);
    assert.ok(chunks.every((c) => c.length <= CHUNK_CHARS));
  });
});

describe('itemPassages', () => {
  it('describes the item in passage 0 and its text after, each passage naming the item', () => {
    const folder = { id: 'f', type: 'folder', name: 'Trips', parentId: null, updatedAt: 1 };
    const image = {
      id: 'img', type: 'image', name: 'beach.png', parentId: 'f', updatedAt: 1,
      imageAnalysis: { status: 'complete', caption: 'a sunset over the sea', tags: ['beach'], detectedText: ['HOTEL MAR'] },
    };
    const text = note('n', 'Packing list', 'Sunscreen and a hat.');
    const byId = new Map([folder, image, text].map((i) => [i.id, i]));

    const [description] = itemPassages(image, byId);
    assert.equal(description.chunk, 0);
    assert.match(description.text, /beach\.png \(image in Trips\)/);
    assert.match(description.text, /Tags: beach/);
    assert.match(description.text, /Picture of: a sunset over the sea/);
    assert.match(description.text, /Text in picture: HOTEL MAR/);

    const passages = itemPassages(text, byId);
    assert.equal(passages.length, 2);
    assert.equal(passages[1].text, 'Packing list: Sunscreen and a hat.');
    assert.deepEqual(itemPassages({ ...text, isTrashed: true }, byId), []);
  });
});

describe('planSync', () => {
  const items = [note('a', 'A', 'alpha'), note('b', 'B', 'beta', { updatedAt: 5 })];
  const byId = new Map(items.map((i) => [i.id, i]));
  const indexed = (item) => {
    const passages = itemPassages(item, byId);
    return { hash: passagesHash(passages), chunks: passages.length };
  };

  it('embeds new items newest first and nothing once they are indexed', () => {
    const plan = planSync(items, {});
    assert.deepEqual(plan.embed.map((e) => e.itemId), ['b', 'a']);
    assert.deepEqual(plan.deleteIds, []);

    const state = { a: indexed(items[0]), b: indexed(items[1]) };
    const clean = planSync(items, state);
    assert.deepEqual(clean, { embed: [], deleteIds: [], forget: [] });
  });

  it('re-embeds edits, deletes chunks an edit dropped, and forgets removed or trashed items', () => {
    const long = note('a', 'A', 'word '.repeat(600));
    const state = {
      a: indexed(long),
      b: indexed(items[1]),
      gone: { hash: 'x', chunks: 2 },
    };
    assert.ok(state.a.chunks > 2);
    const edited = [note('a', 'A', 'short now'), { ...items[1], isTrashed: true }];
    const plan = planSync(edited, state);
    assert.deepEqual(plan.embed.map((e) => e.itemId), ['a']);
    assert.deepEqual(plan.forget.sort(), ['b', 'gone']);
    const expected = [
      ...Array.from({ length: state.a.chunks - 2 }, (_, i) => vectorId('a', i + 2)),
      vectorId('b', 0), vectorId('b', 1), vectorId('gone', 0), vectorId('gone', 1),
    ];
    assert.deepEqual(plan.deleteIds.sort(), expected.sort());
    assert.deepEqual(allVectorIds({ gone: { hash: 'x', chunks: 2 } }), ['gone:0', 'gone:1']);
  });
});

describe('ranking', () => {
  it('keeps the best passage per item above the floor', () => {
    const best = bestMatchPerItem([
      { itemId: 'a', chunk: 0, score: 0.5 },
      { itemId: 'a', chunk: 3, score: 0.8 },
      { itemId: 'b', chunk: 0, score: 0.1 },
      { itemId: 'c', chunk: 1, score: 0.6 },
    ]);
    assert.deepEqual(best, [{ itemId: 'a', chunk: 3, score: 0.8 }, { itemId: 'c', chunk: 1, score: 0.6 }]);
  });

  it('fuses rankings: items in both lists win, then by rank', () => {
    assert.deepEqual(fuseRankings(['k1', 'both', 'k2'], ['s1', 'both']), ['both', 'k1', 's1', 'k2']);
    assert.deepEqual(fuseRankings(['a', 'b'], []), ['a', 'b']);
  });

  it('excerpts the matched text passage, not the description', () => {
    const item = note('n', 'Notes', 'First part.');
    const byId = new Map([[item.id, item]]);
    assert.equal(passageExcerpt(item, 0, byId), undefined);
    assert.equal(passageExcerpt(item, 1, byId), 'First part.');
    assert.equal(passageExcerpt(item, 9, byId), undefined);
  });
});

// ---------------------------------------------------------------------------
// Sync / search loop with fake Workers AI + Vectorize, wired the way
// UserDesktop wires it (one run at a time, purge generation, waitUntil).
// ---------------------------------------------------------------------------

/** Embeds by keyword buckets so "nearest" is predictable. */
function fakeEmbed(text) {
  const vector = new Array(EMBEDDING_DIMENSIONS).fill(0);
  const lower = text.toLowerCase();
  if (/receipt|expense|taxi|invoice|cost/.test(lower)) vector[0] = 1;
  if (/poem|rose|verse/.test(lower)) vector[1] = 1;
  vector[2] = 0.05; // never a zero vector
  return vector;
}

function fakeBindings() {
  const vectors = new Map();
  const calls = { embed: 0, embeddedTexts: 0 };
  const cosine = (a, b) => {
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] ** 2; nb += b[i] ** 2; }
    return dot / Math.sqrt(na * nb);
  };
  const env = {
    AI: {
      async run(model, input) {
        assert.equal(model, '@cf/baai/bge-m3');
        assert.ok(input.text.length <= 100);
        calls.embed++;
        calls.embeddedTexts += input.text.length;
        return { data: input.text.map(fakeEmbed) };
      },
    },
    VECTORIZE: {
      async upsert(list) {
        for (const v of list) {
          assert.ok(new TextEncoder().encode(v.id).length <= 64);
          vectors.set(v.id, v);
        }
      },
      async deleteByIds(ids) {
        assert.ok(ids.length <= 1000);
        for (const id of ids) vectors.delete(id);
      },
      async query(vector, options) {
        const matches = [...vectors.values()]
          .filter((v) => v.namespace === options.namespace)
          .map((v) => ({ id: v.id, score: cosine(vector, v.values) }))
          .sort((a, b) => b.score - a.score)
          .slice(0, options.topK);
        return { matches, count: matches.length };
      },
    },
  };
  return { env, vectors, calls };
}

/** A stand-in for UserDesktop's semantic plumbing. */
function makeDesktop(items, bindings, { budget = true, uid = 'user-1' } = {}) {
  const live = new Map(items.map((i) => [i.id, i]));
  const storage = new Map();
  const background = [];
  let run = null;
  let generation = 0;
  let charges = 0;
  const sync = (maxBatches) => {
    if (run) return run;
    const mine = generation;
    run = syncIndex({
      env: bindings.env,
      uid,
      items: [...live.values()],
      loadState: async () => structuredClone(storage.get('semantic-index') ?? {}),
      saveState: async (state) => { storage.set('semantic-index', structuredClone(state)); },
      isCurrent: () => mine === generation,
      chargeBudget: async () => { charges++; return budget; },
    }, maxBatches).finally(() => { run = null; });
    return run;
  };
  return {
    live,
    storage,
    background,
    charges: () => charges,
    search: (query) => searchIndex({ env: bindings.env, uid, items: live, sync, waitUntil: (p) => background.push(p) }, query),
    purge: async () => {
      // Mirrors UserDesktop.purgeAll: stop writes, wait for a run in flight.
      generation++;
      if (run) await run.catch(() => undefined);
      const state = storage.get('semantic-index') ?? {};
      await bindings.env.VECTORIZE.deleteByIds(allVectorIds(state));
      storage.clear();
    },
  };
}

describe('semantic sync and search', () => {
  it('indexes lazily, finds by meaning, and only re-embeds what changed', async () => {
    const bindings = fakeBindings();
    const items = [
      note('11111111-1111-4111-8111-111111111111', 'Expenses March', 'Taxi 42 euros, hotel 180.'),
      note('22222222-2222-4222-8222-222222222222', 'poem.txt', 'roses are red'),
    ];
    const desktop = makeDesktop(items, bindings);

    const first = await desktop.search('receipts');
    assert.equal(first.available, true);
    assert.equal(first.pending, 0);
    assert.equal(first.matches[0].itemId, items[0].id);
    assert.equal(desktop.charges(), 1, 'one AI budget charge for the sync');
    assert.equal(bindings.vectors.size, 4, 'description + text passage per note');
    for (const v of bindings.vectors.values()) assert.equal(v.namespace, 'user-1');
    assert.deepEqual(Object.keys(desktop.storage.get('semantic-index')).sort(), items.map((i) => i.id).sort());

    const embedsBefore = bindings.calls.embeddedTexts;
    await desktop.search('invoice');
    assert.equal(bindings.calls.embeddedTexts, embedsBefore + 1, 'only the query is embedded when nothing changed');
    assert.equal(desktop.charges(), 1, 'no budget charge without new passages');

    desktop.live.set(items[1].id, { ...items[1], textContent: 'a new verse' });
    await desktop.search('poem');
    assert.equal(bindings.calls.embeddedTexts, embedsBefore + 1 + 2 + 1, 'the edited note (2 passages) + the query');
  });

  it('drops vectors of trashed items, skips them in results, and purge deletes everything', async () => {
    const bindings = fakeBindings();
    const id = '33333333-3333-4333-8333-333333333333';
    const desktop = makeDesktop([note(id, 'Invoice', 'cost 10')], bindings);
    await desktop.search('invoice');
    assert.equal(bindings.vectors.size, 2);

    desktop.live.get(id).isTrashed = true;
    const after = await desktop.search('invoice');
    assert.deepEqual(after.matches, []);
    assert.equal(bindings.vectors.size, 0);
    assert.deepEqual(desktop.storage.get('semantic-index'), {});

    desktop.live.get(id).isTrashed = false;
    await desktop.search('invoice');
    assert.equal(bindings.vectors.size, 2);
    await desktop.purge();
    assert.equal(bindings.vectors.size, 0);
  });

  it('a run that was in flight during purge writes nothing back', async () => {
    const bindings = fakeBindings();
    const desktop = makeDesktop([note('66666666-6666-4666-8666-666666666666', 'Invoice', 'cost')], bindings);
    const realRun = bindings.env.AI.run;
    let release;
    bindings.env.AI.run = async (...args) => { await new Promise((r) => { release = r; }); return realRun(...args); };
    const pending = desktop.search('invoice');
    await new Promise((r) => setTimeout(r, 0));
    const purging = desktop.purge(); // waits for the run in flight
    bindings.env.AI.run = realRun;
    release();
    await Promise.all([pending, purging]);
    assert.equal(desktop.storage.size, 0);
    assert.equal(bindings.vectors.size, 0);
  });

  it('purge during an upsert in flight still deletes that upsert\u2019s vectors', async () => {
    const bindings = fakeBindings();
    const desktop = makeDesktop([note('88888888-8888-4888-8888-888888888888', 'Invoice', 'cost')], bindings);
    const realUpsert = bindings.env.VECTORIZE.upsert;
    let release;
    let started;
    const upserting = new Promise((r) => { started = r; });
    bindings.env.VECTORIZE.upsert = async (list) => {
      started();
      await new Promise((r) => { release = r; });
      return realUpsert(list);
    };
    const searching = desktop.search('invoice');
    await upserting;
    const purging = desktop.purge();
    release();
    await Promise.all([searching, purging]);
    assert.equal(bindings.vectors.size, 0, 'no orphaned vectors');
    assert.equal(desktop.storage.size, 0);
  });

  it('a failed upsert stays recorded and is retried on the next search', async () => {
    const bindings = fakeBindings();
    const id = '99999999-9999-4999-8999-999999999999';
    const desktop = makeDesktop([note(id, 'Invoice', 'cost')], bindings);
    const realUpsert = bindings.env.VECTORIZE.upsert;
    bindings.env.VECTORIZE.upsert = async () => { throw new Error('vectorize down'); };
    await desktop.search('invoice');
    assert.deepEqual(desktop.storage.get('semantic-index')[id], { hash: '', chunks: 2 });
    bindings.env.VECTORIZE.upsert = realUpsert;
    const retry = await desktop.search('invoice');
    assert.equal(retry.matches[0].itemId, id);
    assert.notEqual(desktop.storage.get('semantic-index')[id].hash, '');
  });

  it('indexes big desktops in bounded steps and keeps going in the background', async () => {
    const bindings = fakeBindings();
    const items = Array.from({ length: 120 }, (_, i) => note(
      `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, `Note ${i}`, `expense line ${i}`, { updatedAt: i },
    ));
    const desktop = makeDesktop(items, bindings);

    const first = await desktop.search('receipts');
    // Two passages per note, 48 passages per batch, two batches before answering.
    assert.equal(first.pending, 120 - 2 * (EMBED_BATCH / 2), 'reports items still waiting');
    assert.ok(first.matches.some((m) => m.itemId === items.at(-1).id), 'newest first');

    await Promise.all(desktop.background);
    const done = await desktop.search('receipts');
    assert.equal(done.pending, 0);
    assert.equal(Object.keys(desktop.storage.get('semantic-index')).length, 120);
  });

  it('does not embed when the AI budget is spent, and survives an embedding failure', async () => {
    const broke = fakeBindings();
    const desktop = makeDesktop([note('55555555-5555-4555-8555-555555555555', 'Invoice', 'cost')], broke, { budget: false });
    const result = await desktop.search('invoice');
    assert.equal(result.available, true);
    assert.equal(result.pending, 1);
    assert.equal(broke.vectors.size, 0);

    const failing = fakeBindings();
    failing.env.AI.run = async () => { throw new Error('upstream down'); };
    const down = makeDesktop([note('77777777-7777-4777-8777-777777777777', 'x', 'y')], failing);
    const answer = await down.search('x');
    assert.equal(answer.available, false);
    assert.deepEqual(answer.matches, []);
    assert.deepEqual(await down.search('   '), { available: true, matches: [], pending: 0 });
  });
});

describe('background indexing allowance', () => {
  const noon = Date.UTC(2026, 11, 1, 12, 0, 0);
  it('counts runs per UTC day and refuses past the limit', () => {
    let record;
    for (let i = 0; i < BACKGROUND_RUNS_PER_DAY; i++) {
      const taken = takeBackgroundRun(record, noon);
      assert.equal(taken.allowed, true);
      record = taken.record;
    }
    assert.deepEqual(record, { day: '2026-12-01', runs: BACKGROUND_RUNS_PER_DAY });
    assert.equal(takeBackgroundRun(record, noon).allowed, false);
    // A new day starts fresh.
    const tomorrow = takeBackgroundRun(record, noon + 24 * 3600 * 1000);
    assert.deepEqual(tomorrow, { allowed: true, record: { day: '2026-12-02', runs: 1 } });
    assert.equal(takeBackgroundRun(undefined, noon, 0).allowed, false);
  });

  it('knows how long until the next UTC day', () => {
    assert.equal(msUntilNextUtcDay(noon), 12 * 3600 * 1000);
    assert.equal(msUntilNextUtcDay(Date.UTC(2026, 11, 31, 23, 59, 0)), 60 * 1000);
  });
});
