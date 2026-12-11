/**
 * Social / Messenger API routes — Friends, 1-on-1 DMs (friends-only),
 * and official EternalOS Updates broadcast channel (admin-only posting).
 */

import type { Env } from '../index';
import type { AuthContext } from '../middleware/auth';
import { sanitizePlainText, sanitizeUsername } from '../utils/sanitize';
import { checkWebUrl, decodeEntities } from '../utils/webPage';

function getHub(env: Env): DurableObjectStub {
  return env.SOCIAL_HUB.get(env.SOCIAL_HUB.idFromName('global'));
}

export function isSocialAdmin(env: Env, username: string): boolean {
  const raw = env.ADMIN_USERNAMES || 'meow';
  const admins = raw
    .split(',')
    .map((u) => u.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);
  return admins.includes(username.trim().toLowerCase());
}

async function resolveUserByUid(
  env: Env,
  uid: string
): Promise<{ uid: string; username: string } | null> {
  if (!uid) return null;
  const uidIdxRaw = await env.AUTH_KV.get(`uid:${uid}`);
  if (!uidIdxRaw) return null;
  try {
    const uidIdx = JSON.parse(uidIdxRaw) as { email?: string };
    if (!uidIdx.email) return null;
    const userRaw = await env.AUTH_KV.get(`user:${uidIdx.email}`);
    if (!userRaw) return null;
    const user = JSON.parse(userRaw) as { uid: string; username: string; deletedAt?: number };
    if (user.deletedAt) return null;
    return { uid: user.uid, username: user.username };
  } catch {
    return null;
  }
}

async function resolveUserByUsername(
  env: Env,
  rawUsername: string
): Promise<{ uid: string; username: string } | null> {
  const normalized = sanitizeUsername(rawUsername.replace(/^@/, ''));
  if (!normalized) return null;
  const idxRaw = await env.AUTH_KV.get(`username:${normalized}`);
  if (!idxRaw) return null;
  try {
    const idx = JSON.parse(idxRaw) as { uid?: string };
    if (!idx.uid) return null;
    const resolved = await resolveUserByUid(env, idx.uid);
    if (!resolved) return null;
    return { uid: resolved.uid, username: resolved.username || normalized };
  } catch {
    return null;
  }
}

