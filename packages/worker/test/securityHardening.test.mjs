import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./tsModuleHooks.mjs', import.meta.url));

const { handleForgotPassword } = await import('../src/routes/auth.ts');
const { authenticateFileRequest, issueFileToken } = await import('../src/middleware/auth.ts');

function createMockKV() {
  const map = new Map();
  return {
    async get(key, type) {
      const value = map.get(key) ?? null;
      if (value === null) return null;
      return type === 'json' ? JSON.parse(value) : value;
    },
    async put(key, value) {
      map.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    },
    async delete(key) {
      map.delete(key);
    },
  };
}

describe('security hardening regressions', () => {
  it('requires Turnstile verification on forgot-password when TURNSTILE_SECRET is set', async () => {
    const originalFetch = globalThis.fetch;
    let verifiedAction = null;
    globalThis.fetch = async (url, init) => {
      if (String(url).includes('challenges.cloudflare.com/turnstile/v0/siteverify')) {
        const params = new URLSearchParams(String(init?.body || ''));
        const token = params.get('response');
        if (token === 'valid-token') {
          verifiedAction = 'forgot-password';
          return Response.json({ success: true, action: 'forgot-password' });
        }
        if (token === 'wrong-action-token') {
          return Response.json({ success: true, action: 'login' });
        }
        return Response.json({ success: false });
      }
      return originalFetch(url, init);
    };

    try {
      const env = {
        AUTH_KV: createMockKV(),
        TURNSTILE_SECRET: 'test-turnstile-secret',
      };

      // Missing token must be rejected with 400
      const missingRes = await handleForgotPassword(
        new Request('http://localhost/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'user@example.com' }),
        }),
        env,
      );
      assert.equal(missingRes.status, 400);
      const missingJson = await missingRes.json();
      assert.match(missingJson.error, /CAPTCHA/i);

      // Token with wrong Turnstile action must be rejected
      const wrongActionRes = await handleForgotPassword(
        new Request('http://localhost/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'user@example.com', turnstileToken: 'wrong-action-token' }),
        }),
        env,
      );
      assert.equal(wrongActionRes.status, 400);

      // Valid token with matching forgot-password action succeeds
      const okRes = await handleForgotPassword(
        new Request('http://localhost/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'user@example.com', turnstileToken: 'valid-token' }),
        }),
        env,
      );
      assert.equal(okRes.status, 200);
      assert.equal(verifiedAction, 'forgot-password');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('propagates file token scope through issueFileToken and authenticateFileRequest', async () => {
    const env = {
      JWT_SECRET: 'unit-test-secret-0123456789',
      AUTH_KV: createMockKV(),
    };

    const scopedFt = await issueFileToken(env, 'user-123', 'item-abc');
    const scopedAuth = await authenticateFileRequest(
      new Request(`http://localhost/api/files/user-123/item-abc/photo.png?ft=${encodeURIComponent(scopedFt)}`),
      env,
    );
    assert.deepEqual(scopedAuth, {
      uid: 'user-123',
      username: '',
      kind: 'file',
      fileScope: 'item-abc',
    });

    const unscopedFt = await issueFileToken(env, 'user-123');
    const unscopedAuth = await authenticateFileRequest(
      new Request(`http://localhost/api/files/user-123/item-abc/photo.png?ft=${encodeURIComponent(unscopedFt)}`),
      env,
    );
    assert.deepEqual(unscopedAuth, {
      uid: 'user-123',
      username: '',
      kind: 'file',
    });
  });
});
