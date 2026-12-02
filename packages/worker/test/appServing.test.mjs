// Unit 7: App serving, streaming body caps, and cron maintenance.
//
// - bundle.json is read from R2 only inside the LOADER.get callback (cold
//   isolate only), so warm asset requests never hit R2.
// - Request body size caps are enforced while streaming (`readLimitedText` /
//   `readLimitedBytes`), catching chunked bodies and spoofed Content-Length.
// - Cron trash cleanup checks `response.ok` before parsing JSON and batches
//   R2 deletes in chunks of <= 1000 keys.

import assert from 'node:assert/strict';
import { register } from 'node:module';
import { describe, it } from 'node:test';

register(new URL('./tsModuleHooks.mjs', import.meta.url));

const { readLimitedBytes, readLimitedText } = await import('../src/utils/limitedBody.ts');
const { handleServeApp, handleServeAppPreview } = await import('../src/routes/appServe.ts');
const { handleAppDevDeploy } = await import('../src/routes/apps.ts');
const { handleAppSkins } = await import('../src/routes/appSkins.ts');
const {
  deleteR2Keys,
  runScheduledMaintenance,
  R2_DELETE_BATCH_SIZE,
} = await import('../src/utils/scheduledMaintenance.ts');

function chunkedRequest(chunks, headers = {}) {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    pull(controller) {
      const next = chunks.shift();
      if (next === undefined) controller.close();
      else controller.enqueue(typeof next === 'string' ? encoder.encode(next) : next);
    },
  });
  return new Request('http://test/upload', { method: 'POST', body, headers, duplex: 'half' });
}

function infiniteChunkedRequest(chunkSize, headers = {}) {
  let pulls = 0;
  let cancelled = false;
  const body = new ReadableStream({
    pull(controller) {
      pulls += 1;
      controller.enqueue(new Uint8Array(chunkSize));
    },
    cancel() {
      cancelled = true;
    },
  });
  const request = new Request('http://test/upload', { method: 'POST', body, headers, duplex: 'half' });
  return {
    request,
    get pulls() {
      return pulls;
    },
    get cancelled() {
      return cancelled;
    },
  };
}

describe('limitedBody (streaming body caps)', () => {
  it('readLimitedText reads bodies under and at the exact limit, and empty bodies', async () => {
    assert.equal(await readLimitedText(new Request('http://t/', { method: 'POST', body: '{"a":1}' }), 100), '{"a":1}');
    assert.equal(await readLimitedText(new Request('http://t/', { method: 'POST', body: '12345' }), 5), '12345');
    assert.equal(await readLimitedText(new Request('http://t/', { method: 'POST', body: '123456' }), 5), null);
    assert.equal(await readLimitedText(new Request('http://t/'), 100), '');
  });

  it('readLimitedBytes reads raw bytes under/at limit and cancels when exceeded', async () => {
    const exact = await readLimitedBytes(chunkedRequest([new Uint8Array([1, 2]), new Uint8Array([3, 4, 5])]), 5);
    assert.deepEqual(exact, new Uint8Array([1, 2, 3, 4, 5]));

    const empty = await readLimitedBytes(new Request('http://t/'), 5);
    assert.deepEqual(empty, new Uint8Array(0));

    const stream = infiniteChunkedRequest(400);
    assert.equal(stream.request.headers.get('content-length'), null);
    assert.equal(await readLimitedBytes(stream.request, 1000), null);
    assert.ok(stream.pulls <= 4, `expected stream to stop early, got ${stream.pulls} pulls`);
    assert.equal(stream.cancelled, true);
  });

  it('readLimitedText stops reading and cancels a chunked stream with no Content-Length', async () => {
    const stream = infiniteChunkedRequest(400);
    assert.equal(stream.request.headers.get('content-length'), null);
    assert.equal(await readLimitedText(stream.request, 1000), null);
    assert.ok(stream.pulls <= 4, `expected stream to stop early, got ${stream.pulls} pulls`);
    assert.equal(stream.cancelled, true);
  });

  it('rejects a body whose spoofed Content-Length lies below the limit', async () => {
    const stream = infiniteChunkedRequest(400, { 'content-length': '10' });
    assert.equal(await readLimitedText(stream.request, 1000), null);
    assert.ok(stream.pulls <= 4, `expected stream to stop early, got ${stream.pulls} pulls`);
    assert.equal(stream.cancelled, true);
  });

  it('rejects a declared oversized Content-Length up front without reading chunks', async () => {
    const stream = infiniteChunkedRequest(400, { 'content-length': '5000' });
    assert.equal(await readLimitedText(stream.request, 1000), null);
    assert.equal(stream.pulls, 0);
    assert.equal(stream.cancelled, true);
  });

  it('counts UTF-8 bytes (not characters) and decodes multi-byte characters split across chunks', async () => {
    const euro = new TextEncoder().encode('€'); // 3 bytes
    assert.equal(await readLimitedText(chunkedRequest([euro.slice(0, 1), euro.slice(1), 'ok']), 5), '€ok');
    assert.equal(await readLimitedText(chunkedRequest(['€€']), 5), null);
  });
});

