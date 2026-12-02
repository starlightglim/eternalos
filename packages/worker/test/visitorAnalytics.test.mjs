import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./tsModuleHooks.mjs', import.meta.url));

const { handleVisit, isAccountSoftDeleted } = await import('../src/routes/visit.ts');
const {
  handleGuestbookSign,
  validateGuestbookEntry,
  GUESTBOOK_MAX_PER_HOUR,
} = await import('../src/routes/guestbook.ts');
const {
  trackVisitAnalytics,
  handleGetAnalytics,
  VIEW_SHARDS,
} = await import('../src/routes/analytics.ts');
const { RateLimiter } = await import('../src/durable-objects/RateLimiter.ts');

function createMockKV(initialEntries = {}) {
  const store = new Map(
    Object.entries(initialEntries).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]),
  );
  const ops = { gets: [], puts: [] };
  return {
    store,
    ops,
    async get(key, type) {
      ops.gets.push(key);
      const value = store.get(key) ?? null;
      if (value === null) return null;
      return type === 'json' ? JSON.parse(value) : value;
    },
    async put(key, value, options) {
      const serialized = typeof value === 'string' ? value : JSON.stringify(value);
      ops.puts.push({ key, value: serialized, options });
      store.set(key, serialized);
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

/**
 * In-memory Durable Object namespace backed by the real RateLimiter class,
 * with serialized `storage.transaction` so concurrent requests truly exercise
 * the atomic sliding-window transaction.
 */
function createRateLimiterNamespace() {
  const instances = new Map();
  let totalCalls = 0;

  function makeInstance() {
    const data = new Map();
    let alarm = null;
    let txChain = Promise.resolve();
    const storage = {
      async get(key) {
        return data.has(key) ? structuredClone(data.get(key)) : undefined;
      },
      async put(key, value) {
        data.set(key, structuredClone(value));
      },
      async delete(key) {
        data.delete(key);
      },
      async getAlarm() {
        return alarm;
      },
      async setAlarm(time) {
        alarm = time;
      },
      transaction(fn) {
        const next = txChain.then(async () => {
          const tx = {
            get: async (key) => {
              // Yield a microtask so non-atomic callers would race; our txChain
              // serializes transactions just like a real Cloudflare DO.
              await Promise.resolve();
              return data.has(key) ? structuredClone(data.get(key)) : undefined;
            },
            put: async (key, value) => {
              data.set(key, structuredClone(value));
            },
          };
          return fn(tx);
        });
        txChain = next.catch(() => {});
        return next;
      },
    };
    return new RateLimiter({ storage });
  }

  return {
    get callCount() {
      return totalCalls;
    },
    idFromName(name) {
      return name;
    },
    get(id) {
      if (!instances.has(id)) {
        instances.set(id, makeInstance());
      }
      const instance = instances.get(id);
      return {
        async fetch(input, init) {
          totalCalls += 1;
          const req = input instanceof Request ? input : new Request(input, init);
          return instance.fetch(req);
        },
      };
    },
  };
}

function createDesktopNamespace(handler) {
  const calls = [];
  return {
    calls,
    idFromName(uid) {
      return uid;
    },
    get(uid) {
      return {
        async fetch(request) {
          calls.push({ uid, url: request.url, method: request.method });
          return handler(uid, request);
        },
      };
    },
  };
}

function makeRouteContext(request, env, params) {
  return {
    request,
    env,
    ctx: { waitUntil() {} },
    url: new URL(request.url),
    path: new URL(request.url).pathname,
    corsHeaders: {},
    auth: null,
    params,
  };
}

describe('visit route: soft-delete hiding & flattened appearance', () => {
  it('returns 404 for soft-deleted accounts without touching DESKTOP_KV or USER_DESKTOP', async () => {
    const authKv = createMockKV({
      'username:alice': { uid: 'uid-alice' },
      'uid:uid-alice': { email: 'alice@example.com' },
      'user:alice@example.com': { uid: 'uid-alice', deletedAt: Date.now() - 1000 },
    });
    const desktopKv = createMockKV({
      'public:uid-alice': {
        items: [{ id: 'i1', name: 'Secret' }],
        profile: { displayName: 'Alice', accentColor: '#ff00ff' },
      },
    });
    const desktopDo = createDesktopNamespace(() => {
      throw new Error('USER_DESKTOP must not be woken for soft-deleted accounts');
    });

    const env = { AUTH_KV: authKv, DESKTOP_KV: desktopKv, USER_DESKTOP: desktopDo };

    assert.equal(await isAccountSoftDeleted(env, 'uid-alice'), true);

    const res = await handleVisit(new Request('http://localhost/api/visit/Alice'), env, 'Alice');
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: 'User not found' });
    assert.equal(desktopKv.ops.gets.length, 0);
    assert.equal(desktopDo.calls.length, 0);
  });

  it('flattens appearance fields identically on KV cache hit and DO fallback', async () => {
    const snapshot = {
      items: [{ id: 'item-1', name: 'Readme.txt', isPublic: true }],
      windows: [
        {
          id: 'win-1',
          title: 'Readme.txt',
          position: { x: 10, y: 20 },
          size: { width: 300, height: 200 },
          zIndex: 1,
          minimized: false,
          maximized: false,
          contentType: 'text',
          contentId: 'item-1',
        },
      ],
      profile: {
        uid: 'uid-bob',
        username: 'bob',
        displayName: 'Bob Ross',
        wallpaper: '/api/wallpaper/uid-bob/w1/sky.png',
        wallpaperMode: 'cover',
        accentColor: '#336699',
        desktopColor: '#008080',
        windowBgColor: '#c0c0c0',
        fontSmoothing: true,
        customCSS: '.window { border-radius: 6px; }',
        hideWatermark: true,
        designTokens: { 'window.border': '#111111' },
        variants: { windowChrome: 'aqua' },
        bio: 'Happy little desktops',
        profileLinks: [{ title: 'Site', url: 'https://example.com' }],
        shareDescription: 'Come visit',
      },
    };

    const authKv = createMockKV({
      'username:bob': { uid: 'uid-bob' },
      'uid:uid-bob': { email: 'bob@example.com' },
      'user:bob@example.com': { uid: 'uid-bob' },
    });

    // 1. KV cache hit path (must not wake DO)
    const cachedKv = createMockKV({ 'public:uid-bob': snapshot });
    const noWakeDo = createDesktopNamespace(() => {
      throw new Error('DO should not be called on KV cache hit');
    });
    const cachedRes = await handleVisit(
      new Request('http://localhost/api/visit/Bob'),
      { AUTH_KV: authKv, DESKTOP_KV: cachedKv, USER_DESKTOP: noWakeDo },
      'Bob',
    );
    assert.equal(cachedRes.status, 200);
    assert.equal(cachedRes.headers.get('Cache-Control'), 'public, max-age=60');
    const cachedBody = await cachedRes.json();

    // 2. DO fallback path
    const emptyKv = createMockKV();
    const fallbackDo = createDesktopNamespace(() => Response.json(snapshot));
    const fallbackRes = await handleVisit(
      new Request('http://localhost/api/visit/Bob'),
      { AUTH_KV: authKv, DESKTOP_KV: emptyKv, USER_DESKTOP: fallbackDo },
      'Bob',
    );
    assert.equal(fallbackRes.status, 200);
    const fallbackBody = await fallbackRes.json();

    assert.deepEqual(cachedBody, fallbackBody);
    assert.equal(cachedBody.username, 'bob');
    assert.equal(cachedBody.displayName, 'Bob Ross');
    assert.equal(cachedBody.accentColor, '#336699');
    assert.equal(cachedBody.desktopColor, '#008080');
    assert.equal(cachedBody.windowBgColor, '#c0c0c0');
    assert.deepEqual(cachedBody.designTokens, { 'window.border': '#111111' });
    assert.deepEqual(cachedBody.variants, { windowChrome: 'aqua' });
    assert.equal(cachedBody.items.length, 1);
    assert.equal(cachedBody.windows.length, 1);
    assert.equal(fallbackDo.calls.length, 1);
  });
});

