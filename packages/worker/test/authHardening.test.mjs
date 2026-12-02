import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./tsModuleHooks.mjs', import.meta.url));

const { authenticate, authenticateAgentChatWebSocket } = await import('../src/middleware/auth.ts');
const {
  handleSignup,
  handleLogin,
  handleRefreshToken,
  handleForgotPassword,
  handleChangeUsername,
  handleSendVerification,
  handleGoogleCallback,
} = await import('../src/routes/auth.ts');
const { verifyTurnstile } = await import('../src/utils/turnstile.ts');
const { sendEmail } = await import('../src/utils/email.ts');
const { purgeAccount } = await import('../src/utils/accountPurge.ts');
const { signJWT, signChatWebSocketToken } = await import('../src/utils/jwt.ts');
const { hashPassword } = await import('../src/utils/password.ts');

const TEST_JWT_SECRET = 'unit-test-jwt-secret-0123456789abcdef';

function createMockKV(initialEntries = {}) {
  const store = new Map();
  const metadataStore = new Map();
  const ttlStore = new Map();
  for (const [k, v] of Object.entries(initialEntries)) {
    store.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
  return {
    store,
    metadataStore,
    ttlStore,
    async get(key, type) {
      const value = store.get(key) ?? null;
      if (value === null) return null;
      return type === 'json' ? JSON.parse(value) : value;
    },
    async put(key, value, options) {
      store.set(key, typeof value === 'string' ? value : JSON.stringify(value));
      if (options && 'metadata' in options) {
        metadataStore.set(key, options.metadata);
      } else {
        metadataStore.delete(key);
      }
      if (options && 'expirationTtl' in options) {
        ttlStore.set(key, options.expirationTtl);
      }
    },
    async delete(key) {
      store.delete(key);
      metadataStore.delete(key);
      ttlStore.delete(key);
    },
    async list({ prefix = '', cursor, limit = 1000 } = {}) {
      const all = [...store.keys()].filter((k) => k.startsWith(prefix)).sort();
      const offset = cursor ? Number.parseInt(cursor, 10) : 0;
      const slice = all.slice(offset, offset + limit);
      const nextOffset = offset + slice.length;
      const list_complete = nextOffset >= all.length;
      return {
        keys: slice.map((name) => ({
          name,
          ...(metadataStore.has(name) ? { metadata: metadataStore.get(name) } : {}),
        })),
        list_complete,
        cursor: list_complete ? undefined : String(nextOffset),
      };
    },
  };
}

function createMockAuthCoordinator() {
  const locks = new Map();
  const refreshClaims = new Map();
  const history = [];
  return {
    locks,
    refreshClaims,
    history,
    idFromName(name) {
      return name;
    },
    get(resource) {
      return {
        async fetch(url, init) {
          const pathname = new URL(url).pathname;
          const body = JSON.parse(String(init?.body || '{}'));
          history.push({ resource, pathname, body });
          if (pathname === '/claim-lock') {
            const existing = locks.get(resource);
            if (existing && body.now - existing.claimedAt < existing.ttlMs) {
              return Response.json({ claimed: false });
            }
            locks.set(resource, { ...body, claimedAt: body.now });
            return Response.json({ claimed: true });
          }
          if (pathname === '/release-lock') {
            const existing = locks.get(resource);
            if (existing && existing.token === body.token) {
              locks.delete(resource);
              return Response.json({ released: true });
            }
            return Response.json({ released: false });
          }
          if (pathname === '/claim-refresh') {
            const previous = refreshClaims.get(resource);
            if (previous && body.now - previous.claimedAt < 60_000) {
              return Response.json({ claimed: false });
            }
            refreshClaims.set(resource, { ...body, claimedAt: body.now });
            return Response.json({ claimed: true });
          }
          return new Response('Not found', { status: 404 });
        },
      };
    },
  };
}

function createMockUserDesktopDO() {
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
          return Response.json({ ok: true });
        },
      };
    },
  };
}

function createMockR2(initialKeys = []) {
  const objects = new Set(initialKeys);
  return {
    objects,
    async list({ prefix = '' } = {}) {
      const matched = [...objects].filter((k) => k.startsWith(prefix)).sort();
      return {
        objects: matched.map((key) => ({ key })),
        truncated: false,
      };
    },
    async delete(key) {
      objects.delete(key);
    },
  };
}

