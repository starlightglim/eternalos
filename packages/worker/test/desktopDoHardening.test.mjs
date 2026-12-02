import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// Node's strip-only TS loader rejects TS parameter properties (`readonly status`
// in src/utils/httpError.ts). Register a tiny loader hook for this test process
// that transpiles httpError.ts via typescript before tsModuleHooks resolves it.
const tsUrl = import.meta.resolve('typescript');
const httpErrorHook = `
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from ${JSON.stringify(tsUrl)};
export async function load(url, context, nextLoad) {
  if (url.startsWith('file:') && url.endsWith('/src/utils/httpError.ts')) {
    const raw = readFileSync(fileURLToPath(url), 'utf8');
    const out = ts.transpileModule(raw, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: 'module', shortCircuit: true, source: out.outputText };
  }
  return nextLoad(url, context);
}
`;
register(`data:text/javascript;base64,${Buffer.from(httpErrorHook, 'utf8').toString('base64')}`);
register(new URL('./tsModuleHooks.mjs', import.meta.url));

const { UserDesktop, toVisitorProfile } = await import('../src/durable-objects/UserDesktop.ts');
const {
  handleUpdateDesktopItems,
  handleCreateDesktopItems,
  handleDeleteDesktopItem,
  handleEmptyTrash,
  handlePutWindows,
  handleVisitorWebSocket,
} = await import('../src/routes/desktop.ts');

function createMockKV(initial = {}) {
  const store = new Map(Object.entries(initial).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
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
  };
}

function createMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    async get(key) {
      return map.has(key) ? structuredClone(map.get(key)) : undefined;
    },
    async put(key, value) {
      map.set(key, structuredClone(value));
    },
    async delete(key) {
      return map.delete(key);
    },
    async deleteAll() {
      map.clear();
    },
  };
}

function createMockR2(initialObjects = {}) {
  const objects = new Map(Object.entries(initialObjects)); // key -> size (number)
  let listCalls = 0;
  const deleteCalls = [];
  return {
    objects,
    deleteCalls,
    get listCalls() {
      return listCalls;
    },
    resetListCalls() {
      listCalls = 0;
    },
    async list({ prefix = '' } = {}) {
      listCalls++;
      const matched = [];
      for (const [key, size] of objects.entries()) {
        if (key.startsWith(prefix)) {
          matched.push({ key, size });
        }
      }
      return { objects: matched, truncated: false };
    },
    async delete(keys) {
      deleteCalls.push(keys);
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) {
        objects.delete(k);
      }
    },
  };
}

function createMockDOEnv({ storage = createMockStorage(), r2 = createMockR2(), desktopKv = createMockKV(), sockets = [] } = {}) {
  const state = {
    storage,
    acceptWebSocket(ws) {
      sockets.push(ws);
    },
    getWebSockets() {
      return sockets;
    },
  };
  const env = {
    ETERNALOS_FILES: r2,
    DESKTOP_KV: desktopKv,
    AUTH_KV: createMockKV(),
  };
  const desktop = new UserDesktop(state, env);
  return { desktop, state, env, storage, r2, desktopKv, sockets };
}

function makeRouteContext({ request, env, auth = { uid: 'u1', username: 'alice' }, params = [] }) {
  return { request, env, ctx: {}, auth, params };
}

function makeProfile(overrides = {}) {
  return {
    uid: 'u1',
    username: 'alice',
    displayName: 'Alice',
    createdAt: 1700000000000,
    isNewUser: true,
    analyticsEnabled: true,
    accentColor: '#ff00aa',
    wallpaper: 'classic',
    bio: 'Hello world',
    hideWatermark: false,
    internalSecret: 'should-never-leak',
    ...overrides,
  };
}