describe('guestbook route: strict validation, soft-delete 404 & atomic DO cooldown', () => {
  it('strictly rejects non-string, missing, empty, or oversized inputs with 400 (never 500)', async () => {
    const authKv = createMockKV();
    const rateLimiter = createRateLimiterNamespace();
    const desktopDo = createDesktopNamespace(() => Response.json({ success: true }));
    const env = { AUTH_KV: authKv, RATE_LIMITER: rateLimiter, USER_DESKTOP: desktopDo };

    const invalidPayloads = [
      null,
      [],
      42,
      'just a string',
      {},
      { name: 123, message: 'hello' },
      { name: 'Alice', message: ['not', 'a', 'string'] },
      { name: { nested: true }, message: 'hello' },
      { name: '   ', message: 'hello' },
      { name: 'Alice', message: '   ' },
      { name: 'a'.repeat(51), message: 'ok' },
      { name: 'Alice', message: 'm'.repeat(501) },
    ];

    for (const payload of invalidPayloads) {
      const checked = validateGuestbookEntry(payload);
      assert.ok('error' in checked, `Expected validation error for ${JSON.stringify(payload)}`);

      const req = new Request('http://localhost/api/guestbook/uid-1/widget-1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.1' },
        body: JSON.stringify(payload),
      });
      const res = await handleGuestbookSign(makeRouteContext(req, env, ['uid-1', 'widget-1']));
      assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(payload)}`);
    }

    // Invalid JSON body -> 400
    const badJsonReq = new Request('http://localhost/api/guestbook/uid-1/widget-1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not-valid-json',
    });
    const badJsonRes = await handleGuestbookSign(makeRouteContext(badJsonReq, env, ['uid-1', 'widget-1']));
    assert.equal(badJsonRes.status, 400);

    // Invalid bodies must never burn rate-limit buckets or wake USER_DESKTOP
    assert.equal(rateLimiter.callCount, 0);
    assert.equal(desktopDo.calls.length, 0);
  });

  it('rejects guestbook posts to soft-deleted accounts with 404', async () => {
    const authKv = createMockKV({
      'uid:uid-deleted': { email: 'gone@example.com' },
      'user:gone@example.com': { uid: 'uid-deleted', deletedAt: Date.now() },
    });
    const rateLimiter = createRateLimiterNamespace();
    const desktopDo = createDesktopNamespace(() => Response.json({ success: true }));
    const env = { AUTH_KV: authKv, RATE_LIMITER: rateLimiter, USER_DESKTOP: desktopDo };

    const req = new Request('http://localhost/api/guestbook/uid-deleted/gb-1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4' },
      body: JSON.stringify({ name: 'Visitor', message: 'Hello!' }),
    });
    const res = await handleGuestbookSign(makeRouteContext(req, env, ['uid-deleted', 'gb-1']));
    assert.equal(res.status, 404);
    assert.equal(rateLimiter.callCount, 0);
    assert.equal(desktopDo.calls.length, 0);
  });

  it('enforces per-IP/widget cooldown atomically via RATE_LIMITER DO under concurrent posts', async () => {
    const authKv = createMockKV({
      'uid:uid-owner': { email: 'owner@example.com' },
      'user:owner@example.com': { uid: 'uid-owner' },
    });
    const rateLimiter = createRateLimiterNamespace();
    const receivedEntries = [];
    const desktopDo = createDesktopNamespace(async (_uid, req) => {
      receivedEntries.push(await req.json());
      return Response.json({ success: true });
    });
    const env = { AUTH_KV: authKv, RATE_LIMITER: rateLimiter, USER_DESKTOP: desktopDo };

    // Fire 5 concurrent sign attempts from the same IP for the same widget
    const responses = await Promise.all(
      Array.from({ length: 5 }, (_, idx) => {
        const req = new Request('http://localhost/api/guestbook/uid-owner/gb-1', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' },
          body: JSON.stringify({ name: `  Guest ${idx}  `, message: `  Hello #${idx}  ` }),
        });
        return handleGuestbookSign(makeRouteContext(req, env, ['uid-owner', 'gb-1']));
      }),
    );

    const okResponses = responses.filter((r) => r.status === 200);
    const limitedResponses = responses.filter((r) => r.status === 429);

    assert.equal(okResponses.length, 1, 'Exactly one concurrent request should pass the atomic cooldown');
    assert.equal(limitedResponses.length, 4, 'All remaining concurrent requests should receive 429');
    for (const r of limitedResponses) {
      assert.ok(Number(r.headers.get('Retry-After')) >= 1);
    }

    assert.equal(receivedEntries.length, 1);
    assert.equal(receivedEntries[0].name.startsWith('Guest '), true);
    assert.equal(receivedEntries[0].message.startsWith('Hello #'), true);

    // Cooldown must NOT be stored in AUTH_KV
    assert.equal(authKv.ops.puts.length, 0);
  });

  it('enforces the shared per-guestbook hourly cap across distinct IPs without single-IP flooding burning it', async () => {
    const authKv = createMockKV();
    const rateLimiter = createRateLimiterNamespace();
    const desktopDo = createDesktopNamespace(() => Response.json({ success: true }));
    const env = { AUTH_KV: authKv, RATE_LIMITER: rateLimiter, USER_DESKTOP: desktopDo };

    // First visitor hammers 3 extra times — per-IP runs first so shared cap isn't burned
    for (let i = 0; i < 4; i++) {
      const req = new Request('http://localhost/api/guestbook/uid-cap/gb-cap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.1' },
        body: JSON.stringify({ name: 'Repeat', message: 'Hi' }),
      });
      const res = await handleGuestbookSign(makeRouteContext(req, env, ['uid-cap', 'gb-cap']));
      assert.equal(res.status, i === 0 ? 200 : 429);
    }

    // Remaining GUESTBOOK_MAX_PER_HOUR - 1 distinct IPs should still succeed
    for (let ipSuffix = 2; ipSuffix <= GUESTBOOK_MAX_PER_HOUR; ipSuffix++) {
      const req = new Request('http://localhost/api/guestbook/uid-cap/gb-cap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': `198.51.100.${ipSuffix}` },
        body: JSON.stringify({ name: `User ${ipSuffix}`, message: 'Nice desktop!' }),
      });
      const res = await handleGuestbookSign(makeRouteContext(req, env, ['uid-cap', 'gb-cap']));
      assert.equal(res.status, 200);
    }

    // Next distinct IP hits the shared hourly guestbook cap
    const overflowReq = new Request('http://localhost/api/guestbook/uid-cap/gb-cap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.99' },
      body: JSON.stringify({ name: 'Overflow', message: 'Too late' }),
    });
    const overflowRes = await handleGuestbookSign(makeRouteContext(overflowReq, env, ['uid-cap', 'gb-cap']));
    assert.equal(overflowRes.status, 429);
    assert.ok(Number(overflowRes.headers.get('Retry-After')) >= 1);
  });
});

