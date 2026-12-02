import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./tsModuleHooks.mjs', import.meta.url));

const {
  RATE_LIMIT_CLEANUP_GRACE_MS,
  applyRateLimitCheck,
  rateLimitWindowExpired,
} = await import('../src/durable-objects/rateLimitWindow.ts');
const { RateLimiter } = await import('../src/durable-objects/RateLimiter.ts');
const { getCorsHeaders, withCors } = await import('../src/middleware/http.ts');
const {
  RATE_LIMIT_API,
  RATE_LIMIT_PUBLIC_ASSET,
  RATE_LIMIT_APP_CAPABILITY,
  RATE_LIMIT_APP_DEPLOY,
  RATE_LIMIT_APP_SKINS,
  RATE_LIMIT_GAME_DRAFT,
  checkRateLimit,
  checkUserRateLimit,
  getClientId,
} = await import('../src/middleware/rateLimit.ts');
const { ROUTES } = await import('../src/routes/routeTable.ts');

function createMockDoState() {
  const store = new Map();
  let alarm = null;
  let putCalls = 0;
  let setAlarmCalls = 0;

  const storage = {
    async get(key) {
      return store.get(key);
    },
    async put(key, value) {
      putCalls += 1;
      store.set(key, structuredClone(value));
    },
    async delete(key) {
      store.delete(key);
    },
    async getAlarm() {
      return alarm;
    },
    async setAlarm(ts) {
      setAlarmCalls += 1;
      alarm = ts;
    },
    async transaction(fn) {
      return fn(storage);
    },
  };

  return {
    state: { storage },
    store,
    getAlarm: () => alarm,
    clearAlarm: () => { alarm = null; },
    getPutCalls: () => putCalls,
    getSetAlarmCalls: () => setAlarmCalls,
  };
}

describe('fixed-window rate limiting (rateLimitWindow)', () => {
  it('admits up to maxRequests, tracks remaining, and rejects without mutating count', () => {
    const start = 1_700_000_000_000;
    const windowMs = 60_000;

    let win = null;
    for (let i = 1; i <= 3; i++) {
      const { window, result } = applyRateLimitCheck(win, {
        maxRequests: 3,
        windowMs,
        now: start + i * 1_000,
      });
      assert.equal(result.allowed, true);
      assert.equal(result.remaining, 3 - i);
      assert.equal(result.resetAt, start + 1_000 + windowMs);
      win = window;
    }

    assert.deepEqual(win, { start: start + 1_000, windowMs, count: 3 });

    const rejected = applyRateLimitCheck(win, {
      maxRequests: 3,
      windowMs,
      now: start + 10_000,
    });
    assert.equal(rejected.result.allowed, false);
    assert.equal(rejected.result.remaining, 0);
    assert.equal(rejected.result.resetAt, start + 1_000 + windowMs);
    assert.equal(rejected.result.retryAfter, 51);
    assert.equal(rejected.window.count, 3, 'rejection must not increment count');
  });

  it('resets when window expires, windowMs changes, or stored state is malformed', () => {
    const start = 100_000;
    const windowMs = 60_000;
    const full = { start, windowMs, count: 5 };

    assert.equal(rateLimitWindowExpired(full, start + windowMs - 1), false);
    assert.equal(rateLimitWindowExpired(full, start + windowMs), true);

    const rolled = applyRateLimitCheck(full, {
      maxRequests: 5,
      windowMs,
      now: start + windowMs,
    });
    assert.equal(rolled.result.allowed, true);
    assert.equal(rolled.result.remaining, 4);
    assert.equal(rolled.window, rolled.window);
    assert.deepEqual(rolled.window, { start: start + windowMs, windowMs, count: 1 });

    const changedWindow = applyRateLimitCheck(full, {
      maxRequests: 5,
      windowMs: 30_000,
      now: start + 5_000,
    });
    assert.equal(changedWindow.result.allowed, true);
    assert.deepEqual(changedWindow.window, { start: start + 5_000, windowMs: 30_000, count: 1 });

    const negativeCount = applyRateLimitCheck({ start, windowMs, count: -1 }, {
      maxRequests: 5,
      windowMs,
      now: start + 1_000,
    });
    assert.equal(negativeCount.result.allowed, true);
    assert.equal(negativeCount.window.count, 1);
  });
});