async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function hubPost(env: Env, path: string, payload: Record<string, unknown>): Promise<Response> {
  const stub = getHub(env);
  return stub.fetch(
    new Request(`http://internal${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  );
}

/** GET /api/social/overview */
export async function handleSocialOverview(
  _request: Request,
  env: Env,
  auth: AuthContext
): Promise<Response> {
  const res = await hubPost(env, '/overview', { uid: auth.uid, username: auth.username });
  if (!res.ok) return res;
  const data = (await res.json()) as Record<string, unknown>;
  return Response.json({
    ...data,
    isAdmin: isSocialAdmin(env, auth.username),
  });
}

/** POST /api/social/friends/request { username } */
export async function handleFriendRequest(
  request: Request,
  env: Env,
  auth: AuthContext
): Promise<Response> {
  const body = await readJsonObject(request);
  if (!body) {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (typeof body.username !== 'string' || !body.username.trim()) {
    return Response.json({ error: 'Please enter a username.' }, { status: 400 });
  }
  const target = await resolveUserByUsername(env, body.username);
  if (!target) {
    return Response.json({ error: `User @${body.username.replace(/^@/, '').trim()} not found.` }, { status: 404 });
  }
  return hubPost(env, '/friends/request', {
    fromUid: auth.uid,
    fromUsername: auth.username,
    toUid: target.uid,
    toUsername: target.username,
  });
}

/** POST /api/social/friends/accept { uid } */
export async function handleFriendAccept(
  request: Request,
  env: Env,
  auth: AuthContext
): Promise<Response> {
  let body: { uid?: unknown };
  try {
    body = (await request.json()) as { uid?: unknown };
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (typeof body.uid !== 'string' || !body.uid.trim()) {
    return Response.json({ error: 'Missing user id.' }, { status: 400 });
  }
  return hubPost(env, '/friends/accept', { uid: auth.uid, fromUid: body.uid.trim() });
}

/** POST /api/social/friends/decline { uid } */
export async function handleFriendDecline(
  request: Request,
  env: Env,
  auth: AuthContext
): Promise<Response> {
  let body: { uid?: unknown };
  try {
    body = (await request.json()) as { uid?: unknown };
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (typeof body.uid !== 'string' || !body.uid.trim()) {
    return Response.json({ error: 'Missing user id.' }, { status: 400 });
  }
  return hubPost(env, '/friends/decline', { uid: auth.uid, otherUid: body.uid.trim() });
}

/** DELETE /api/social/friends/:uid */
export async function handleFriendRemove(
  _request: Request,
  env: Env,
  auth: AuthContext,
  friendUid: string
): Promise<Response> {
  if (!friendUid || friendUid.includes('/')) {
    return Response.json({ error: 'Invalid friend id.' }, { status: 400 });
  }
  return hubPost(env, '/friends/remove', { uid: auth.uid, friendUid });
}

/** POST /api/social/friends/block { uid } */
export async function handleFriendBlock(
  request: Request,
  env: Env,
  auth: AuthContext
): Promise<Response> {
  let body: { uid?: unknown };
  try {
    body = (await request.json()) as { uid?: unknown };
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (typeof body.uid !== 'string' || !body.uid.trim()) {
    return Response.json({ error: 'Missing user id.' }, { status: 400 });
  }
  const target = await resolveUserByUid(env, body.uid.trim());
  return hubPost(env, '/friends/block', {
    uid: auth.uid,
    username: auth.username,
    targetUid: body.uid.trim(),
    targetUsername: target?.username ?? 'user',
  });
}

/** POST /api/social/friends/unblock { uid } */
export async function handleFriendUnblock(
  request: Request,
  env: Env,
  auth: AuthContext
): Promise<Response> {
  let body: { uid?: unknown };
  try {
    body = (await request.json()) as { uid?: unknown };
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (typeof body.uid !== 'string' || !body.uid.trim()) {
    return Response.json({ error: 'Missing user id.' }, { status: 400 });
  }
  return hubPost(env, '/friends/unblock', { uid: auth.uid, targetUid: body.uid.trim() });
}

/** GET /api/social/messages/:friendUid */
export async function handleListMessages(
  _request: Request,
  env: Env,
  auth: AuthContext,
  friendUid: string
): Promise<Response> {
  if (!friendUid || friendUid.includes('/')) {
    return Response.json({ error: 'Invalid friend id.' }, { status: 400 });
  }
  return hubPost(env, '/messages/list', { uid: auth.uid, friendUid });
}

/** POST /api/social/messages/:friendUid { body } */
export async function handleSendMessage(
  request: Request,
  env: Env,
  auth: AuthContext,
  friendUid: string
): Promise<Response> {
  if (!friendUid || friendUid.includes('/')) {
    return Response.json({ error: 'Invalid friend id.' }, { status: 400 });
  }
  const body = await readJsonObject(request);
  if (!body) {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (typeof body.body !== 'string' || !body.body.trim()) {
    return Response.json({ error: 'Message cannot be empty.' }, { status: 400 });
  }
  const clean = sanitizePlainText(body.body, 1000);
  if (!clean.trim()) {
    return Response.json({ error: 'Message cannot be empty.' }, { status: 400 });
  }
  return hubPost(env, '/messages/send', {
    uid: auth.uid,
    username: auth.username,
    friendUid,
    body: clean,
  });
}

/** POST /api/social/announcements/read */
export async function handleReadAnnouncements(
  _request: Request,
  env: Env,
  auth: AuthContext
): Promise<Response> {
  return hubPost(env, '/announcements/read', { uid: auth.uid });
}

/** POST /api/social/announcements { title, body, tag?, pinned? } (admin only) */
export async function handleCreateAnnouncement(
  request: Request,
  env: Env,
  auth: AuthContext
): Promise<Response> {
  if (!isSocialAdmin(env, auth.username)) {
    return Response.json({ error: 'Only EternalOS admins can post updates.' }, { status: 403 });
  }
  const body = await readJsonObject(request);
  if (!body) {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (typeof body.title !== 'string' || typeof body.body !== 'string') {
    return Response.json({ error: 'Title and body are required.' }, { status: 400 });
  }
  const cleanTitle = sanitizePlainText(body.title, 120);
  const cleanBody = sanitizePlainText(body.body, 2000);
  const tag =
    body.tag === 'feature' || body.tag === 'fix' || body.tag === 'event' ? body.tag : 'update';
  return hubPost(env, '/announcements/create', {
    title: cleanTitle,
    body: cleanBody,
    tag,
    authorUid: auth.uid,
    authorUsername: auth.username,
    pinned: Boolean(body.pinned),
  });
}

/** DELETE /api/social/announcements/:id (admin only) */
export async function handleDeleteAnnouncement(
  _request: Request,
  env: Env,
  auth: AuthContext,
  id: string
): Promise<Response> {
  if (!isSocialAdmin(env, auth.username)) {
    return Response.json({ error: 'Only EternalOS admins can delete updates.' }, { status: 403 });
  }
  if (!id || id.includes('/')) {
    return Response.json({ error: 'Invalid announcement id.' }, { status: 400 });
  }
  return hubPost(env, '/announcements/delete', { id });
}

const PREVIEW_MAX_BYTES = 64 * 1024;
const PREVIEW_MAX_REDIRECTS = 3;

function extractMetaMap(html: string): { title?: string; meta: Record<string, string> } {
  const headEnd = html.toLowerCase().indexOf('</head>');
  const slice = headEnd !== -1 ? html.slice(0, headEnd + 7) : html.slice(0, PREVIEW_MAX_BYTES);
  const meta: Record<string, string> = {};

  let pos = 0;
  while (pos < slice.length) {
    const start = slice.indexOf('<meta', pos);
    if (start === -1) break;
    const end = slice.indexOf('>', start + 5);
    if (end === -1) break;
    const tag = slice.slice(start + 5, end);
    pos = end + 1;

    const keyMatch = /\b(?:property|name)\s*=\s*(?:"([^"]{1,80})"|'([^']{1,80})')/i.exec(tag);
    const valMatch = /\bcontent\s*=\s*(?:"([^"]{1,600})"|'([^']{1,600})')/i.exec(tag);
    const key = (keyMatch?.[1] ?? keyMatch?.[2] ?? '').trim().toLowerCase();
    const val = (valMatch?.[1] ?? valMatch?.[2] ?? '').trim();
    if (key && val && !meta[key]) {
      meta[key] = decodeEntities(val);
    }
  }

  let title: string | undefined;
  const lower = slice.toLowerCase();
  const titleStart = lower.indexOf('<title');
  if (titleStart !== -1) {
    const gt = slice.indexOf('>', titleStart + 6);
    const titleEnd = gt !== -1 ? lower.indexOf('</title>', gt + 1) : -1;
    if (gt !== -1 && titleEnd !== -1 && titleEnd - gt < 500) {
      title = decodeEntities(slice.slice(gt + 1, titleEnd).replace(/\s+/g, ' ').trim());
    }
  }

  return { title, meta };
}

/** GET /api/social/link-preview?url=... */
export async function handleLinkPreview(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const rawTarget = reqUrl.searchParams.get('url') || '';
  const initialCheck = checkWebUrl(rawTarget);
  if (!initialCheck.ok) {
    return Response.json({ error: initialCheck.reason }, { status: 400 });
  }

  let currentUrl = initialCheck.url;
  let response: Response | null = null;
  try {
    for (let hop = 0; hop <= PREVIEW_MAX_REDIRECTS; hop += 1) {
      const res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': 'EternalOS-LinkPreview/1.0 (+https://eternalos.me)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
        },
        signal: AbortSignal.timeout(4500),
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc || hop === PREVIEW_MAX_REDIRECTS) {
          return Response.json({ error: 'Too many redirects' }, { status: 400 });
        }
        let nextRaw: string;
        try {
          nextRaw = new URL(loc, currentUrl).toString();
        } catch {
          return Response.json({ error: 'Invalid redirect URL' }, { status: 400 });
        }
        const nextCheck = checkWebUrl(nextRaw);
        if (!nextCheck.ok) {
          return Response.json({ error: nextCheck.reason }, { status: 400 });
        }
        currentUrl = nextCheck.url;
        continue;
      }

      response = res;
      break;
    }
  } catch {
    return Response.json({ error: 'Could not reach link' }, { status: 502 });
  }

  if (!response || !response.ok) {
    return Response.json({ error: 'Preview unavailable' }, { status: 404 });
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
    return Response.json({ error: 'Not an HTML page' }, { status: 404 });
  }

  let html = '';
  try {
    const reader = response.body?.getReader();
    if (reader) {
      const decoder = new TextDecoder();
      let received = 0;
      while (received < PREVIEW_MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        received += value.byteLength;
        html += decoder.decode(value, { stream: true });
        if (html.toLowerCase().includes('</head>')) break;
      }
      await reader.cancel().catch(() => {});
    } else {
      html = (await response.text()).slice(0, PREVIEW_MAX_BYTES);
    }
  } catch {
    return Response.json({ error: 'Could not read page' }, { status: 502 });
  }

  const { title: rawTitle, meta } = extractMetaMap(html);
  const title = sanitizePlainText(meta['og:title'] || meta['twitter:title'] || rawTitle || '', 160);
  const description = sanitizePlainText(
    meta['og:description'] || meta['twitter:description'] || meta['description'] || '',
    240
  );
  const siteName = sanitizePlainText(meta['og:site_name'] || '', 80);

  let image: string | null = null;
  const rawImg = meta['og:image'] || meta['twitter:image'];
  if (rawImg) {
    try {
      const resolved = new URL(rawImg, currentUrl).toString();
      const imgCheck = checkWebUrl(resolved);
      if (imgCheck.ok) image = imgCheck.url.toString();
    } catch {
      image = null;
    }
  }

  if (!title && !description && !image) {
    return Response.json({ error: 'No preview metadata found' }, { status: 404 });
  }

  return Response.json(
    {
      url: currentUrl.toString(),
      domain: currentUrl.hostname.replace(/^www\./, ''),
      title: title || currentUrl.hostname.replace(/^www\./, ''),
      description: description || null,
      image,
      siteName: siteName || null,
    },
    {
      headers: {
        'Cache-Control': 'private, max-age=3600',
      },
    }
  );
}
