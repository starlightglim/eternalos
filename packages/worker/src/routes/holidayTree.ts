/**
 * Holiday Tree route
 *
 *   POST /api/holiday-tree/:ownerUid/:itemId — hang a trinket with a secret message
 *
 * Auth policy: 'none' (visitors decorate the owner's public Holiday Tree).
 * Secret messages are stored in UserDesktop DO and redacted server-side until
 * the tree's `unlockAt` timestamp (defaults to Jan 1st) is reached.
 */

import type { Env } from '../index';
import type { HolidayTrinketKind } from '@eternalos/contracts';
import { checkRateLimit, type RateLimitConfig, type RateLimitResult } from '../middleware/rateLimit';
import type { RouteContext } from './router';
import { isAccountSoftDeleted } from './visit';

export const TREE_AUTHOR_MAX = 40;
export const TREE_MESSAGE_MAX = 300;
export const TREE_MAX_PER_HOUR = 30;
export const TREE_MAX_PER_DAY = 100;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MAX_PARAM_LENGTH = 256;

export const VALID_TRINKETS: ReadonlySet<HolidayTrinketKind> = new Set([
  'star',
  'bauble-red',
  'bauble-gold',
  'bauble-blue',
  'candy-cane',
  'bell',
  'gift',
  'snowflake',
  'bow',
  'cat',
  'gingerbread',
  'stocking',
  'custom',
]);

export function isSafeCustomTrinketUrl(url: unknown): url is string {
  if (typeof url !== 'string' || url.length === 0 || url.length > 512) return false;
  if (url.includes('..') || url.includes('\\')) return false;
  if (/^builtin:[a-z0-9_-]{1,40}$/i.test(url)) return true;
  if (/^\/api\/sticker-book\/[A-Za-z0-9._~/%-]+$/.test(url)) return true;
  return false;
}

type ValidOrnamentInput = {
  author: string;
  trinket: HolidayTrinketKind;
  customTrinketUrl?: string;
  message: string;
  x?: number;
  y?: number;
};

export function validateHolidayOrnament(body: unknown): ValidOrnamentInput | { error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Name, trinket, and secret message are required' };
  }
  const { author, trinket, customTrinketUrl, message, x, y } = body as Record<string, unknown>;
  if (typeof author !== 'string' || typeof message !== 'string' || typeof trinket !== 'string') {
    return { error: 'Name, trinket, and secret message are required' };
  }
  const trimmedAuthor = author.trim();
  const trimmedMessage = message.trim();
  if (!trimmedAuthor || !trimmedMessage) {
    return { error: 'Name and secret message are required' };
  }
  if (trimmedAuthor.length > TREE_AUTHOR_MAX) {
    return { error: `Name must be ${TREE_AUTHOR_MAX} characters or less` };
  }
  if (trimmedMessage.length > TREE_MESSAGE_MAX) {
    return { error: `Secret message must be ${TREE_MESSAGE_MAX} characters or less` };
  }
  if (!VALID_TRINKETS.has(trinket as HolidayTrinketKind)) {
    return { error: 'Invalid trinket selection' };
  }
  const out: ValidOrnamentInput = {
    author: trimmedAuthor,
    trinket: trinket as HolidayTrinketKind,
    message: trimmedMessage,
  };
  if (trinket === 'custom') {
    if (!isSafeCustomTrinketUrl(customTrinketUrl)) {
      return { error: 'Invalid custom trinket selection' };
    }
    out.customTrinketUrl = customTrinketUrl;
  }
  if (typeof x === 'number' && Number.isFinite(x)) out.x = x;
  if (typeof y === 'number' && Number.isFinite(y)) out.y = y;
  return out;
}

async function checkSharedLimit(
  env: Env,
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<RateLimitResult> {
  const now = Date.now();
  try {
    const limiter = env.RATE_LIMITER.get(env.RATE_LIMITER.idFromName(key));
    const response = await limiter.fetch('https://rate-limit/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maxRequests, windowMs, now }),
    });
    if (!response.ok) throw new Error(`Rate limiter returned ${response.status}`);
    return await response.json<RateLimitResult>();
  } catch (error) {
    console.error('Holiday tree rate limit error:', error);
    return { allowed: false, remaining: 0, resetAt: now + windowMs, retryAfter: Math.ceil(windowMs / 1000) };
  }
}

function tooMany(error: string, result: RateLimitResult): Response {
  const retryAfter = result.retryAfter ?? Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
  return Response.json(
    { error, retryAfter },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } }
  );
}

export async function handleHolidayTreeDecorate(c: RouteContext): Promise<Response> {
  const [ownerUid, itemId] = c.params;
  if (!ownerUid || !itemId || ownerUid.length > MAX_PARAM_LENGTH || itemId.length > MAX_PARAM_LENGTH) {
    return Response.json({ error: 'Holiday tree not found' }, { status: 404 });
  }

  if (await isAccountSoftDeleted(c.env, ownerUid)) {
    return Response.json({ error: 'Holiday tree not found' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await c.request.json();
  } catch {
    return Response.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const ornament = validateHolidayOrnament(body);
  if ('error' in ornament) {
    return Response.json({ error: ornament.error }, { status: 400 });
  }

  const widgetKey = `holiday-tree:${ownerUid}:${itemId}`;

  // 1. Per visitor IP: up to 3 trinkets per hour on a tree
  const visitorLimit: RateLimitConfig = { maxRequests: 3, windowMs: HOUR_MS, keyPrefix: `${widgetKey}:ip` };
  const visitor = await checkRateLimit(c.request, c.env, visitorLimit);
  if (!visitor.allowed) {
    return tooMany('You have already hung a few trinkets on this tree. Try again in an hour!', visitor);
  }

  // 2. Per tree shared caps
  const hourly = await checkSharedLimit(c.env, `${widgetKey}:all:hour`, TREE_MAX_PER_HOUR, HOUR_MS);
  if (!hourly.allowed) {
    return tooMany('This tree is getting lots of love right now! Try again shortly.', hourly);
  }
  const daily = await checkSharedLimit(c.env, `${widgetKey}:all:day`, TREE_MAX_PER_DAY, DAY_MS);
  if (!daily.allowed) {
    return tooMany('This tree has reached its daily trinket limit. Try again tomorrow!', daily);
  }

  const stub = c.env.USER_DESKTOP.get(c.env.USER_DESKTOP.idFromName(ownerUid));
  return stub.fetch(
    new Request(`http://internal/holiday-tree/${itemId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ornament),
    })
  );
}