describe('RateLimiter Durable Object', () => {
  it('stores a fixed-window counter and only schedules one alarm while pending', async () => {
    const mock = createMockDoState();
    const limiter = new RateLimiter(mock.state);
    const now = Date.now();
    const windowMs = 60_000;

    const sendCheck = async (t) => {
      const res = await limiter.fetch(new Request('https://rate-limit/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maxRequests: 2, windowMs, now: t }),
      }));
      assert.equal(res.status, 200);
      return res.json();
    };

    const r1 = await sendCheck(now);
    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);
    assert.equal(mock.getSetAlarmCalls(), 1);
    assert.equal(mock.getAlarm(), now + windowMs + RATE_LIMIT_CLEANUP_GRACE_MS);

    const r2 = await sendCheck(now + 1_000);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);
    assert.equal(mock.getSetAlarmCalls(), 1, 'must not rewrite alarm on every request');

    const putsBeforeReject = mock.getPutCalls();
    const r3 = await sendCheck(now + 2_000);
    assert.equal(r3.allowed, false);
    assert.equal(mock.getPutCalls(), putsBeforeReject, 'rejection must not write storage');
    assert.equal(mock.getSetAlarmCalls(), 1);

    // Stored shape is a compact fixed-window counter, not a timestamp array
    const storedWindow = mock.store.get('window');
    assert.deepEqual(storedWindow, { start: now, windowMs, count: 2 });
    assert.equal(mock.store.has('state'), false);
  });

  it('alarm deletes expired window and legacy state, and re-arms if window is still live', async () => {
    const mock = createMockDoState();
    const limiter = new RateLimiter(mock.state);
    const now = Date.now();

    // Seed legacy key + live window
    mock.store.set('state', { requests: [now - 10_000] });
    mock.store.set('window', { start: now, windowMs: 60_000, count: 1 });
    mock.clearAlarm();

    await limiter.alarm();
    assert.equal(mock.store.has('state'), false, 'legacy state key should be deleted');
    assert.equal(mock.store.has('window'), true, 'live window must not be deleted');
    assert.equal(mock.getAlarm(), now + 60_000 + RATE_LIMIT_CLEANUP_GRACE_MS);

    // Now expire the window and fire alarm again
    mock.store.set('window', { start: now - 120_000, windowMs: 60_000, count: 1 });
    mock.clearAlarm();

    await limiter.alarm();
    assert.equal(mock.store.has('window'), false, 'expired window should be cleaned up');
    assert.equal(mock.getAlarm(), null, 'idle bucket should not re-arm alarm');
  });

  it('preserves /ai/acquire, /ai/record, and /ai/release routes', async () => {
    const mock = createMockDoState();
    const limiter = new RateLimiter(mock.state);
    const now = Date.UTC(2026, 10, 19, 12, 0, 0);

    const acqRes = await limiter.fetch(new Request('https://rate-limit/ai/acquire', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        now,
        requestsPerDay: 10,
        tokensPerDay: 10_000,
        concurrentTurns: 2,
        turnLeaseMs: 60_000,
        slot: true,
      }),
    }));
    assert.equal(acqRes.status, 200);
    const acq = await acqRes.json();
    assert.equal(acq.allowed, true);
    assert.ok(acq.slotId);

    const recRes = await limiter.fetch(new Request('https://rate-limit/ai/record', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ now, tokens: 250 }),
    }));
    assert.equal(recRes.status, 200);

    const relRes = await limiter.fetch(new Request('https://rate-limit/ai/release', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ now, slotId: acq.slotId }),
    }));
    assert.equal(relRes.status, 200);
  });
});

