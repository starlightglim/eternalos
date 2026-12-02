import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

register(new URL('./tsModuleHooks.mjs', import.meta.url));

const { BazaarCoordinator, BAZAAR_CATALOG_NAME } = await import('../src/durable-objects/BazaarCoordinator.ts');
const {
  handleBazaarPublish,
  handleBazaarPublishGame,
  handleBazaarBrowse,
  handleBazaarMyPacks,
  handleBazaarInstall,
  handleBazaarDelete,
  handleBazaarGetPack,
} = await import('../src/routes/bazaar.ts');

// Minimal valid 1x1 PNG bytes for test fixtures.
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

function makePngFile(name, extraByte = 0) {
  const bytes = new Uint8Array(PNG_BYTES.length + 1);
  bytes.set(PNG_BYTES, 0);
  bytes[PNG_BYTES.length] = extraByte;
  return new File([bytes], name, { type: 'image/png' });
}

function createMockKV() {
  const map = new Map();
  let getCalls = 0;
  let putCalls = 0;
  return {
    map,
    get getCalls() { return getCalls; },
    get putCalls() { return putCalls; },
    resetCounters() {
      getCalls = 0;
      putCalls = 0;
    },
    async get(key, type) {
      getCalls++;
      const value = map.get(key) ?? null;
      if (value === null) return null;
      return type === 'json' ? JSON.parse(value) : value;
    },
    async put(key, value) {
      putCalls++;
      map.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    },
    async delete(key) {
      map.delete(key);
    },
  };
}

function createMockR2() {
  const map = new Map();
  return {
    map,
    async put(key, value, options = {}) {
      const bytes = value instanceof ArrayBuffer
        ? new Uint8Array(value)
        : typeof value === 'string'
          ? new TextEncoder().encode(value)
          : new Uint8Array(value);
      map.set(key, { bytes, options });
    },
    async get(key) {
      const entry = map.get(key);
      if (!entry) return null;
      return {
        body: entry.bytes,
        size: entry.bytes.byteLength,
        httpEtag: `"${key}"`,
        httpMetadata: entry.options.httpMetadata,
        async json() {
          return JSON.parse(new TextDecoder().decode(entry.bytes));
        },
      };
    },
    async delete(key) {
      map.delete(key);
    },
    async list({ prefix = '' } = {}) {
      const objects = [];
      for (const key of map.keys()) {
        if (key.startsWith(prefix)) objects.push({ key });
      }
      return { objects, truncated: false };
    },
  };
}

/**
 * Wrap Node's built-in DatabaseSync as a Cloudflare Durable Object SqlStorage.
 */
function createSqlStorage() {
  const db = new DatabaseSync(':memory:');
  return {
    db,
    exec(query, ...bindings) {
      const stmt = db.prepare(query);
      const isSelect = /^\s*SELECT\b/i.test(query);
      const rows = isSelect ? stmt.all(...bindings) : (stmt.run(...bindings), []);
      return {
        toArray() {
          return rows;
        },
        one() {
          if (rows.length !== 1) {
            throw new Error(`Expected exactly 1 row, got ${rows.length}`);
          }
          return rows[0];
        },
      };
    },
  };
}

function createTestEnv() {
  const kv = createMockKV();
  const r2 = createMockR2();
  const instances = new Map();

  const env = {
    DESKTOP_KV: kv,
    ETERNALOS_FILES: r2,
    BAZAAR_COORDINATOR: {
      idFromName(name) {
        return name;
      },
      get(id) {
        const key = String(id);
        let coordinator = instances.get(key);
        if (!coordinator) {
          const sql = createSqlStorage();
          // Serialize blockConcurrencyWhile like Cloudflare DOs.
          let chain = Promise.resolve();
          const state = {
            storage: { sql },
            blockConcurrencyWhile(fn) {
              const next = chain.then(fn, fn);
              chain = next.catch(() => {});
              return next;
            },
          };
          coordinator = new BazaarCoordinator(state, env);
          instances.set(key, coordinator);
        }
        return {
          fetch(input, init) {
            const req = input instanceof Request ? input : new Request(input, init);
            return coordinator.fetch(req);
          },
        };
      },
    },
  };

  return { env, kv, r2, instances };
}