describe('Unit 5: Desktop DO & routes hardening', () => {
  it('filters private fields from visitor WebSocket snapshots, public snapshots, and broadcastProfile', async () => {
    const sentMessages = [];
    const fakeSocket = {
      send(msg) {
        sentMessages.push(JSON.parse(msg));
      },
    };
    const { desktop, desktopKv, sockets } = createMockDOEnv();
    const profile = makeProfile();

    // Direct helper check
    const filtered = toVisitorProfile(profile);
    assert.equal(filtered.username, 'alice');
    assert.equal(filtered.displayName, 'Alice');
    assert.equal(filtered.accentColor, '#ff00aa');
    assert.equal(filtered.bio, 'Hello world');
    assert.equal('uid' in filtered, false);
    assert.equal('createdAt' in filtered, false);
    assert.equal('isNewUser' in filtered, false);
    assert.equal('analyticsEnabled' in filtered, false);
    assert.equal('internalSecret' in filtered, false);

    // Seed profile on the DO
    const setRes = await desktop.fetch(new Request('http://internal/profile', {
      method: 'POST',
      body: JSON.stringify(profile),
    }));
    assert.equal(setRes.status, 200);

    // Owner GET /profile still sees full profile
    const ownerProfile = await (await desktop.fetch(new Request('http://internal/profile'))).json();
    assert.equal(ownerProfile.profile.uid, 'u1');
    assert.equal(ownerProfile.profile.analyticsEnabled, true);
    assert.equal(ownerProfile.profile.isNewUser, true);

    // Public snapshot and KV public cache strip private fields
    const pubSnap = await (await desktop.fetch(new Request('http://internal/public-snapshot'))).json();
    assert.equal(pubSnap.profile.username, 'alice');
    assert.equal('uid' in pubSnap.profile, false);
    assert.equal('createdAt' in pubSnap.profile, false);
    assert.equal('isNewUser' in pubSnap.profile, false);
    assert.equal('analyticsEnabled' in pubSnap.profile, false);
    assert.equal('internalSecret' in pubSnap.profile, false);

    const cachedPub = await desktopKv.get('public:u1', 'json');
    assert.equal('analyticsEnabled' in cachedPub.profile, false);
    assert.equal('uid' in cachedPub.profile, false);

    // Visitor WebSocket initial snapshot (stub WebSocketPair for Node runtime)
    const wsSent = [];
    const origWebSocketPair = globalThis.WebSocketPair;
    globalThis.WebSocketPair = class {
      constructor() {
        this[0] = { role: 'client' };
        this[1] = {
          role: 'server',
          send(msg) {
            wsSent.push(JSON.parse(msg));
          },
        };
      }
    };
    try {
      // Node's Response rejects status 101 after server.send has already run;
      // either way the initial snapshot is sent synchronously before return.
      await desktop.fetch(new Request('http://internal/ws', {
        headers: { Upgrade: 'websocket' },
      }));
    } catch {
      // ignore Node's status 101 RangeError if thrown outside fetch catch
    } finally {
      globalThis.WebSocketPair = origWebSocketPair;
    }

    assert.equal(wsSent.length, 1);
    assert.equal(wsSent[0].type, 'snapshot');
    assert.equal(wsSent[0].profile.username, 'alice');
    assert.equal('uid' in wsSent[0].profile, false);
    assert.equal('isNewUser' in wsSent[0].profile, false);
    assert.equal('analyticsEnabled' in wsSent[0].profile, false);
    assert.equal('createdAt' in wsSent[0].profile, false);

    // broadcastProfile on PATCH /profile also strips private fields
    sockets.length = 0;
    sockets.push(fakeSocket);
    const patchRes = await desktop.fetch(new Request('http://internal/profile', {
      method: 'PATCH',
      body: JSON.stringify({ displayName: 'Alice Updated', analyticsEnabled: false, isNewUser: false }),
    }));
    assert.equal(patchRes.status, 200);

    const profileBroadcast = sentMessages.find((m) => m.type === 'profile');
    assert.ok(profileBroadcast, 'expected profile broadcast to visitor socket');
    assert.equal(profileBroadcast.profile.displayName, 'Alice Updated');
    assert.equal('uid' in profileBroadcast.profile, false);
    assert.equal('isNewUser' in profileBroadcast.profile, false);
    assert.equal('analyticsEnabled' in profileBroadcast.profile, false);
    assert.equal('createdAt' in profileBroadcast.profile, false);
  });

  it('validates PUT /api/desktop/windows and returns 400 on malformed JSON, non-arrays, or bad entries', async () => {
    const { desktop } = createMockDOEnv();
    const env = {
      USER_DESKTOP: {
        idFromName: () => 'u1',
        get: () => desktop,
      },
    };

    const putViaRoute = (body) =>
      handlePutWindows(makeRouteContext({
        request: new Request('http://localhost/api/desktop/windows', { method: 'PUT', body }),
        env,
      }));

    // Invalid JSON -> 400
    assert.equal((await putViaRoute('{not-json')).status, 400);

    // Non-array JSON -> 400
    assert.equal((await putViaRoute(JSON.stringify({ windows: [] }))).status, 400);
    assert.equal((await putViaRoute(JSON.stringify('oops'))).status, 400);
    assert.equal((await putViaRoute(JSON.stringify(null))).status, 400);

    // Non-object entry -> 400
    assert.equal((await putViaRoute(JSON.stringify([null]))).status, 400);

    // Missing / invalid fields or non-finite numbers -> 400
    const baseWindow = {
      id: 'w1',
      title: 'Readme.txt',
      position: { x: 100, y: 120 },
      size: { width: 400, height: 300 },
      zIndex: 5,
      minimized: false,
      maximized: false,
      contentType: 'text',
      contentId: 'item-1',
    };

    const invalidCases = [
      { ...baseWindow, id: '' },
      { ...baseWindow, title: 123 },
      { ...baseWindow, position: { x: null, y: 10 } },
      { ...baseWindow, position: { x: '10', y: 10 } },
      { ...baseWindow, size: { width: 0, height: 200 } },
      { ...baseWindow, size: { width: -50, height: 200 } },
      { ...baseWindow, zIndex: null },
      { ...baseWindow, minimized: 'no' },
      { ...baseWindow, maximized: 1 },
      { ...baseWindow, collapsed: 'yes' },
      { ...baseWindow, contentType: '' },
      { ...baseWindow, contentId: 42 },
    ];
    for (const bad of invalidCases) {
      const res = await putViaRoute(JSON.stringify([bad]));
      assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(bad)}`);
    }

    // Valid payload -> 200 and persisted
    const okRes = await putViaRoute(JSON.stringify([baseWindow]));
    assert.equal(okRes.status, 200);
    const itemsResp = await (await desktop.fetch(new Request('http://internal/items'))).json();
    assert.equal(itemsResp.windows.length, 1);
    assert.equal(itemsResp.windows[0].id, 'w1');

    // Invalid batch afterwards must be atomic (does not clobber saved windows)
    const badAfter = await putViaRoute(JSON.stringify([baseWindow, { ...baseWindow, id: 'w2', zIndex: 'bad' }]));
    assert.equal(badAfter.status, 400);
    const afterResp = await (await desktop.fetch(new Request('http://internal/items'))).json();
    assert.equal(afterResp.windows.length, 1);
  });

  it('maintains a running quota byte counter without listing R2 on every check', async () => {
    const r2 = createMockR2({ 'u1/existing/seed.bin': 1000 });
    const storage = createMockStorage();
    const { desktop, env, state } = createMockDOEnv({ storage, r2 });

    await desktop.fetch(new Request('http://internal/profile', {
      method: 'POST',
      body: JSON.stringify(makeProfile({ uid: 'u1', wallpaper: 'classic' })),
    }));

    // 1. First quota check initializes from R2 once
    const q1 = await (await desktop.fetch(new Request('http://internal/quota'))).json();
    assert.equal(q1.used, 1000);
    assert.equal(q1.itemCount, 1);
    assert.equal(r2.listCalls, 1);

    // 2. Subsequent quota checks & reservations do NOT list R2 again
    const q2 = await (await desktop.fetch(new Request('http://internal/quota'))).json();
    assert.equal(q2.used, 1000);
    assert.equal(r2.listCalls, 1);

    const reserveRes = await (await desktop.fetch(new Request('http://internal/quota/reserve', {
      method: 'POST',
      body: JSON.stringify({ fileSize: 500 }),
    }))).json();
    assert.equal(reserveRes.reserved, true);
    assert.equal(r2.listCalls, 1);

    // 3. Committed upload via /items-internal updates counter without listing R2
    r2.objects.set('u1/item-1/doc.txt', 500);
    await desktop.fetch(new Request('http://internal/items-internal', {
      method: 'POST',
      body: JSON.stringify({
        id: 'item-1',
        type: 'text',
        name: 'doc.txt',
        r2Key: 'u1/item-1/doc.txt',
        fileSize: 500,
      }),
    }));
    await desktop.fetch(new Request('http://internal/quota/release', {
      method: 'POST',
      body: JSON.stringify({ fileSize: 500 }),
    }));

    const q3 = await (await desktop.fetch(new Request('http://internal/quota'))).json();
    assert.equal(q3.used, 1500);
    assert.equal(q3.itemCount, 2);
    assert.equal(r2.listCalls, 1);

    // 4. CSS/sound/cursor asset add & remove update counter in place without listing R2
    r2.objects.set('u1/css-assets/a1/bg.png', 250);
    await desktop.fetch(new Request('http://internal/css-assets', {
      method: 'POST',
      body: JSON.stringify({ assetId: 'a1', filename: 'bg.png', mimeType: 'image/png', size: 250, uploadedAt: Date.now() }),
    }));
    let qAsset = await (await desktop.fetch(new Request('http://internal/quota'))).json();
    assert.equal(qAsset.used, 1750);
    assert.equal(qAsset.itemCount, 3);
    assert.equal(r2.listCalls, 1);

    r2.objects.delete('u1/css-assets/a1/bg.png');
    await desktop.fetch(new Request('http://internal/css-assets/a1', { method: 'DELETE' }));
    qAsset = await (await desktop.fetch(new Request('http://internal/quota'))).json();
    assert.equal(qAsset.used, 1500);
    assert.equal(qAsset.itemCount, 2);
    assert.equal(r2.listCalls, 1);

    // 5. Delete item & empty trash decrement counter without listing R2
    r2.objects.set('u1/item-2/trash.txt', 300);
    await desktop.fetch(new Request('http://internal/items-internal', {
      method: 'POST',
      body: JSON.stringify({
        id: 'item-2',
        type: 'text',
        name: 'trash.txt',
        r2Key: 'u1/item-2/trash.txt',
        fileSize: 300,
      }),
    }));
    await desktop.fetch(new Request('http://internal/items', {
      method: 'PATCH',
      body: JSON.stringify([{ id: 'item-2', updates: { isTrashed: true, trashedAt: Date.now() } }]),
    }));
    r2.objects.delete('u1/item-2/trash.txt');
    await desktop.fetch(new Request('http://internal/trash', { method: 'DELETE' }));

    r2.objects.delete('u1/item-1/doc.txt');
    await desktop.fetch(new Request('http://internal/items/item-1', { method: 'DELETE' }));

    const q4 = await (await desktop.fetch(new Request('http://internal/quota'))).json();
    assert.equal(q4.used, 1000);
    assert.equal(q4.itemCount, 1);
    assert.equal(r2.listCalls, 1);

    // 6. Persisted counter survives DO restart (cold reload) without listing R2
    const restarted = new UserDesktop(state, env);
    const qRestart = await (await restarted.fetch(new Request('http://internal/quota'))).json();
    assert.equal(qRestart.used, 1000);
    assert.equal(qRestart.itemCount, 1);
    assert.equal(r2.listCalls, 1);

    // 7. Wallpaper change invalidates counter -> next read recomputes from R2 once
    r2.objects.set('u1/wallpaper/w1/wallpaper.png', 700);
    await restarted.fetch(new Request('http://internal/profile', {
      method: 'PATCH',
      body: JSON.stringify({ wallpaper: 'custom:u1/w1/wallpaper.png' }),
    }));
    const qWallpaper = await (await restarted.fetch(new Request('http://internal/quota'))).json();
    assert.equal(qWallpaper.used, 1700);
    assert.equal(qWallpaper.itemCount, 2);
    assert.equal(r2.listCalls, 2);

    // 8. Explicit recompute (?recompute=1) forces R2 recount
    r2.objects.set('u1/external/orphan.bin', 111);
    const qRecompute = await (await restarted.fetch(new Request('http://internal/quota?recompute=1'))).json();
    assert.equal(qRecompute.used, 1811);
    assert.equal(qRecompute.itemCount, 3);
    assert.equal(r2.listCalls, 3);
  });

  it('rejects cyclic folder moves, invalid/trashed/non-folder parentId, and client imageAnalysis writes', async () => {
    const { desktop } = createMockDOEnv();
    const env = {
      USER_DESKTOP: {
        idFromName: () => 'u1',
        get: () => desktop,
      },
    };

    const createViaRoute = (payload) =>
      handleCreateDesktopItems(makeRouteContext({
        request: new Request('http://localhost/api/desktop/items', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
        env,
      }));

    const patchViaRoute = (patches) =>
      handleUpdateDesktopItems(makeRouteContext({
        request: new Request('http://localhost/api/desktop/items', {
          method: 'PATCH',
          body: JSON.stringify(patches),
        }),
        env,
      }));

    const folderA = await (await createViaRoute({ type: 'folder', name: 'A' })).json();
    const folderB = await (await createViaRoute({ type: 'folder', name: 'B', parentId: folderA.id })).json();
    const folderC = await (await createViaRoute({ type: 'folder', name: 'C', parentId: folderB.id })).json();
    const note = await (await createViaRoute({ type: 'text', name: 'note.txt' })).json();
    const trashedFolder = await (await createViaRoute({ type: 'folder', name: 'Old' })).json();

    assert.equal((await patchViaRoute([{ id: trashedFolder.id, updates: { isTrashed: true, trashedAt: Date.now() } }])).status, 200);

    // Cyclic move: self-parent -> 400
    assert.equal((await patchViaRoute([{ id: folderA.id, updates: { parentId: folderA.id } }])).status, 400);

    // Cyclic move: ancestor into descendant -> 400
    assert.equal((await patchViaRoute([{ id: folderA.id, updates: { parentId: folderC.id } }])).status, 400);

    // Cyclic move: mutual swap in one batch -> 400 and atomic
    const swapRes = await patchViaRoute([
      { id: folderA.id, updates: { parentId: folderB.id } },
      { id: folderB.id, updates: { parentId: folderA.id } },
    ]);
    assert.equal(swapRes.status, 400);

    // Missing parentId -> 400
    assert.equal((await patchViaRoute([{ id: note.id, updates: { parentId: 'does-not-exist' } }])).status, 400);

    // Non-folder parentId -> 400
    assert.equal((await patchViaRoute([{ id: folderC.id, updates: { parentId: note.id } }])).status, 400);

    // Trashed folder parentId -> 400 (on both PATCH and POST)
    assert.equal((await patchViaRoute([{ id: note.id, updates: { parentId: trashedFolder.id } }])).status, 400);
    assert.equal((await createViaRoute({ type: 'text', name: 'in-trash.txt', parentId: trashedFolder.id })).status, 400);

    // Restoring trashedFolder and moving note into it in the same batch succeeds
    assert.equal((await patchViaRoute([
      { id: trashedFolder.id, updates: { isTrashed: false } },
      { id: note.id, updates: { parentId: trashedFolder.id } },
    ])).status, 200);

    // Client-facing PATCH /api/desktop/items and POST /api/desktop/items reject imageAnalysis with 400
    const forgedPatch = await patchViaRoute([
      { id: note.id, updates: { imageAnalysis: { status: 'complete', caption: 'forged' } } },
    ]);
    assert.equal(forgedPatch.status, 400);
    const forgedBody = await forgedPatch.json();
    assert.match(forgedBody.error, /imageAnalysis/);

    const forgedCreate = await createViaRoute({
      type: 'image',
      name: 'fake.png',
      imageAnalysis: { status: 'complete', caption: 'forged' },
    });
    assert.equal(forgedCreate.status, 400);

    // Direct DO PATCH with X-Client-Request: 1 also rejects imageAnalysis (defense in depth)
    const directClientRes = await desktop.fetch(new Request('http://internal/items', {
      method: 'PATCH',
      headers: { 'X-Client-Request': '1' },
      body: JSON.stringify([{ id: note.id, updates: { imageAnalysis: { status: 'complete' } } }]),
    }));
    assert.equal(directClientRes.status, 400);

    // Internal DO PATCH (/items-internal and trusted /items without X-Client-Request) still works for async AI enrichment
    const internalRes = await desktop.fetch(new Request('http://internal/items-internal', {
      method: 'PATCH',
      body: JSON.stringify([{ id: note.id, updates: { imageAnalysis: { status: 'complete', caption: 'real AI caption' } } }]),
    }));
    assert.equal(internalRes.status, 200);
    const [enriched] = await internalRes.json();
    assert.equal(enriched.imageAnalysis.caption, 'real AI caption');
  });

  it('batches R2 deletes in chunks of <=1000 and skips R2 deletion when DO returns non-OK', async () => {
    const r2 = createMockR2();
    const keys = Array.from({ length: 2250 }, (_, i) => `u1/item-${i}/file.bin`);

    // 1. DO returns 500 on item delete -> R2 delete must NOT be called and 500 is forwarded
    const failingEnv = {
      ETERNALOS_FILES: r2,
      USER_DESKTOP: {
        idFromName: () => 'u1',
        get: () => ({
          async fetch() {
            return Response.json({ error: 'DO failure' }, { status: 500 });
          },
        }),
      },
    };
    const failedDel = await handleDeleteDesktopItem(makeRouteContext({
      request: new Request('http://localhost/api/desktop/items/item-1', { method: 'DELETE' }),
      env: failingEnv,
      params: ['item-1'],
    }));
    assert.equal(failedDel.status, 500);
    assert.equal(r2.deleteCalls.length, 0);

    const failedEmpty = await handleEmptyTrash(makeRouteContext({
      request: new Request('http://localhost/api/trash', { method: 'DELETE' }),
      env: failingEnv,
    }));
    assert.equal(failedEmpty.status, 500);
    assert.equal(r2.deleteCalls.length, 0);

    // 2. DO returns 200 with 2,250 keys -> batched into [1000, 1000, 250]
    const okDeleteEnv = {
      ETERNALOS_FILES: r2,
      USER_DESKTOP: {
        idFromName: () => 'u1',
        get: () => ({
          async fetch(req) {
            const path = new URL(req.url).pathname;
            if (path === '/trash') {
              return Response.json({ deleted: keys.length, r2Keys: keys });
            }
            return Response.json({ deleted: true, r2Keys: keys });
          },
        }),
      },
    };

    const okDel = await handleDeleteDesktopItem(makeRouteContext({
      request: new Request('http://localhost/api/desktop/items/folder-1', { method: 'DELETE' }),
      env: okDeleteEnv,
      params: ['folder-1'],
    }));
    assert.equal(okDel.status, 200);
    assert.deepEqual(r2.deleteCalls.map((c) => c.length), [1000, 1000, 250]);

    r2.deleteCalls.length = 0;
    const okEmpty = await handleEmptyTrash(makeRouteContext({
      request: new Request('http://localhost/api/trash', { method: 'DELETE' }),
      env: okDeleteEnv,
    }));
    assert.equal(okEmpty.status, 200);
    assert.deepEqual(r2.deleteCalls.map((c) => c.length), [1000, 1000, 250]);
  });

  it('refuses visitor WebSocket connections with 404 for soft-deleted or missing user accounts', async () => {
    let doFetched = false;
    const authKv = createMockKV({
      'username:alice': { uid: 'u-alice' },
      'uid:u-alice': { email: 'alice@example.com' },
      'user:alice@example.com': { uid: 'u-alice', email: 'alice@example.com', username: 'alice', deletedAt: Date.now() },
      'username:ghost': { uid: 'u-ghost' },
      'uid:u-ghost': { email: 'ghost@example.com' },
      'username:orphan': { uid: 'u-orphan' },
      'username:active': { uid: 'u-active' },
      'uid:u-active': { email: 'active@example.com' },
      'user:active@example.com': { uid: 'u-active', email: 'active@example.com', username: 'active' },
    });

    const env = {
      AUTH_KV: authKv,
      RATE_LIMITER: {
        idFromName: (key) => key,
        get: () => ({
          async fetch() {
            return Response.json({ allowed: true, remaining: 99, resetAt: Date.now() + 60_000 });
          },
        }),
      },
      USER_DESKTOP: {
        idFromName: (uid) => uid,
        get: () => ({
          async fetch() {
            doFetched = true;
            return new Response('upgraded', { status: 200 });
          },
        }),
      },
    };

    const wsRequest = (username) =>
      new Request(`http://localhost/api/ws/${username}`, {
        headers: { Upgrade: 'websocket', 'CF-Connecting-IP': '203.0.113.10' },
      });

    // Soft-deleted account -> 404 without hitting DO
    const deletedRes = await handleVisitorWebSocket(makeRouteContext({
      request: wsRequest('alice'),
      env,
      auth: null,
      params: ['alice'],
    }));
    assert.equal(deletedRes.status, 404);
    assert.equal(doFetched, false);

    // Missing user:{email} record -> 404 without hitting DO
    const ghostRes = await handleVisitorWebSocket(makeRouteContext({
      request: wsRequest('ghost'),
      env,
      auth: null,
      params: ['ghost'],
    }));
    assert.equal(ghostRes.status, 404);
    assert.equal(doFetched, false);

    // Missing uid:{uid} index -> 404 without hitting DO
    const orphanRes = await handleVisitorWebSocket(makeRouteContext({
      request: wsRequest('orphan'),
      env,
      auth: null,
      params: ['orphan'],
    }));
    assert.equal(orphanRes.status, 404);
    assert.equal(doFetched, false);

    // Active account -> forwards to DO
    const activeRes = await handleVisitorWebSocket(makeRouteContext({
      request: wsRequest('active'),
      env,
      auth: null,
      params: ['active'],
    }));
    assert.equal(activeRes.status, 200);
    assert.equal(doFetched, true);
  });

  it('preserves HttpError(400) validation on invalid designTokens', async () => {
    const { desktop } = createMockDOEnv();
    await desktop.fetch(new Request('http://internal/profile', {
      method: 'POST',
      body: JSON.stringify(makeProfile()),
    }));

    const badTokens = [
      { designTokens: 'not-an-object' },
      { designTokens: { 'bad key!': '#fff' } },
      { designTokens: { 'menuBar.background': 'red; } body { display: none' } },
      { designTokens: { 'cursor.image.default': 'https://evil.example/api/cursors/x.png|0|0' } },
    ];
    for (const payload of badTokens) {
      const res = await desktop.fetch(new Request('http://internal/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }));
      assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(payload)}`);
    }
  });
});