describe('CORS middleware (middleware/http.ts)', () => {
  it('never pairs Access-Control-Allow-Origin: * with Access-Control-Allow-Credentials: true', () => {
    const devEnv = { ENVIRONMENT: 'development' };

    // Dev with no Origin header: wildcard without credentials
    const noOrigin = getCorsHeaders(new Request('http://localhost:8787/api/desktop'), devEnv);
    assert.equal(noOrigin['Access-Control-Allow-Origin'], '*');
    assert.equal(noOrigin['Access-Control-Allow-Credentials'], undefined);

    // Dev with allowed Origin: echoes origin + credentials
    const allowedDev = getCorsHeaders(
      new Request('http://localhost:8787/api/desktop', {
        headers: { Origin: 'http://localhost:5173' },
      }),
      devEnv,
    );
    assert.equal(allowedDev['Access-Control-Allow-Origin'], 'http://localhost:5173');
    assert.equal(allowedDev['Access-Control-Allow-Credentials'], 'true');

    // Prod even if ALLOWED_ORIGINS mistakenly contains '*'
    const prodStarEnv = { ENVIRONMENT: 'production', ALLOWED_ORIGINS: '*, https://app.eternalos.dev' };
    const starOrigin = getCorsHeaders(
      new Request('https://api.eternalos.dev/api/desktop', {
        headers: { Origin: '*' },
      }),
      prodStarEnv,
    );
    assert.equal(starOrigin['Access-Control-Allow-Origin'], undefined);
    assert.equal(starOrigin['Access-Control-Allow-Credentials'], undefined);
  });

  it('omits Access-Control-Allow-Origin (never empty string) for disallowed origins', () => {
    const devEvil = getCorsHeaders(
      new Request('http://localhost:8787/api/desktop', {
        headers: { Origin: 'https://evil.example' },
      }),
      { ENVIRONMENT: 'development' },
    );
    assert.equal('Access-Control-Allow-Origin' in devEvil, false);
    assert.equal('Access-Control-Allow-Credentials' in devEvil, false);

    const prodEnv = { ENVIRONMENT: 'production', ALLOWED_ORIGINS: 'https://eternalos.dev' };
    const prodEvil = getCorsHeaders(
      new Request('https://api.eternalos.dev/api/desktop', {
        headers: { Origin: 'https://evil.example' },
      }),
      prodEnv,
    );
    assert.equal('Access-Control-Allow-Origin' in prodEvil, false);
    assert.equal('Access-Control-Allow-Credentials' in prodEvil, false);

    const prodNoOrigin = getCorsHeaders(
      new Request('https://api.eternalos.dev/api/desktop'),
      prodEnv,
    );
    assert.equal('Access-Control-Allow-Origin' in prodNoOrigin, false);
    assert.equal('Access-Control-Allow-Credentials' in prodNoOrigin, false);

    const prodAllowed = getCorsHeaders(
      new Request('https://api.eternalos.dev/api/desktop', {
        headers: { Origin: 'https://eternalos.dev' },
      }),
      prodEnv,
    );
    assert.equal(prodAllowed['Access-Control-Allow-Origin'], 'https://eternalos.dev');
    assert.equal(prodAllowed['Access-Control-Allow-Credentials'], 'true');

    const prodSelf = getCorsHeaders(
      new Request('https://api.eternalos.dev/api/desktop', {
        headers: { Origin: 'https://api.eternalos.dev' },
      }),
      prodEnv,
    );
    assert.equal(prodSelf['Access-Control-Allow-Origin'], 'https://api.eternalos.dev');
    assert.equal(prodSelf['Access-Control-Allow-Credentials'], 'true');
  });

  it('withCors merges Vary tokens without clobbering Vary: Authorization', () => {
    const base = new Response('ok', { headers: { Vary: 'Authorization' } });
    const wrapped = withCors(base, {
      'Access-Control-Allow-Origin': 'https://eternalos.dev',
      'Access-Control-Allow-Credentials': 'true',
      'Vary': 'Origin',
    });

    assert.equal(wrapped.headers.get('Vary'), 'Authorization, Origin');
    assert.equal(wrapped.headers.get('X-Frame-Options'), 'DENY');

    // Case-insensitive deduplication
    const dupBase = new Response('ok', { headers: { Vary: 'Authorization, origin' } });
    const dupWrapped = withCors(dupBase, { Vary: 'Origin' });
    assert.equal(dupWrapped.headers.get('Vary'), 'Authorization, origin');
  });
});