describe('analytics routes: KV-first opt-in check, sharded counters & legacy read compatibility', () => {
  it('uses public:{uid} KV snapshot without waking USER_DESKTOP when analyticsEnabled is present', async () => {
    const authKv = createMockKV();
    const desktopKv = createMockKV({
      'public:uid-optin': { items: [], profile: { analyticsEnabled: true } },
      'public:uid-optout': { items: [], profile: { analyticsEnabled: false } },
    });
    const desktopDo = createDesktopNamespace(() => {
      throw new Error('USER_DESKTOP should not be woken when public snapshot carries analyticsEnabled');
    });
    const env = { AUTH_KV: authKv, DESKTOP_KV: desktopKv, USER_DESKTOP: desktopDo };

    await trackVisitAnalytics(
      new Request('http://localhost/api/visit/optout', { headers: { 'CF-Connecting-IP': '1.1.1.1' } }),
      env,
      'uid-optout',
    );
    assert.equal(desktopKv.ops.puts.length, 0);

    await trackVisitAnalytics(
      new Request('http://localhost/api/visit/optin', { headers: { 'CF-Connecting-IP': '1.1.1.1' } }),
      env,
      'uid-optin',
    );
    assert.equal(desktopDo.calls.length, 0);

    const writtenKeys = desktopKv.ops.puts.map((p) => p.key);
    assert.ok(writtenKeys.some((k) => /^views:uid-optin:total:s[0-3]$/.test(k)));
    assert.ok(writtenKeys.some((k) => /^views:uid-optin:daily:\d{4}-\d{2}-\d{2}:s[0-3]$/.test(k)));
    assert.equal(writtenKeys.includes('views:uid-optin:total'), false, 'must not write legacy unsharded key');
  });

  it('falls back to USER_DESKTOP /profile when analyticsEnabled is omitted from public snapshot or snapshot is missing', async () => {
    const authKv = createMockKV();
    const desktopKv = createMockKV({
      // Simulate a visitor-safe snapshot that stripped analyticsEnabled
      'public:uid-stripped': { items: [], profile: { displayName: 'Stripped' } },
    });
    const desktopDo = createDesktopNamespace((uid) =>
      Response.json({ profile: { uid, analyticsEnabled: true } }),
    );
    const env = { AUTH_KV: authKv, DESKTOP_KV: desktopKv, USER_DESKTOP: desktopDo };

    await trackVisitAnalytics(
      new Request('http://localhost/api/visit/stripped', { headers: { 'CF-Connecting-IP': '5.5.5.5' } }),
      env,
      'uid-stripped',
    );
    await trackVisitAnalytics(
      new Request('http://localhost/api/visit/missing', { headers: { 'CF-Connecting-IP': '6.6.6.6' } }),
      env,
      'uid-missing',
    );

    assert.deepEqual(
      desktopDo.calls.map((c) => c.uid),
      ['uid-stripped', 'uid-missing'],
    );

    const resStripped = await handleGetAnalytics(
      new Request('http://localhost/api/analytics'),
      env,
      { uid: 'uid-stripped', username: 'stripped' },
    );
    assert.equal((await resStripped.json()).totalViews, 1);

    const resMissing = await handleGetAnalytics(
      new Request('http://localhost/api/analytics'),
      env,
      { uid: 'uid-missing', username: 'missing' },
    );
    assert.equal((await resMissing.json()).totalViews, 1);
  });

  it('skips tracking for soft-deleted accounts and prioritizes CF-Connecting-IP for dedup', async () => {
    const authKv = createMockKV({
      'uid:uid-softdel': { email: 'softdel@example.com' },
      'user:softdel@example.com': { uid: 'uid-softdel', deletedAt: Date.now() - 5000 },
    });
    const desktopKv = createMockKV({
      'public:uid-softdel': { items: [], profile: { analyticsEnabled: true } },
      'public:uid-ip': { items: [], profile: { analyticsEnabled: true } },
    });
    const desktopDo = createDesktopNamespace(() => {
      throw new Error('DO should not be woken');
    });
    const env = { AUTH_KV: authKv, DESKTOP_KV: desktopKv, USER_DESKTOP: desktopDo };

    // Soft-deleted account: no tracking writes at all
    await trackVisitAnalytics(
      new Request('http://localhost/api/visit/softdel', { headers: { 'CF-Connecting-IP': '9.9.9.9' } }),
      env,
      'uid-softdel',
    );
    assert.equal(desktopKv.ops.puts.length, 0);

    // Same CF-Connecting-IP with different X-Forwarded-For -> deduplicated to 1 view
    await trackVisitAnalytics(
      new Request('http://localhost/api/visit/ip', {
        headers: { 'CF-Connecting-IP': '203.0.113.10', 'X-Forwarded-For': '10.0.0.1' },
      }),
      env,
      'uid-ip',
    );
    await trackVisitAnalytics(
      new Request('http://localhost/api/visit/ip', {
        headers: { 'CF-Connecting-IP': '203.0.113.10', 'X-Forwarded-For': '10.0.0.2' },
      }),
      env,
      'uid-ip',
    );
    // Different CF-Connecting-IP with same X-Forwarded-For -> counts as a second distinct visitor
    await trackVisitAnalytics(
      new Request('http://localhost/api/visit/ip', {
        headers: { 'CF-Connecting-IP': '203.0.113.11', 'X-Forwarded-For': '10.0.0.1' },
      }),
      env,
      'uid-ip',
    );

    const res = await handleGetAnalytics(
      new Request('http://localhost/api/analytics'),
      env,
      { uid: 'uid-ip', username: 'ip' },
    );
    const body = await res.json();
    assert.equal(body.totalViews, 2);
    assert.equal(body.dailyViews[0].count, 2);
  });

  it('sums sharded counters together with legacy unsharded keys in batched parallel reads', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const yesterdayDate = new Date();
    yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
    const yesterday = yesterdayDate.toISOString().slice(0, 10);

    const desktopKv = createMockKV({
      'public:uid-sum': { items: [], profile: { analyticsEnabled: true } },
      // Legacy unsharded keys from before sharding rolled out
      'views:uid-sum:total': '10',
      [`views:uid-sum:daily:${today}`]: '4',
      [`views:uid-sum:daily:${yesterday}`]: '6',
      // Pre-existing sharded counts
      'views:uid-sum:total:s0': '2',
      'views:uid-sum:total:s2': '3',
      [`views:uid-sum:daily:${today}:s1`]: '5',
      [`views:uid-sum:daily:${yesterday}:s3`]: '1',
    });
    const env = { AUTH_KV: createMockKV(), DESKTOP_KV: desktopKv };

    // Record 3 fresh unique visits through trackVisitAnalytics
    for (const ip of ['192.0.2.1', '192.0.2.2', '192.0.2.3']) {
      await trackVisitAnalytics(
        new Request('http://localhost/api/visit/sum', { headers: { 'CF-Connecting-IP': ip } }),
        env,
        'uid-sum',
      );
    }

    const res = await handleGetAnalytics(
      new Request('http://localhost/api/analytics'),
      env,
      { uid: 'uid-sum', username: 'sum' },
    );
    assert.equal(res.status, 200);
    const data = await res.json();

    assert.equal(VIEW_SHARDS, 4);
    assert.equal(data.dailyViews.length, 30);
    assert.equal(data.dailyViews[0].date, today);
    assert.equal(data.dailyViews[1].date, yesterday);

    // Total: 10 (legacy) + 2 (s0) + 3 (s2) + 3 (new visits) = 18
    assert.equal(data.totalViews, 18);
    // Today: 4 (legacy) + 5 (s1) + 3 (new visits) = 12
    assert.equal(data.dailyViews[0].count, 12);
    // Yesterday: 6 (legacy) + 1 (s3) = 7
    assert.equal(data.dailyViews[1].count, 7);
    // Older untouched days default to 0
    assert.equal(data.dailyViews[2].count, 0);
  });
});