function makeAuth(uid, username = `user_${uid}`) {
  return { uid, username };
}

async function publishPack(env, auth, manifest, assets = {}, preview = makePngFile('preview.png')) {
  const form = new FormData();
  form.set('manifest', typeof manifest === 'string' ? manifest : JSON.stringify(manifest));
  if (preview !== null) form.set('preview', preview);
  for (const [key, file] of Object.entries(assets)) {
    form.set(`asset_${key}`, file);
  }
  const req = new Request('http://localhost/api/bazaar/publish', {
    method: 'POST',
    body: form,
  });
  return handleBazaarPublish(req, env, auth);
}

describe('bazaar hardening', () => {
  it('serves paginated browse and my-packs from BazaarCoordinator without N KV gets', async () => {
    const { env, kv } = createTestEnv();
    const alice = makeAuth('alice', 'alice');
    const bob = makeAuth('bob', 'bob');

    // Publish 5 packs across two authors and types.
    const published = [];
    for (let i = 1; i <= 4; i++) {
      const res = await publishPack(env, alice, {
        type: i <= 3 ? 'cursor' : 'icon',
        name: `Alice Pack ${i}`,
        description: i === 2 ? 'Special 100% pixel_art set' : `Pack #${i}`,
        tags: ['retro', `tag${i}`],
        config: {},
      });
      assert.equal(res.status, 200);
      published.push((await res.json()).pack);
    }
    const bobRes = await publishPack(env, bob, {
      type: 'cursor',
      name: 'Bob Cursor Pack',
      description: 'Another cursor pack',
      tags: ['neon'],
      config: {},
    });
    assert.equal(bobRes.status, 200);
    const bobPack = (await bobRes.json()).pack;

    // Give Alice Pack 2 two installs and Bob Pack one install so browse order is deterministic.
    await handleBazaarInstall(new Request('http://localhost/api/bazaar/install/x', { method: 'POST' }), env, alice, published[1].packId);
    await handleBazaarInstall(new Request('http://localhost/api/bazaar/install/x', { method: 'POST' }), env, bob, published[1].packId);
    await handleBazaarInstall(new Request('http://localhost/api/bazaar/install/x', { method: 'POST' }), env, alice, bobPack.packId);

    // Reset KV counters: browse & my-packs must NOT read KV per pack.
    kv.resetCounters();

    const page1Res = await handleBazaarBrowse(new Request('http://localhost/api/bazaar/browse?type=cursor&limit=2&page=1'), env);
    assert.equal(page1Res.status, 200);
    const page1 = await page1Res.json();
    assert.equal(page1.total, 4);
    assert.equal(page1.pageSize, 2);
    assert.equal(page1.packs.length, 2);
    assert.equal(page1.packs[0].packId, published[1].packId);
    assert.equal(page1.packs[0].installs, 2);
    assert.equal(page1.packs[1].packId, bobPack.packId);
    assert.equal(page1.packs[1].installs, 1);
    assert.ok(page1.nextCursor, 'page 1 should return nextCursor');

    // Follow cursor to page 2.
    const page2Res = await handleBazaarBrowse(
      new Request(`http://localhost/api/bazaar/browse?type=cursor&limit=2&cursor=${encodeURIComponent(page1.nextCursor)}`),
      env,
    );
    assert.equal(page2Res.status, 200);
    const page2 = await page2Res.json();
    assert.equal(page2.packs.length, 2);
    assert.equal(page2.nextCursor, undefined);
    const seenIds = new Set([...page1.packs, ...page2.packs].map((p) => p.packId));
    assert.equal(seenIds.size, 4);

    // Search query properly escapes SQL LIKE wildcards (% and _).
    const searchRes = await handleBazaarBrowse(
      new Request('http://localhost/api/bazaar/browse?q=100%25%20pixel_art'),
      env,
    );
    const searchBody = await searchRes.json();
    assert.equal(searchBody.total, 1);
    assert.equal(searchBody.packs[0].packId, published[1].packId);

    // Malformed page/limit params degrade gracefully instead of NaN.
    const weirdRes = await handleBazaarBrowse(
      new Request('http://localhost/api/bazaar/browse?page=abc&limit=-9'),
      env,
    );
    assert.equal(weirdRes.status, 200);
    const weirdBody = await weirdRes.json();
    assert.equal(weirdBody.page, 1);
    assert.equal(weirdBody.pageSize, 20);
    assert.equal(weirdBody.total, 5);

    // Paginated my-packs via cursor + offset.
    const mine1Res = await handleBazaarMyPacks(
      new Request('http://localhost/api/bazaar/my-packs?limit=2&page=1'),
      env,
      alice,
    );
    assert.equal(mine1Res.status, 200);
    const mine1 = await mine1Res.json();
    assert.equal(mine1.total, 4);
    assert.equal(mine1.packs.length, 2);
    assert.ok(mine1.nextCursor);

    const mine2Res = await handleBazaarMyPacks(
      new Request(`http://localhost/api/bazaar/my-packs?limit=2&cursor=${encodeURIComponent(mine1.nextCursor)}`),
      env,
      alice,
    );
    const mine2 = await mine2Res.json();
    assert.equal(mine2.packs.length, 2);
    assert.equal(mine2.nextCursor, undefined);
    const aliceIds = new Set([...mine1.packs, ...mine2.packs].map((p) => p.packId));
    assert.equal(aliceIds.size, 4);

    // Zero KV gets across all browse + search + my-packs calls!
    assert.equal(kv.getCalls, 0, `expected 0 KV gets for browse/my-packs, got ${kv.getCalls}`);
  });

  it('lazily migrates pre-existing legacy KV packs once and serves subsequent reads from coordinator', async () => {
    const { env, kv } = createTestEnv();
    const legacyAuthor = makeAuth('legacy-uid', 'legacyuser');

    // Seed pre-existing KV data directly (before coordinator has ever been hit).
    const legacyPack = {
      packId: 'legacy-pack-1',
      type: 'cursor',
      name: 'Legacy Cursor',
      description: 'Existed before coordinator migration',
      authorUid: legacyAuthor.uid,
      authorUsername: legacyAuthor.username,
      version: '1.0.0',
      previewUrl: '/api/bazaar/assets/legacy-pack-1/preview.png',
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      installs: 7,
      tags: ['classic'],
      assets: {},
      config: { 'cursor.image.default': '/api/bazaar/assets/legacy-pack-1/arrow.png' },
    };
    await kv.put('bazaar:pack:legacy-pack-1', JSON.stringify(legacyPack));
    await kv.put('bazaar:type:cursor', JSON.stringify(['legacy-pack-1']));

    // First browse triggers one-time migration from legacy KV indexes.
    const firstBrowse = await (await handleBazaarBrowse(new Request('http://localhost/api/bazaar/browse?type=cursor'), env)).json();
    assert.equal(firstBrowse.total, 1);
    assert.equal(firstBrowse.packs[0].packId, 'legacy-pack-1');
    assert.equal(firstBrowse.packs[0].installs, 7);

    // Subsequent browse + my-packs require zero KV reads.
    kv.resetCounters();
    const secondBrowse = await (await handleBazaarBrowse(new Request('http://localhost/api/bazaar/browse'), env)).json();
    assert.equal(secondBrowse.total, 1);
    const mine = await (await handleBazaarMyPacks(new Request('http://localhost/api/bazaar/my-packs'), env, legacyAuthor)).json();
    assert.equal(mine.total, 1);
    assert.equal(mine.packs[0].packId, 'legacy-pack-1');
    assert.equal(kv.getCalls, 0);

    // Out-of-band legacy KV pack not in bazaar:type:* still backfills cleanly on install.
    const orphanPack = { ...legacyPack, packId: 'legacy-orphan-2', name: 'Orphan Legacy', installs: 3 };
    await kv.put('bazaar:pack:legacy-orphan-2', JSON.stringify(orphanPack));
    const installRes = await handleBazaarInstall(
      new Request('http://localhost/api/bazaar/install/legacy-orphan-2', { method: 'POST' }),
      env,
      makeAuth('installer-1'),
      'legacy-orphan-2',
    );
    assert.equal(installRes.status, 200);
    const installBody = await installRes.json();
    assert.equal(installBody.pack.installs, 4);
  });

  it('serializes concurrent publishes through BazaarCoordinator without lost index updates', async () => {
    const { env } = createTestEnv();
    const author = makeAuth('burst-author', 'bursty');

    const responses = await Promise.all(
      Array.from({ length: 12 }, (_, idx) => publishPack(env, author, {
        type: 'skin',
        name: `Concurrent Skin ${idx}`,
        description: 'Parallel publish test',
        tags: ['concurrent'],
        config: {},
      })),
    );
    assert.ok(responses.every((r) => r.status === 200));

    const browse = await (await handleBazaarBrowse(new Request('http://localhost/api/bazaar/browse?type=skin&limit=50'), env)).json();
    assert.equal(browse.total, 12);
    assert.equal(browse.packs.length, 12);

    const mine = await (await handleBazaarMyPacks(new Request('http://localhost/api/bazaar/my-packs'), env, author)).json();
    assert.equal(mine.total, 12);
    assert.equal(mine.packs.length, 12);
  });

  it('dedupes installs per user and refuses (404) without resurrecting deleted packs', async () => {
    const { env, kv } = createTestEnv();
    const author = makeAuth('author-1', 'author1');
    const userA = makeAuth('user-a', 'usera');
    const userB = makeAuth('user-b', 'userb');

    const pubRes = await publishPack(env, author, {
      type: 'cursor',
      name: 'Dedup Cursor',
      description: 'Tests install deduplication',
      tags: ['test'],
      config: { 'cursor.image.default': '/api/cursors/default.png' },
    });
    assert.equal(pubRes.status, 200);
    const { pack } = await pubRes.json();

    // User A clicks install 5 times concurrently -> counted exactly once!
    const userAInstalls = await Promise.all(
      Array.from({ length: 5 }, () => handleBazaarInstall(
        new Request(`http://localhost/api/bazaar/install/${pack.packId}`, { method: 'POST' }),
        env,
        userA,
        pack.packId,
      )),
    );
    assert.ok(userAInstalls.every((r) => r.status === 200));

    // Another repeat install by User A stays at 1 and reports alreadyInstalled.
    const repeatRes = await handleBazaarInstall(
      new Request(`http://localhost/api/bazaar/install/${pack.packId}`, { method: 'POST' }),
      env,
      userA,
      pack.packId,
    );
    const repeatBody = await repeatRes.json();
    assert.equal(repeatBody.pack.installs, 1);
    assert.equal(repeatBody.alreadyInstalled, true);
    assert.equal(repeatBody.config['cursor.image.default'], '/api/cursors/default.png');

    // User B installs -> increments to 2.
    const userBRes = await handleBazaarInstall(
      new Request(`http://localhost/api/bazaar/install/${pack.packId}`, { method: 'POST' }),
      env,
      userB,
      pack.packId,
    );
    const userBBody = await userBRes.json();
    assert.equal(userBBody.pack.installs, 2);
    assert.equal(userBBody.alreadyInstalled, false);

    // Single-pack GET reflects authoritative count from coordinator.
    const getBody = await (await handleBazaarGetPack(
      new Request(`http://localhost/api/bazaar/pack/${pack.packId}`),
      env,
      pack.packId,
    )).json();
    assert.equal(getBody.pack.installs, 2);

    // Save raw KV snapshot so we can also simulate stale KV after deletion.
    const staleKvSnapshot = kv.map.get(`bazaar:pack:${pack.packId}`);

    // Author deletes the pack.
    const delRes = await handleBazaarDelete(
      new Request(`http://localhost/api/bazaar/pack/${pack.packId}`, { method: 'DELETE' }),
      env,
      author,
      pack.packId,
    );
    assert.equal(delRes.status, 200);

    // Installing deleted pack returns 404.
    const afterDeleteInstall = await handleBazaarInstall(
      new Request(`http://localhost/api/bazaar/install/${pack.packId}`, { method: 'POST' }),
      env,
      makeAuth('user-c'),
      pack.packId,
    );
    assert.equal(afterDeleteInstall.status, 404);

    // Even if KV still serves a stale copy due to eventual consistency,
    // tombstones prevent resurrection on install AND return 404 on GET.
    await kv.put(`bazaar:pack:${pack.packId}`, staleKvSnapshot);
    const staleInstall = await handleBazaarInstall(
      new Request(`http://localhost/api/bazaar/install/${pack.packId}`, { method: 'POST' }),
      env,
      makeAuth('user-d'),
      pack.packId,
    );
    assert.equal(staleInstall.status, 404);

    const staleGet = await handleBazaarGetPack(
      new Request(`http://localhost/api/bazaar/pack/${pack.packId}`),
      env,
      pack.packId,
    );
    assert.equal(staleGet.status, 404);

    // Browse still does not list the deleted pack.
    const browseAfter = await (await handleBazaarBrowse(new Request('http://localhost/api/bazaar/browse'), env)).json();
    assert.equal(browseAfter.total, 0);

    // Installing a never-existed pack returns 404.
    const missingInstall = await handleBazaarInstall(
      new Request('http://localhost/api/bazaar/install/does-not-exist', { method: 'POST' }),
      env,
      userA,
      'does-not-exist',
    );
    assert.equal(missingInstall.status, 404);
  });

  it('rejects non-string manifest.name and malformed manifest fields with 400 (never 500)', async () => {
    const { env } = createTestEnv();
    const author = makeAuth('validator-user', 'val');

    const invalidManifests = [
      // Non-string manifest.name cases
      { type: 'cursor', name: 12345, tags: [], config: {} },
      { type: 'cursor', name: { title: 'obj' }, tags: [], config: {} },
      { type: 'cursor', name: ['arr'], tags: [], config: {} },
      { type: 'cursor', name: true, tags: [], config: {} },
      { type: 'cursor', name: null, tags: [], config: {} },
      { type: 'cursor', name: '    ', tags: [], config: {} },
      // Non-string description
      { type: 'cursor', name: 'Valid Name', description: 999, tags: [], config: {} },
      { type: 'cursor', name: 'Valid Name', description: { a: 1 }, tags: [], config: {} },
      // Non-array / non-string tags
      { type: 'cursor', name: 'Valid Name', tags: 'retro', config: {} },
      { type: 'cursor', name: 'Valid Name', tags: [123], config: {} },
      // Non-object config
      { type: 'cursor', name: 'Valid Name', tags: [], config: ['bad'] },
      // Non-string type
      { type: 123, name: 'Valid Name', tags: [], config: {} },
      // Non-object top-level JSON
      '"just-a-string"',
      '[]',
      'null',
    ];

    for (const bad of invalidManifests) {
      const res = await publishPack(env, author, bad);
      assert.equal(
        res.status,
        400,
        `expected 400 for manifest ${JSON.stringify(bad)}, got ${res.status}`,
      );
    }
  });

  it('assigns distinct R2 keys when uploaded asset/preview filenames collide', async () => {
    const { env, r2 } = createTestEnv();
    const author = makeAuth('collision-author', 'collider');

    const preview = makePngFile('icon.png', 1);
    const assetA = makePngFile('icon.png', 2);
    const assetB = makePngFile('icon.png', 3);
    const assetC = makePngFile('../icon.png', 4); // sanitizes to icon.png too!

    const res = await publishPack(
      env,
      author,
      {
        type: 'cursor',
        name: 'Colliding Assets',
        description: 'Same basename across preview and assets',
        tags: ['collision'],
        config: {
          'cursor.image.default': '{asset:default}',
          'cursor.image.pointer': '{asset:pointer}',
          'cursor.image.wait': '{asset:wait}',
        },
      },
      { default: assetA, pointer: assetB, wait: assetC },
      preview,
    );
    assert.equal(res.status, 200);
    const { pack } = await res.json();

    const urls = [
      pack.previewUrl,
      pack.assets.default,
      pack.assets.pointer,
      pack.assets.wait,
    ];
    assert.equal(new Set(urls).size, 4, `expected 4 distinct URLs, got ${JSON.stringify(urls)}`);

    // Config placeholders resolve to their respective distinct asset URLs.
    assert.equal(pack.config['cursor.image.default'], pack.assets.default);
    assert.equal(pack.config['cursor.image.pointer'], pack.assets.pointer);
    assert.equal(pack.config['cursor.image.wait'], pack.assets.wait);

    // Every R2 object exists with its own unmodified trailing marker byte (no overwrites).
    const r2Keys = urls.map((u) => `bazaar/${pack.packId}/${u.split('/').pop()}`);
    assert.equal(new Set(r2Keys).size, 4);
    const markerBytes = r2Keys.map((key) => {
      const entry = r2.map.get(key);
      assert.ok(entry, `missing R2 object at ${key}`);
      return entry.bytes[entry.bytes.length - 1];
    });
    assert.deepEqual(markerBytes, [1, 2, 3, 4]);
  });

  it('prevents republishing a deleted game pack and preserves install count on republish', async () => {
    const { env } = createTestEnv();
    const author = makeAuth('game-author', 'gamedev');
    const player = makeAuth('player-1', 'player1');

    const makeCartridge = (name, version) => ({
      formatVersion: 1,
      meta: { name, description: 'A fun game', version, author: 'ignored' },
      code: 'function _init() {}',
      spritesheet: Array.from({ length: 128 }, () => '0'.repeat(128)).join('\n'),
    });

    const publishGame = async (cartridge, packId) => {
      const form = new FormData();
      form.set('cartridge', JSON.stringify(cartridge));
      form.set('preview', makePngFile('cartridge.json', 9)); // intentionally collides with cartridge.json
      if (packId) form.set('packId', packId);
      return handleBazaarPublishGame(
        new Request('http://localhost/api/bazaar/publish-game', { method: 'POST', body: form }),
        env,
        author,
      );
    };

    const firstRes = await publishGame(makeCartridge('Arcade v1', '1.0.0'));
    assert.equal(firstRes.status, 200);
    const first = await firstRes.json();
    // Preview did not clobber cartridge.json.
    assert.notEqual(first.pack.previewUrl, `/api/bazaar/assets/${first.pack.packId}/cartridge.json`);

    // Player installs once.
    const instRes = await handleBazaarInstall(
      new Request(`http://localhost/api/bazaar/install/${first.pack.packId}`, { method: 'POST' }),
      env,
      player,
      first.pack.packId,
    );
    assert.equal(instRes.status, 200);

    // Republish updates name and preserves authoritative install count = 1.
    const secondRes = await publishGame(makeCartridge('Arcade v2', '1.0.1'), first.pack.packId);
    assert.equal(secondRes.status, 200);
    const second = await secondRes.json();
    assert.equal(second.pack.name, 'Arcade v2');
    assert.equal(second.pack.installs, 1);

    // Delete game, then attempting to republish returns 404 and does not resurrect it.
    const delRes = await handleBazaarDelete(
      new Request(`http://localhost/api/bazaar/pack/${first.pack.packId}`, { method: 'DELETE' }),
      env,
      author,
      first.pack.packId,
    );
    assert.equal(delRes.status, 200);

    const republishDeleted = await publishGame(makeCartridge('Zombie Game', '2.0.0'), first.pack.packId);
    assert.equal(republishDeleted.status, 404);

    // Coordinator state confirms pack remains tombstoned.
    const stub = env.BAZAAR_COORDINATOR.get(env.BAZAAR_COORDINATOR.idFromName(BAZAAR_CATALOG_NAME));
    const stateRes = await stub.fetch(`https://bazaar-catalog/state?packId=${encodeURIComponent(first.pack.packId)}`);
    const state = await stateRes.json();
    assert.equal(state.deleted, true);
    assert.equal(state.listed, false);
  });
});