describe('rateLimit IP extraction & per-user scoping', () => {
  it('prefers CF-Connecting-IP over X-Forwarded-For and only falls back in development', () => {
    const bothHeaders = new Request('https://api.eternalos.dev/api/desktop', {
      headers: {
        'CF-Connecting-IP': '198.51.100.10',
        'X-Forwarded-For': '203.0.113.99, 10.0.0.1',
      },
    });
    assert.equal(getClientId(bothHeaders, { ENVIRONMENT: 'production' }), '198.51.100.10');
    assert.equal(getClientId(bothHeaders, { ENVIRONMENT: 'development' }), '198.51.100.10');

    const xffOnly = new Request('https://api.eternalos.dev/api/desktop', {
      headers: { 'X-Forwarded-For': '203.0.113.99, 10.0.0.1' },
    });
    assert.equal(getClientId(xffOnly, { ENVIRONMENT: 'production' }), 'unknown');
    assert.equal(getClientId(xffOnly), 'unknown');
    assert.equal(getClientId(xffOnly, { ENVIRONMENT: 'development' }), '203.0.113.99');

    const noHeaders = new Request('https://api.eternalos.dev/api/desktop');
    assert.equal(getClientId(noHeaders, { ENVIRONMENT: 'development' }), 'unknown');
  });

  it('scopes checkRateLimit by IP and checkUserRateLimit by uid, failing closed on error', async () => {
    const keys = [];
    const env = {
      ENVIRONMENT: 'production',
      RATE_LIMITER: {
        idFromName(name) {
          keys.push(name);
          return name;
        },
        get() {
          return {
            async fetch() {
              return Response.json({ allowed: true, remaining: 5, resetAt: Date.now() + 60_000 });
            },
          };
        },
      },
    };

    await checkRateLimit(
      new Request('https://api.eternalos.dev/api/desktop', {
        headers: { 'CF-Connecting-IP': '198.51.100.42', 'X-Forwarded-For': '1.2.3.4' },
      }),
      env,
      RATE_LIMIT_API,
    );
    assert.equal(keys.at(-1), `${RATE_LIMIT_API.keyPrefix}:198.51.100.42`);

    await checkUserRateLimit(env, 'user-abc', RATE_LIMIT_APP_DEPLOY);
    assert.equal(keys.at(-1), `${RATE_LIMIT_APP_DEPLOY.keyPrefix}:user-abc`);

    // Fail closed if DO throws
    const brokenEnv = {
      ENVIRONMENT: 'production',
      RATE_LIMITER: {
        idFromName(name) { return name; },
        get() {
          return {
            async fetch() { throw new Error('DO unavailable'); },
          };
        },
      },
    };
    const denied = await checkUserRateLimit(brokenEnv, 'user-abc', RATE_LIMIT_APP_SKINS);
    assert.equal(denied.allowed, false);
    assert.equal(denied.remaining, 0);
  });
});

