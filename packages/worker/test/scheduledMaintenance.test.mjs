import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./tsModuleHooks.mjs', import.meta.url));

const { runScheduledMaintenance, TRASH_CLEANUP_CURSOR_KEY } = await import(
  '../src/utils/scheduledMaintenance.ts'
);
const { dispatchRequest, exact } = await import('../src/routes/router.ts');

function createPaginatedMockKV(initialEntries = {}) {
  const store = new Map(Object.entries(initialEntries));
  return {
    store,
    async get(key, type) {
      const value = store.get(key) ?? null;
      if (value === null) return null;
      return type === 'json' ? JSON.parse(value) : value;
    },
    async put(key, value) {
      store.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    },
    async delete(key) {
      store.delete(key);
    },
    async list({ prefix = '', cursor, limit = 1000 } = {}) {
      const all = [...store.keys()]
        .filter((k) => k.startsWith(prefix))
        .sort();
      const offset = cursor ? Number.parseInt(cursor, 10) : 0;
      const slice = all.slice(offset, offset + limit);
      const nextOffset = offset + slice.length;
      const list_complete = nextOffset >= all.length;
      return {
        keys: slice.map((name) => ({ name })),
        list_complete,
        cursor: list_complete ? undefined : String(nextOffset),
      };
    },
  };
}

describe('resumable scheduled maintenance & ops controls', () => {
  it('checkpoints and resumes trash cleanup across bounded cron runs until complete', async () => {
    const authKv = createPaginatedMockKV({
      'user_index:u1': 'u1@example.com',
      'user_index:u2': 'u2@example.com',
      'user_index:u3': 'u3@example.com',
      'user_index:u4': 'u4@example.com',
      'user_index:u5': 'u5@example.com',
    });

    const cleanedUids = [];
    const deletedR2Keys = [];

    const env = {
      AUTH_KV: authKv,
      TRASH_CLEANUP_MAX_USERS: '2',
      USER_DESKTOP: {
        idFromName(uid) {
          return uid;
        },
        get(uid) {
          return {
            async fetch() {
              cleanedUids.push(uid);
              return Response.json({ deleted: 1, r2Keys: [`${uid}/item/old.png`] });
            },
          };
        },
      },
      ETERNALOS_FILES: {
        async delete(keys) {
          if (Array.isArray(keys)) {
            deletedR2Keys.push(...keys);
          } else {
            deletedR2Keys.push(keys);
          }
        },
      },
    };

    // Run 1: processes u1, u2 and checkpoints cursor at offset 2
    const run1 = await runScheduledMaintenance(env);
    assert.equal(run1.usersProcessed, 2);
    assert.equal(run1.resumedFromCursor, false);
    assert.equal(run1.hasMoreUsers, true);
    assert.equal(run1.trashDeleted, 2);
    assert.equal(run1.r2Deleted, 2);
    assert.equal(authKv.store.get(TRASH_CLEANUP_CURSOR_KEY), '2');

    // Run 2: resumes at cursor 2 -> processes u3, u4 and advances cursor to 4
    const run2 = await runScheduledMaintenance(env);
    assert.equal(run2.usersProcessed, 2);
    assert.equal(run2.resumedFromCursor, true);
    assert.equal(run2.hasMoreUsers, true);
    assert.equal(authKv.store.get(TRASH_CLEANUP_CURSOR_KEY), '4');

    // Run 3: finishes u5 and deletes the cursor checkpoint
    const run3 = await runScheduledMaintenance(env);
    assert.equal(run3.usersProcessed, 1);
    assert.equal(run3.resumedFromCursor, true);
    assert.equal(run3.hasMoreUsers, false);
    assert.equal(authKv.store.has(TRASH_CLEANUP_CURSOR_KEY), false);

    assert.deepEqual(cleanedUids, ['u1', 'u2', 'u3', 'u4', 'u5']);
    assert.deepEqual(deletedR2Keys, [
      'u1/item/old.png',
      'u2/item/old.png',
      'u3/item/old.png',
      'u4/item/old.png',
      'u5/item/old.png',
    ]);
  });

  it('attaches X-Request-Id and enforces MAINTENANCE_MODE while keeping /api/health alive', async () => {
    const routes = [
      {
        name: 'health',
        method: '*',
        match: exact('/api/health'),
        policy: { auth: 'none', rateLimit: null },
        decorate: false,
        handler: (c) =>
          Response.json({
            status: c.env.MAINTENANCE_MODE === 'true' ? 'maintenance' : 'ok',
          }),
      },
      {
        name: 'sample',
        method: 'GET',
        match: exact('/api/desktop'),
        policy: { auth: 'none', rateLimit: null },
        handler: () => Response.json({ items: [] }),
      },
    ];

    const normalEnv = { ENVIRONMENT: 'development' };
    const okRes = await dispatchRequest(
      new Request('http://localhost/api/desktop', { headers: { 'CF-Ray': 'abc123-IAD' } }),
      normalEnv,
      {},
      routes,
    );
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get('X-Request-Id'), 'abc123-IAD');

    const maintEnv = { ENVIRONMENT: 'development', MAINTENANCE_MODE: 'true' };
    const blockedRes = await dispatchRequest(
      new Request('http://localhost/api/desktop'),
      maintEnv,
      {},
      routes,
    );
    assert.equal(blockedRes.status, 503);
    assert.equal(blockedRes.headers.get('Retry-After'), '300');
    assert.ok(blockedRes.headers.get('X-Request-Id'));
    const blockedBody = await blockedRes.json();
    assert.equal(blockedBody.maintenance, true);

    const healthRes = await dispatchRequest(
      new Request('http://localhost/api/health'),
      maintEnv,
      {},
      routes,
    );
    assert.equal(healthRes.status, 200);
    const healthBody = await healthRes.json();
    assert.equal(healthBody.status, 'maintenance');
  });
});