describe('route-level streaming 413 enforcement', () => {
  it('handleAppDevDeploy returns 413 on a chunked body exceeding 6MB without reading the full stream', async () => {
    // 1MB chunks -> 7th chunk crosses 6MB cap and cancels the stream
    const stream = infiniteChunkedRequest(1024 * 1024);
    assert.equal(stream.request.headers.get('content-length'), null);

    const res = await handleAppDevDeploy(stream.request, {}, { uid: 'u1', email: 'u1@test.local' });
    assert.equal(res.status, 413);
    assert.ok(stream.pulls <= 8, `expected early abort, pulled ${stream.pulls} chunks`);
    assert.equal(stream.cancelled, true);
  });

  it('handleAppSkins returns 413 on a chunked body exceeding 9MB without reading the full stream', async () => {
    // 2MB chunks -> 5th chunk (10MB) crosses 9MB cap and cancels the stream
    const stream = infiniteChunkedRequest(2 * 1024 * 1024);
    assert.equal(stream.request.headers.get('content-length'), null);

    const fakeEnv = {
      DESKTOP_KV: {
        async get(key) {
          if (key === 'app:app1') return { uid: 'u1', version: 1, r2Prefix: 'apps/u1/app1/v1' };
          return null;
        },
      },
      USER_DESKTOP: {
        idFromName: (uid) => uid,
        get: () => ({
          async fetch() {
            return Response.json({
              items: [{ id: 'item1', type: 'app', name: 'Demo', isTrashed: false, appManifest: { appId: 'app1' } }],
            });
          },
        }),
      },
    };

    const res = await handleAppSkins(stream.request, fakeEnv, { uid: 'u1', email: 'u1@test.local' }, 'app1', undefined);
    assert.equal(res.status, 413);
    assert.ok(stream.pulls <= 6, `expected early abort, pulled ${stream.pulls} chunks`);
    assert.equal(stream.cancelled, true);
  });
});

describe('appServe lazy bundle.json loading inside LOADER.get', () => {
  const BUNDLE = { mainModule: 'index.js', modules: { 'index.js': 'export default {}' } };

  function harness({ bundle = BUNDLE, loaderError = null } = {}) {
    const r2Gets = [];
    const isolates = new Map();
    const kv = {
      'app:app1': { uid: 'u1', version: 3, r2Prefix: 'apps/u1/app1/v3' },
      'app-preview:pre1': { uid: 'u1', version: 1, r2Prefix: 'previews/u1/pre1' },
    };
    const env = {
      ENVIRONMENT: 'development',
      DESKTOP_KV: { get: async (key) => kv[key] ?? null },
      ETERNALOS_FILES: {
        async get(key) {
          r2Gets.push(key);
          if (loaderError) throw loaderError;
          return bundle ? { json: async () => structuredClone(bundle) } : null;
        },
      },
      // Mirrors Cloudflare Worker Loader: callback executes only on cache miss.
      LOADER: {
        get(id, load) {
          if (!isolates.has(id)) isolates.set(id, load());
          const ready = isolates.get(id);
          return {
            getEntrypoint: () => ({
              async fetch(request) {
                const code = await ready;
                return new Response(`${code.mainModule}:${new URL(request.url).pathname}`, {
                  headers: { 'content-type': 'text/html' },
                });
              },
            }),
          };
        },
      },
    };
    const ctx = { exports: { EternalService: ({ props }) => ({ props }) } };
    const call = (handler, url, mount) => handler({
      request: new Request(`http://localhost${url}`),
      env,
      ctx,
      params: [url.slice(mount.length)],
      corsHeaders: {},
    });
    return { r2Gets, call };
  }

  it('reads bundle.json from R2 only on cold isolate and skips R2 on warm asset hits', async () => {
    const { r2Gets, call } = harness();

    const page = await call(handleServeApp, '/api/apps/app1/', '/api/apps/');
    assert.equal(page.status, 200);
    assert.equal(await page.text(), 'index.js:/api/apps/app1/');

    for (const asset of ['app.js', 'styles.css', 'icon.svg', 'app.js']) {
      const res = await call(handleServeApp, `/api/apps/app1/${asset}`, '/api/apps/');
      assert.equal(res.status, 200);
    }
    assert.deepEqual(r2Gets, ['apps/u1/app1/v3/bundle.json']);

    // eternal-runtime.js is served directly without touching R2.
    const runtime = await call(handleServeApp, '/api/apps/app1/eternal-runtime.js', '/api/apps/');
    assert.equal(runtime.status, 200);
    assert.match(runtime.headers.get('content-type') ?? '', /javascript/);
    assert.equal(r2Gets.length, 1);

    // Previews also read bundle.json only once per cold isolate.
    assert.equal((await call(handleServeAppPreview, '/api/app-previews/pre1/', '/api/app-previews/')).status, 200);
    assert.equal((await call(handleServeAppPreview, '/api/app-previews/pre1/a.js', '/api/app-previews/')).status, 200);
    assert.deepEqual(r2Gets, ['apps/u1/app1/v3/bundle.json', 'previews/u1/pre1/bundle.json']);
  });

  it('returns 404 when bundle.json is missing for app or preview', async () => {
    const { call } = harness({ bundle: null });

    const appRes = await call(handleServeApp, '/api/apps/app1/', '/api/apps/');
    assert.equal(appRes.status, 404);
    assert.equal(await appRes.text(), 'App bundle not found');

    const previewRes = await call(handleServeAppPreview, '/api/app-previews/pre1/', '/api/app-previews/');
    assert.equal(previewRes.status, 404);
    assert.equal(await previewRes.text(), 'App preview bundle not found');
  });

  it('propagates unexpected R2/loader errors instead of masking them as 404', async () => {
    const { call } = harness({ loaderError: new Error('R2 internal failure') });
    await assert.rejects(
      () => call(handleServeApp, '/api/apps/app1/', '/api/apps/'),
      /R2 internal failure/,
    );
  });
});