describe('routeTable policies & serveVisit behavior', () => {
  const findRoute = (name) => {
    const route = ROUTES.find((r) => r.name === name);
    assert.ok(route, `expected route ${name} in ROUTES`);
    return route;
  };

  it('uses RATE_LIMIT_API on asset delete routes and keeps public asset GETs on RATE_LIMIT_PUBLIC_ASSET', () => {
    for (const deleteRoute of ['css-asset-delete', 'sound-delete', 'cursor-delete']) {
      const route = findRoute(deleteRoute);
      assert.equal(route.method, 'DELETE');
      assert.equal(route.policy.rateLimit, RATE_LIMIT_API, `${deleteRoute} must use RATE_LIMIT_API`);
    }

    for (const serveRoute of ['css-asset-serve', 'sound-serve', 'cursor-serve', 'wallpaper-serve', 'icon-serve', 'file-serve']) {
      const route = findRoute(serveRoute);
      assert.equal(route.method, 'GET');
      assert.equal(route.policy.rateLimit, RATE_LIMIT_PUBLIC_ASSET, `${serveRoute} must use RATE_LIMIT_PUBLIC_ASSET`);
    }
  });

  it('preserves explicit rateLimit: null on unauthenticated game/app serving routes', () => {
    for (const name of ['game-console-play', 'game-drafts-list', 'app-serve', 'app-preview-serve']) {
      assert.equal(findRoute(name).policy.rateLimit, null, `${name} must keep policy.rateLimit: null`);
    }
  });

  it('enforces per-user rate limits on app-dev-deploy, app-skins, app-capability, and game-draft-item', async () => {
    const cases = [
      { name: 'app-dev-deploy', method: 'POST', path: '/api/apps/dev-deploy', params: [], expectedPrefix: RATE_LIMIT_APP_DEPLOY.keyPrefix },
      { name: 'app-skins', method: 'PUT', path: '/api/apps/app-1/skins/s1', params: ['app-1', 's1'], expectedPrefix: RATE_LIMIT_APP_SKINS.keyPrefix },
      { name: 'app-capability', method: 'POST', path: '/api/apps/app-1/capability', params: ['app-1'], expectedPrefix: RATE_LIMIT_APP_CAPABILITY.keyPrefix },
      { name: 'game-draft-item', method: 'PUT', path: '/api/games/drafts/c1', params: ['c1'], expectedPrefix: RATE_LIMIT_GAME_DRAFT.keyPrefix },
    ];

    for (const tc of cases) {
      const route = findRoute(tc.name);
      assert.equal(route.policy.auth, 'required');
      assert.equal(route.policy.rateLimit, null);

      const seenKeys = [];
      const env = {
        RATE_LIMITER: {
          idFromName(name) {
            seenKeys.push(name);
            return name;
          },
          get() {
            return {
              async fetch() {
                return Response.json({
                  allowed: false,
                  remaining: 0,
                  resetAt: Date.now() + 30_000,
                  retryAfter: 30,
                });
              },
            };
          },
        },
      };

      const res = await route.handler({
        route: tc.name,
        requestId: 'req-1',
        request: new Request(`https://api.eternalos.dev${tc.path}`, { method: tc.method }),
        env,
        ctx: { waitUntil() {} },
        url: new URL(`https://api.eternalos.dev${tc.path}`),
        params: tc.params,
        auth: { uid: 'u-42', username: 'alice' },
        corsHeaders: {},
      });

      assert.equal(res.status, 429, `${tc.name} should return 429 when per-user bucket is exhausted`);
      assert.deepEqual(seenKeys, [`${tc.expectedPrefix}:u-42`]);
    }
  });

  it('serveVisit does not double-lookup or fire analytics on 404 or 500, and tracks on 200 via waitUntil', async () => {
    const visitRoute = findRoute('visit');

    // 404 unknown user -> only 1 AUTH_KV.get (inside handleVisit), 0 waitUntil calls
    {
      let kvGets = 0;
      const waitUntils = [];
      const res = await visitRoute.handler({
        route: 'visit',
        requestId: 'req-404',
        request: new Request('https://api.eternalos.dev/api/visit/nobody'),
        env: {
          AUTH_KV: {
            async get() {
              kvGets += 1;
              return null;
            },
          },
        },
        ctx: { waitUntil(p) { waitUntils.push(p); } },
        url: new URL('https://api.eternalos.dev/api/visit/nobody'),
        params: ['nobody'],
        auth: null,
        corsHeaders: { Vary: 'Origin' },
      });
      assert.equal(res.status, 404);
      assert.equal(kvGets, 1, '404 visit must not perform a second username lookup');
      assert.equal(waitUntils.length, 0, '404 visit must never schedule analytics');
    }

    // 500 error inside handleVisit -> 0 waitUntil calls
    {
      const waitUntils = [];
      const res = await visitRoute.handler({
        route: 'visit',
        requestId: 'req-500',
        request: new Request('https://api.eternalos.dev/api/visit/broken'),
        env: {
          AUTH_KV: {
            async get() {
              throw new Error('KV failure');
            },
          },
        },
        ctx: { waitUntil(p) { waitUntils.push(p); } },
        url: new URL('https://api.eternalos.dev/api/visit/broken'),
        params: ['broken'],
        auth: null,
        corsHeaders: { Vary: 'Origin' },
      });
      assert.equal(res.status, 500);
      assert.equal(waitUntils.length, 0, '500 visit must never schedule analytics');
    }

    // 200 valid user -> returns 200 without blocking on analytics, schedules 1 waitUntil
    {
      const waitUntils = [];
      let profileChecked = false;
      const res = await visitRoute.handler({
        route: 'visit',
        requestId: 'req-200',
        request: new Request('https://api.eternalos.dev/api/visit/alice'),
        env: {
          AUTH_KV: {
            async get(key) {
              if (key === 'username:alice') return { uid: 'uid-alice' };
              return null;
            },
          },
          DESKTOP_KV: {
            async get(key) {
              if (key === 'public:uid-alice') return { items: [], profile: { displayName: 'Alice' } };
              return null;
            },
          },
          USER_DESKTOP: {
            idFromName(id) { return id; },
            get() {
              return {
                async fetch() {
                  profileChecked = true;
                  return Response.json({ profile: { analyticsEnabled: false } });
                },
              };
            },
          },
        },
        ctx: { waitUntil(p) { waitUntils.push(p); } },
        url: new URL('https://api.eternalos.dev/api/visit/alice'),
        params: ['alice'],
        auth: null,
        corsHeaders: { Vary: 'Origin' },
      });
      assert.equal(res.status, 200);
      assert.equal(waitUntils.length, 1, '200 visit should schedule analytics via waitUntil');
      await Promise.all(waitUntils);
      assert.equal(profileChecked, true);
    }
  });

  it('preserves /api/health maintenance status and Cache-Control: no-store', async () => {
    const healthRoute = findRoute('health');
    const okRes = await healthRoute.handler({
      route: 'health',
      requestId: 'req-h1',
      request: new Request('https://api.eternalos.dev/api/health'),
      env: { ENVIRONMENT: 'production' },
      ctx: { waitUntil() {} },
      url: new URL('https://api.eternalos.dev/api/health'),
      params: [],
      auth: null,
      corsHeaders: { Vary: 'Origin' },
    });
    assert.equal(okRes.headers.get('Cache-Control'), 'no-store');
    assert.equal((await okRes.json()).status, 'ok');

    const maintRes = await healthRoute.handler({
      route: 'health',
      requestId: 'req-h2',
      request: new Request('https://api.eternalos.dev/api/health'),
      env: { ENVIRONMENT: 'production', MAINTENANCE_MODE: 'true' },
      ctx: { waitUntil() {} },
      url: new URL('https://api.eternalos.dev/api/health'),
      params: [],
      auth: null,
      corsHeaders: { Vary: 'Origin' },
    });
    assert.equal(maintRes.headers.get('Cache-Control'), 'no-store');
    assert.equal((await maintRes.json()).status, 'maintenance');
  });
});
