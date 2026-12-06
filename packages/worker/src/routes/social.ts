/**
 * Social / Messenger API routes — Friends, 1-on-1 DMs (friends-only),
 * and official EternalOS Updates broadcast channel (admin-only posting).
 */

import type { Env } from '../index';
import type { AuthContext } from '../middleware/auth';
import { sanitizeText, sanitizeUsername } from '../utils/sanitize';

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
  let body: { username?: unknown };
  try {
    body = (await request.json()) as { username?: unknown };
  } catch {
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
  let body: { body?: unknown };
  try {
    body = (await request.json()) as { body?: unknown };
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (typeof body.body !== 'string' || !body.body.trim()) {
    return Response.json({ error: 'Message cannot be empty.' }, { status: 400 });
  }
  const clean = sanitizeText(body.body).slice(0, 1000);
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
  let body: { title?: unknown; body?: unknown; tag?: unknown; pinned?: unknown };
  try {
    body = (await request.json()) as { title?: unknown; body?: unknown; tag?: unknown; pinned?: unknown };
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (typeof body.title !== 'string' || typeof body.body !== 'string') {
    return Response.json({ error: 'Title and body are required.' }, { status: 400 });
  }
  const cleanTitle = sanitizeText(body.title).slice(0, 120);
  const cleanBody = sanitizeText(body.body).slice(0, 2000);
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