describe('scheduledMaintenance cron response.ok & batched R2 deletes', () => {
  it('deleteR2Keys chunks deletions to at most 1000 keys per call', async () => {
    assert.equal(R2_DELETE_BATCH_SIZE, 1000);
    const calls = [];
    const keys = Array.from({ length: 2500 }, (_, i) => `k${i}`);
    await deleteR2Keys({ delete: async (batch) => { calls.push(batch); } }, keys);
    assert.deepEqual(calls.map((batch) => batch.length), [1000, 1000, 500]);
    assert.deepEqual(calls.flat(), keys);

    calls.length = 0;
    await deleteR2Keys({ delete: async (batch) => { calls.push(batch); } }, []);
    assert.equal(calls.length, 0);
  });

  function createCronEnv(userResponses) {
    const store = new Map(
      Object.keys(userResponses).map((uid) => [`user_index:${uid}`, `${uid}@example.com`]),
    );
    const deleteCalls = [];
    const env = {
      AUTH_KV: {
        async get(key) {
          return store.get(key) ?? null;
        },
        async put(key, value) {
          store.set(key, String(value));
        },
        async delete(key) {
          store.delete(key);
        },
        async list({ prefix = '', cursor, limit = 1000 } = {}) {
          const all = [...store.keys()].filter((k) => k.startsWith(prefix)).sort();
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
      },
      USER_DESKTOP: {
        idFromName: (uid) => uid,
        get: (uid) => ({ fetch: async () => userResponses[uid]() }),
      },
      ETERNALOS_FILES: {
        async delete(keys) {
          deleteCalls.push(keys);
        },
      },
    };
    return { env, deleteCalls };
  }

  it('checks response.ok before JSON parsing and does not crash or delete on non-2xx', async () => {
    const loggedErrors = [];
    const origError = console.error;
    const origLog = console.log;
    console.error = (...args) => loggedErrors.push(args.join(' '));
    console.log = () => {};
    try {
      const { env, deleteCalls } = createCronEnv({
        u1: () => Response.json({ deleted: 2, r2Keys: ['u1/a', 'u1/b'] }),
        u2: () => new Response('DO overloaded (plain text, not JSON)', { status: 503 }),
        u3: () => Response.json({ deleted: 0, r2Keys: [] }),
      });

      const summary = await runScheduledMaintenance(env);
      assert.equal(summary.usersProcessed, 3);
      assert.equal(summary.trashDeleted, 2);
      assert.equal(summary.trashErrors, 1);
      assert.equal(summary.r2Deleted, 2);
      assert.deepEqual(deleteCalls, [['u1/a', 'u1/b']]);
      assert.equal(loggedErrors.length, 1);
      assert.match(loggedErrors[0], /cron\.trash_cleanup\.user_error/);
      assert.match(loggedErrors[0], /returned 503/);
    } finally {
      console.error = origError;
      console.log = origLog;
    }
  });

  it('batches R2 deletes across users in chunks of <= 1000', async () => {
    const origLog = console.log;
    console.log = () => {};
    try {
      const u1Keys = Array.from({ length: 700 }, (_, i) => `u1/k${i}`);
      const u2Keys = Array.from({ length: 550 }, (_, i) => `u2/k${i}`);
      const { env, deleteCalls } = createCronEnv({
        u1: () => Response.json({ deleted: 700, r2Keys: u1Keys }),
        u2: () => Response.json({ deleted: 550, r2Keys: u2Keys }),
      });

      const summary = await runScheduledMaintenance(env);
      assert.equal(summary.usersProcessed, 2);
      assert.equal(summary.trashDeleted, 1250);
      assert.equal(summary.trashErrors, 0);
      assert.equal(summary.r2Deleted, 1250);
      assert.deepEqual(deleteCalls.map((chunk) => chunk.length), [1000, 250]);
      assert.deepEqual(deleteCalls.flat(), [...u1Keys, ...u2Keys]);
    } finally {
      console.log = origLog;
    }
  });
});