function createMockExecutionContext() {
  const pending = [];
  return {
    pending,
    waitUntil(promise) {
      pending.push(promise);
    },
    passThroughOnException() {},
  };
}

async function seedActiveUser(authKv, { uid, email, username, password = 'Password123', deletedAt, passwordChangedAt } = {}) {
  const passwordHash = await hashPassword(password);
  const now = Date.now();
  const userRecord = {
    uid,
    email,
    username,
    passwordHash,
    createdAt: now - 60_000,
    ...(deletedAt !== undefined ? { deletedAt } : {}),
    ...(passwordChangedAt !== undefined ? { passwordChangedAt } : {}),
  };
  await authKv.put(`user:${email}`, JSON.stringify(userRecord));
  await authKv.put(`uid:${uid}`, JSON.stringify({ email }));
  await authKv.put(`username:${username}`, JSON.stringify({ uid }));
  await authKv.put(`user_index:${uid}`, email);
  return userRecord;
}

describe('Unit 1: Auth hardening', () => {
  // -------------------------------------------------------------------------
  // Requirement 1: Missing user or uid record in AUTH_KV means 401 / null auth
  // -------------------------------------------------------------------------
  describe('1. missing user or uid index rejects sessions, refresh tokens, and wsTokens', () => {
    it('rejects valid session token and cleans KV when uid index or user record is missing', async () => {
      const authKv = createMockKV();
      const env = { AUTH_KV: authKv, JWT_SECRET: TEST_JWT_SECRET };
      const uid = 'uid-purged-1';
      const token = await signJWT({ uid, username: 'ghost' }, TEST_JWT_SECRET, 900);
      const now = Date.now();

      // Case A: uid index is missing (account purged)
      await authKv.put(
        `session:${token}`,
        JSON.stringify({ uid, issuedAt: now, expiresAt: now + 900_000 }),
      );
      const resNoUid = await authenticate(
        new Request('http://localhost/api/desktop', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        env,
      );
      assert.equal(resNoUid, null);
      assert.equal(authKv.store.has(`session:${token}`), false);

      // Case B: uid index exists, but user:{email} record is missing
      await authKv.put(`uid:${uid}`, JSON.stringify({ email: 'ghost@example.com' }));
      await authKv.put(
        `session:${token}`,
        JSON.stringify({ uid, issuedAt: now, expiresAt: now + 900_000 }),
      );
      const resNoUser = await authenticate(
        new Request('http://localhost/api/desktop', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        env,
      );
      assert.equal(resNoUser, null);
      assert.equal(authKv.store.has(`session:${token}`), false);

      // Case C: email re-registered by a different uid
      await authKv.put(
        'user:ghost@example.com',
        JSON.stringify({ uid: 'uid-different', email: 'ghost@example.com', username: 'newowner', createdAt: now }),
      );
      await authKv.put(
        `session:${token}`,
        JSON.stringify({ uid, issuedAt: now, expiresAt: now + 900_000 }),
      );
      const resMismatch = await authenticate(
        new Request('http://localhost/api/desktop', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        env,
      );
      assert.equal(resMismatch, null);
      assert.equal(authKv.store.has(`session:${token}`), false);
    });

    it('rejects refresh token with 401 when uid index, user record, or active status is missing', async () => {
      const authKv = createMockKV();
      const coordinator = createMockAuthCoordinator();
      const env = { AUTH_KV: authKv, AUTH_COORDINATOR: coordinator, JWT_SECRET: TEST_JWT_SECRET };
      const uid = 'uid-purged-refresh';
      const now = Date.now();

      // Missing uid index
      await authKv.put('session:old-access-1', JSON.stringify({ uid, issuedAt: now, expiresAt: now + 900_000 }));
      await authKv.put(
        'refresh:rt-missing-uid',
        JSON.stringify({ uid, username: 'ghost', accessToken: 'old-access-1', issuedAt: now, expiresAt: now + 3_600_000 }),
      );
      const r1 = await handleRefreshToken(
        new Request('http://localhost/api/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: 'rt-missing-uid' }),
        }),
        env,
      );
      assert.equal(r1.status, 401);
      assert.equal(authKv.store.has('refresh:rt-missing-uid'), false);
      assert.equal(authKv.store.has('session:old-access-1'), false);

      // uid index exists, user record missing
      await authKv.put(`uid:${uid}`, JSON.stringify({ email: 'ghost@example.com' }));
      await authKv.put(
        'refresh:rt-missing-user',
        JSON.stringify({ uid, username: 'ghost', accessToken: 'old-access-2', issuedAt: now, expiresAt: now + 3_600_000 }),
      );
      const r2 = await handleRefreshToken(
        new Request('http://localhost/api/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: 'rt-missing-user' }),
        }),
        env,
      );
      assert.equal(r2.status, 401);
      assert.equal(authKv.store.has('refresh:rt-missing-user'), false);

      // Soft-deleted user
      await seedActiveUser(authKv, { uid, email: 'ghost@example.com', username: 'ghost', deletedAt: now - 1000 });
      await authKv.put(
        'refresh:rt-soft-deleted',
        JSON.stringify({ uid, username: 'ghost', accessToken: 'old-access-3', issuedAt: now, expiresAt: now + 3_600_000 }),
      );
      const r3 = await handleRefreshToken(
        new Request('http://localhost/api/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: 'rt-soft-deleted' }),
        }),
        env,
      );
      assert.equal(r3.status, 401);
      assert.equal(authKv.store.has('refresh:rt-soft-deleted'), false);
    });
  });

  // -------------------------------------------------------------------------
  // Requirement 2: Chat WebSocket token one-time use + deletedAt + passwordChangedAt
  // -------------------------------------------------------------------------
  describe('2. chat WebSocket token replay prevention & account status checks', () => {
    it('accepts a valid wsToken once, records chatws-used:{jti}, and rejects replays', async () => {
      const authKv = createMockKV();
      const coordinator = createMockAuthCoordinator();
      await seedActiveUser(authKv, { uid: 'u-ws-1', email: 'ws1@example.com', username: 'wsuser' });
      const env = { AUTH_KV: authKv, AUTH_COORDINATOR: coordinator, JWT_SECRET: TEST_JWT_SECRET };

      const wsToken = await signChatWebSocketToken('u-ws-1', TEST_JWT_SECRET, 60);
      const req = () =>
        new Request(`http://localhost/api/agent/chat?wsToken=${encodeURIComponent(wsToken)}`);

      const first = await authenticateAgentChatWebSocket(req(), env);
      assert.deepEqual(first, { uid: 'u-ws-1', username: 'wsuser', kind: 'session' });

      // Must have recorded chatws-used:{jti} in AUTH_KV with TTL >= 120s
      const usedKeys = [...authKv.store.keys()].filter((k) => k.startsWith('chatws-used:'));
      assert.equal(usedKeys.length, 1);
      assert.ok((authKv.ttlStore.get(usedKeys[0]) ?? 0) >= 120);

      // Replay must be rejected
      const second = await authenticateAgentChatWebSocket(req(), env);
      assert.equal(second, null);
    });

    it('rejects wsToken replay using AUTH_KV even without AUTH_COORDINATOR', async () => {
      const authKv = createMockKV();
      await seedActiveUser(authKv, { uid: 'u-ws-kv', email: 'wskv@example.com', username: 'wskv' });
      const env = { AUTH_KV: authKv, JWT_SECRET: TEST_JWT_SECRET };

      const wsToken = await signChatWebSocketToken('u-ws-kv', TEST_JWT_SECRET, 60);
      const first = await authenticateAgentChatWebSocket(
        new Request(`http://localhost/api/agent/chat?wsToken=${encodeURIComponent(wsToken)}`),
        env,
      );
      assert.equal(first?.uid, 'u-ws-kv');

      const replay = await authenticateAgentChatWebSocket(
        new Request(`http://localhost/api/agent/chat?wsToken=${encodeURIComponent(wsToken)}`),
        env,
      );
      assert.equal(replay, null);
    });

    it('rejects wsToken when user is missing, soft-deleted, or password changed after iat', async () => {
      const authKv = createMockKV();
      const coordinator = createMockAuthCoordinator();
      const env = { AUTH_KV: authKv, AUTH_COORDINATOR: coordinator, JWT_SECRET: TEST_JWT_SECRET };

      // Missing user
      const missingTok = await signChatWebSocketToken('u-missing', TEST_JWT_SECRET, 60);
      assert.equal(
        await authenticateAgentChatWebSocket(
          new Request(`http://localhost/api/agent/chat?wsToken=${encodeURIComponent(missingTok)}`),
          env,
        ),
        null,
      );

      // Soft-deleted user
      await seedActiveUser(authKv, {
        uid: 'u-deleted',
        email: 'del@example.com',
        username: 'deluser',
        deletedAt: Date.now() - 5000,
      });
      const delTok = await signChatWebSocketToken('u-deleted', TEST_JWT_SECRET, 60);
      assert.equal(
        await authenticateAgentChatWebSocket(
          new Request(`http://localhost/api/agent/chat?wsToken=${encodeURIComponent(delTok)}`),
          env,
        ),
        null,
      );

      // Password changed in same second / after token iat
      await seedActiveUser(authKv, {
        uid: 'u-pwchg',
        email: 'pwchg@example.com',
        username: 'pwchguser',
        passwordChangedAt: Date.now() + 500,
      });
      const staleTok = await signChatWebSocketToken('u-pwchg', TEST_JWT_SECRET, 60);
      assert.equal(
        await authenticateAgentChatWebSocket(
          new Request(`http://localhost/api/agent/chat?wsToken=${encodeURIComponent(staleTok)}`),
          env,
        ),
        null,
      );

      // Password changed strictly before token iat -> allowed
      await seedActiveUser(authKv, {
        uid: 'u-pwok',
        email: 'pwok@example.com',
        username: 'pwokuser',
        passwordChangedAt: Date.now() - 5000,
      });
      const freshTok = await signChatWebSocketToken('u-pwok', TEST_JWT_SECRET, 60);
      const ok = await authenticateAgentChatWebSocket(
        new Request(`http://localhost/api/agent/chat?wsToken=${encodeURIComponent(freshTok)}`),
        env,
      );
      assert.equal(ok?.uid, 'u-pwok');
      assert.equal(ok?.username, 'pwokuser');
    });
  });

  // -------------------------------------------------------------------------
  // Requirement 3: ctx?.waitUntil for emails + SEND_EMAIL on signup
  // -------------------------------------------------------------------------
  describe('3. ctx?.waitUntil background emails & SEND_EMAIL binding on signup', () => {
    it('sends signup verification email via SEND_EMAIL inside ctx.waitUntil without blocking response', async () => {
      const authKv = createMockKV();
      const coordinator = createMockAuthCoordinator();
      const userDesktop = createMockUserDesktopDO();
      const ctx = createMockExecutionContext();

      let resolveEmail;
      let emailSent = false;
      const emailGate = new Promise((resolve) => {
        resolveEmail = resolve;
      });

      const env = {
        ENVIRONMENT: 'development',
        AUTH_KV: authKv,
        AUTH_COORDINATOR: coordinator,
        USER_DESKTOP: userDesktop,
        JWT_SECRET: TEST_JWT_SECRET,
        FROM_EMAIL: 'EternalOS <noreply@eternalos.app>',
        SEND_EMAIL: {
          async send() {
            await emailGate;
            emailSent = true;
          },
        },
      };

      const res = await handleSignup(
        new Request('http://localhost/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'newuser@example.com',
            password: 'Password123',
            username: 'newuser',
            acceptedTerms: true,
            confirmedAge: true,
            policyVersion: '2026-11-26',
          }),
        }),
        env,
        ctx,
      );

      assert.equal(res.status, 200);
      assert.equal(emailSent, false, 'response must not wait for email send');
      assert.equal(ctx.pending.length, 1, 'verification email work must be registered with ctx.waitUntil');

      // Legal consent preserved
      const storedUser = JSON.parse(authKv.store.get('user:newuser@example.com'));
      assert.ok(storedUser.tosAcceptedAt);
      assert.equal(storedUser.tosVersionAccepted, '2026-11-26');
      assert.ok(storedUser.ageConfirmedAt);

      resolveEmail();
      await Promise.all(ctx.pending);
      assert.equal(emailSent, true, 'SEND_EMAIL binding must send signup verification email');
    });

    it('runs forgot-password email work inside ctx.waitUntil in production so response latency does not leak existence', async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url) => {
        if (String(url).includes('challenges.cloudflare.com/turnstile/v0/siteverify')) {
          return Response.json({ success: true, action: 'forgot-password' });
        }
        return originalFetch(url);
      };

      try {
        const authKv = createMockKV();
        await seedActiveUser(authKv, { uid: 'u-fp', email: 'fp@example.com', username: 'fpuser' });
        const ctx = createMockExecutionContext();

        let releaseSend;
        let emailSent = false;
        const sendGate = new Promise((resolve) => {
          releaseSend = resolve;
        });

        const env = {
          ENVIRONMENT: 'production',
          TURNSTILE_SECRET: 'secret',
          AUTH_KV: authKv,
          FROM_EMAIL: 'noreply@eternalos.app',
          SEND_EMAIL: {
            async send() {
              await sendGate;
              emailSent = true;
            },
          },
        };

        const res = await handleForgotPassword(
          new Request('http://localhost/api/auth/forgot-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'fp@example.com', turnstileToken: 'tok' }),
          }),
          env,
          ctx,
        );

        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.resetToken, undefined, 'production must never return resetToken');
        assert.equal(emailSent, false, 'production response must return before email finishes');
        assert.equal(ctx.pending.length, 1);

        releaseSend();
        await Promise.all(ctx.pending);
        assert.equal(emailSent, true);
        const resetKeys = [...authKv.store.keys()].filter((k) => k.startsWith('reset:'));
        assert.equal(resetKeys.length, 1);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('runs change-username notification email inside ctx.waitUntil without blocking response', async () => {
      const authKv = createMockKV();
      const coordinator = createMockAuthCoordinator();
      const userDesktop = createMockUserDesktopDO();
      await seedActiveUser(authKv, {
        uid: 'u-cu',
        email: 'cu@example.com',
        username: 'oldname',
        password: 'Password123',
      });
      const ctx = createMockExecutionContext();

      let releaseSend;
      let emailSent = false;
      const sendGate = new Promise((resolve) => {
        releaseSend = resolve;
      });

      const env = {
        ENVIRONMENT: 'production',
        AUTH_KV: authKv,
        AUTH_COORDINATOR: coordinator,
        USER_DESKTOP: userDesktop,
        JWT_SECRET: TEST_JWT_SECRET,
        FROM_EMAIL: 'noreply@eternalos.app',
        SEND_EMAIL: {
          async send() {
            await sendGate;
            emailSent = true;
          },
        },
      };

      const res = await handleChangeUsername(
        new Request('http://localhost/api/auth/change-username', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ newUsername: 'newname', password: 'Password123' }),
        }),
        env,
        { uid: 'u-cu', username: 'oldname', kind: 'session' },
        ctx,
      );

      assert.equal(res.status, 200);
      assert.equal(emailSent, false);
      assert.equal(ctx.pending.length, 1);

      releaseSend();
      await Promise.all(ctx.pending);
      assert.equal(emailSent, true);
    });
  });

  // -------------------------------------------------------------------------
  // Requirement 4: Do not log recipient email addresses (PII)
  // -------------------------------------------------------------------------
  describe('4. redacts / omits recipient email PII from logs', () => {
    it('never logs recipient email addresses in sendEmail, handleForgotPassword, or handleSendVerification', async () => {
      const captured = [];
      const origWarn = console.warn;
      const origError = console.error;
      const origLog = console.log;
      console.warn = (...args) => captured.push(args.map(String).join(' '));
      console.error = (...args) => captured.push(args.map(String).join(' '));
      console.log = (...args) => captured.push(args.map(String).join(' '));

      try {
        const secretEmail = 'private.person@secret-domain.test';

        // Case A: sendEmail missing FROM_EMAIL
        await sendEmail({}, { to: secretEmail, subject: 'hi', html: '<p>hi</p>' });
        // Case B: sendEmail missing both SEND_EMAIL and RESEND_API_KEY
        await sendEmail({ FROM_EMAIL: 'noreply@eternalos.app' }, { to: secretEmail, subject: 'hi', html: '<p>hi</p>' });

        // Case C: handleForgotPassword when send fails
        const authKv = createMockKV();
        await seedActiveUser(authKv, { uid: 'u-pii', email: secretEmail, username: 'piiuser' });
        const env = {
          ENVIRONMENT: 'development',
          AUTH_KV: authKv,
          FROM_EMAIL: 'noreply@eternalos.app',
          SEND_EMAIL: {
            async send() {
              throw new Error('smtp down');
            },
          },
        };
        await handleForgotPassword(
          new Request('http://localhost/api/auth/forgot-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: secretEmail }),
          }),
          env,
        );

        // Case D: handleSendVerification when send fails
        await handleSendVerification(
          new Request('http://localhost/api/auth/send-verification', { method: 'POST' }),
          env,
          { uid: 'u-pii', username: 'piiuser', kind: 'session' },
        );

        for (const line of captured) {
          assert.equal(
            line.includes(secretEmail),
            false,
            `log line leaked recipient PII email: ${line}`,
          );
        }
      } finally {
        console.warn = origWarn;
        console.error = origError;
        console.log = origLog;
      }
    });
  });

  // -------------------------------------------------------------------------
  // Requirement 5: Google signup locks username claim with AuthCoordinator
  // -------------------------------------------------------------------------
  describe('5. Google signup username locking via AuthCoordinator', () => {
    it('acquires and releases signup:username:{username} lock and avoids colliding with locked candidates', async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async (url) => {
        const s = String(url);
        if (s.includes('oauth2.googleapis.com/token')) {
          return Response.json({ access_token: 'g-access', id_token: 'g-id', expires_in: 3600, token_type: 'Bearer' });
        }
        if (s.includes('googleapis.com/oauth2/v2/userinfo')) {
          return Response.json({
            id: 'google-sub-1',
            email: 'alice.google@example.com',
            verified_email: true,
            name: 'Alice Example',
            given_name: 'Alice',
          });
        }
        return originalFetch(url);
      };

      try {
        const authKv = createMockKV();
        const coordinator = createMockAuthCoordinator();
        const userDesktop = createMockUserDesktopDO();

        // Pre-hold the lock on `signup:username:alice` (simulating a concurrent signup)
        coordinator.locks.set('signup:username:alice', {
          token: 'other-request-lock',
          now: Date.now(),
          claimedAt: Date.now(),
          ttlMs: 60_000,
        });

        const env = {
          AUTH_KV: authKv,
          AUTH_COORDINATOR: coordinator,
          USER_DESKTOP: userDesktop,
          JWT_SECRET: TEST_JWT_SECRET,
          GOOGLE_CLIENT_ID: 'client-id',
          GOOGLE_CLIENT_SECRET: 'client-secret',
        };

        const res = await handleGoogleCallback(
          new Request('http://localhost/api/auth/google', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: 'auth-code', redirectUri: 'http://localhost/callback' }),
          }),
          env,
        );

        assert.equal(res.status, 200);
        const data = await res.json();
        assert.equal(data.isNewUser, true);
        assert.equal(data.user.username, 'alice1', 'must skip locked `alice` and claim `alice1`');

        // Verify AuthCoordinator lock claims & releases occurred
        assert.ok(
          coordinator.history.some(
            (h) => h.resource === 'signup:username:alice' && h.pathname === '/claim-lock',
          ),
        );
        assert.ok(
          coordinator.history.some(
            (h) => h.resource === 'signup:username:alice1' && h.pathname === '/claim-lock',
          ),
        );
        assert.ok(
          coordinator.history.some(
            (h) => h.resource === 'signup:username:alice1' && h.pathname === '/release-lock',
          ),
        );
        // Locks acquired by this request must be released
        assert.equal(coordinator.locks.has('signup:username:alice1'), false);
        assert.equal(coordinator.locks.has('signup:email:alice.google@example.com'), false);
        // Unrelated lock must remain untouched
        assert.equal(coordinator.locks.has('signup:username:alice'), true);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  // -------------------------------------------------------------------------
  // Requirement 6: Turnstile fails closed unless ENVIRONMENT === 'development'
  // -------------------------------------------------------------------------
  describe('6. Turnstile fail-closed when TURNSTILE_SECRET is unset outside development', () => {
    it('allows bypass only when ENVIRONMENT === development and fails closed otherwise', async () => {
      const req = new Request('http://localhost/api/auth/login', { method: 'POST' });

      assert.equal(await verifyTurnstile(req, {}), false, 'unset ENVIRONMENT must fail closed');
      assert.equal(
        await verifyTurnstile(req, { ENVIRONMENT: 'production' }),
        false,
        'production without secret must fail closed',
      );
      assert.equal(
        await verifyTurnstile(req, { ENVIRONMENT: 'staging' }),
        false,
        'non-development env without secret must fail closed',
      );
      assert.equal(
        await verifyTurnstile(req, { ENVIRONMENT: 'development' }),
        true,
        'explicit development env without secret allows bypass',
      );
    });

    it('rejects login and signup with 400 when TURNSTILE_SECRET is unset in production', async () => {
      const authKv = createMockKV();
      const env = { AUTH_KV: authKv, ENVIRONMENT: 'production', JWT_SECRET: TEST_JWT_SECRET };

      const loginRes = await handleLogin(
        new Request('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'a@example.com', password: 'Password123' }),
        }),
        env,
      );
      assert.equal(loginRes.status, 400);

      const signupRes = await handleSignup(
        new Request('http://localhost/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'a@example.com', password: 'Password123', username: 'alice' }),
        }),
        env,
      );
      assert.equal(signupRes.status, 400);
    });
  });

  // -------------------------------------------------------------------------
  // Requirement 7: accountPurge cleans sessions, refresh tokens, analytics,
  //                guestbook rate limits, and email rate limits
  // -------------------------------------------------------------------------
  describe('7. accountPurge removes sessions, refresh tokens, analytics, guestbook, and email rate limits', () => {
    it('deletes all target-uid state while preserving other users state', async () => {
      const uid = 'uid-target';
      const otherUid = 'uid-other';
      const email = 'target@example.com';
      const otherEmail = 'other@example.com';
      const now = Date.now();

      const authKv = createMockKV();
      const desktopKv = createMockKV();
      const r2 = createMockR2([`${uid}/file.png`, `${otherUid}/file.png`]);
      const userDesktop = createMockUserDesktopDO();

      // Seed target & other users
      await seedActiveUser(authKv, { uid, email, username: 'targetuser' });
      await seedActiveUser(authKv, { uid: otherUid, email: otherEmail, username: 'otheruser' });
      await authKv.put(`pending-deletion:${uid}`, JSON.stringify({ uid, email, hardDeleteAt: now - 1000 }));

      // Metadata-tagged sessions & refresh tokens (new style)
      await authKv.put(
        'session:target-meta-sess',
        JSON.stringify({ uid, issuedAt: now, expiresAt: now + 900_000 }),
        { metadata: { uid } },
      );
      await authKv.put(
        'refresh:target-meta-rt',
        JSON.stringify({ uid, username: 'targetuser', accessToken: 'target-meta-sess', issuedAt: now, expiresAt: now + 900_000 }),
        { metadata: { uid } },
      );
      await authKv.put(
        'session:other-meta-sess',
        JSON.stringify({ uid: otherUid, issuedAt: now, expiresAt: now + 900_000 }),
        { metadata: { uid: otherUid } },
      );
      await authKv.put(
        'refresh:other-meta-rt',
        JSON.stringify({ uid: otherUid, username: 'otheruser', accessToken: 'other-meta-sess', issuedAt: now, expiresAt: now + 900_000 }),
        { metadata: { uid: otherUid } },
      );

      // Legacy sessions & refresh tokens (no KV metadata)
      await authKv.put(
        'session:target-legacy-sess',
        JSON.stringify({ uid, issuedAt: now, expiresAt: now + 900_000 }),
      );
      await authKv.put(
        'refresh:target-legacy-rt',
        JSON.stringify({ uid, username: 'targetuser', accessToken: 'target-legacy-sess', issuedAt: now, expiresAt: now + 900_000 }),
      );
      await authKv.put(
        'session:other-legacy-sess',
        JSON.stringify({ uid: otherUid, issuedAt: now, expiresAt: now + 900_000 }),
      );
      await authKv.put(
        'refresh:other-legacy-rt',
        JSON.stringify({ uid: otherUid, username: 'otheruser', accessToken: 'other-legacy-sess', issuedAt: now, expiresAt: now + 900_000 }),
      );

      // Guestbook rate-limit keys (AUTH_KV)
      await authKv.put(`guestbook:${uid}:widget-1:1.2.3.4`, String(now));
      await authKv.put(`guestbook:${uid}:widget-2:5.6.7.8`, String(now));
      await authKv.put(`guestbook:${otherUid}:widget-1:1.2.3.4`, String(now));

      // Email rate-limit keys (AUTH_KV)
      await authKv.put(`email-ratelimit:${email}`, JSON.stringify([now]));
      await authKv.put(`email-ratelimit:verify:${email}`, JSON.stringify([now]));
      await authKv.put(`email-ratelimit:${otherEmail}`, JSON.stringify([now]));
      await authKv.put(`email-ratelimit:verify:${otherEmail}`, JSON.stringify([now]));

      // Analytics keys (DESKTOP_KV)
      await desktopKv.put(`views:${uid}:total`, '42');
      await desktopKv.put(`views:${uid}:daily:2026-11-26`, '7');
      await desktopKv.put(`viewlog:${uid}:deadbeef01234567`, '1');
      await desktopKv.put(`views:${otherUid}:total`, '99');
      await desktopKv.put(`viewlog:${otherUid}:feedface89abcdef`, '1');

      const env = {
        AUTH_KV: authKv,
        DESKTOP_KV: desktopKv,
        ETERNALOS_FILES: r2,
        USER_DESKTOP: userDesktop,
        APP_RUNNER: {
          getByName() {
            return { async purge() {} };
          },
        },
        JWT_SECRET: TEST_JWT_SECRET,
      };

      const result = await purgeAccount(env, { uid, email, hardDeleteAt: now - 1000 });
      assert.equal(result.completed, true);

      // All target keys must be deleted
      for (const k of [
        'session:target-meta-sess',
        'refresh:target-meta-rt',
        'session:target-legacy-sess',
        'refresh:target-legacy-rt',
        `guestbook:${uid}:widget-1:1.2.3.4`,
        `guestbook:${uid}:widget-2:5.6.7.8`,
        `email-ratelimit:${email}`,
        `email-ratelimit:verify:${email}`,
        `user:${email}`,
        `uid:${uid}`,
        'username:targetuser',
        `user_index:${uid}`,
        `pending-deletion:${uid}`,
      ]) {
        assert.equal(authKv.store.has(k), false, `expected AUTH_KV key ${k} to be purged`);
      }

      for (const k of [
        `views:${uid}:total`,
        `views:${uid}:daily:2026-11-26`,
        `viewlog:${uid}:deadbeef01234567`,
      ]) {
        assert.equal(desktopKv.store.has(k), false, `expected DESKTOP_KV key ${k} to be purged`);
      }

      // Other user's keys must remain untouched
      for (const k of [
        'session:other-meta-sess',
        'refresh:other-meta-rt',
        'session:other-legacy-sess',
        'refresh:other-legacy-rt',
        `guestbook:${otherUid}:widget-1:1.2.3.4`,
        `email-ratelimit:${otherEmail}`,
        `email-ratelimit:verify:${otherEmail}`,
        `user:${otherEmail}`,
        `uid:${otherUid}`,
        'username:otheruser',
      ]) {
        assert.equal(authKv.store.has(k), true, `expected other user AUTH_KV key ${k} to survive`);
      }

      for (const k of [
        `views:${otherUid}:total`,
        `viewlog:${otherUid}:feedface89abcdef`,
      ]) {
        assert.equal(desktopKv.store.has(k), true, `expected other user DESKTOP_KV key ${k} to survive`);
      }
    });
  });
});
