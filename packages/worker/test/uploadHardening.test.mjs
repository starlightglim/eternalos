import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./tsModuleHooks.mjs', import.meta.url));

const {
  parseByteRange,
  resolveUploadMimeType,
  handleUpload,
  handleServeFile,
  handleIconUpload,
  handleServeIcon,
} = await import('../src/routes/upload.ts');
const { handleServeSound } = await import('../src/routes/sounds.ts');
const { pngDataUrl } = await import('./pngFixture.mjs');

function pngBytes(rgba = [200, 40, 40, 255]) {
  const url = pngDataUrl(2, 2, rgba);
  const base64 = url.slice('data:image/png;base64,'.length);
  return Buffer.from(base64, 'base64');
}

function createMockKV(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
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

function createMockR2() {
  const store = new Map();
  const calls = { head: [], get: [], put: [], delete: [] };

  function makeBody(bytes) {
    return new ReadableStream({
      start(controller) {
        if (bytes.byteLength > 0) controller.enqueue(bytes);
        controller.close();
      },
    });
  }

  return {
    store,
    calls,
    seed(key, content, contentType = 'application/octet-stream', etag = `"etag-${key}"`) {
      const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : new Uint8Array(content);
      store.set(key, { bytes, httpMetadata: { contentType }, httpEtag: etag, customMetadata: {} });
    },
    async put(key, value, opts = {}) {
      calls.put.push({ key, opts });
      const bytes = value instanceof ArrayBuffer
        ? new Uint8Array(value.slice(0))
        : value instanceof Uint8Array
          ? new Uint8Array(value)
          : new TextEncoder().encode(String(value));
      store.set(key, {
        bytes,
        httpMetadata: opts.httpMetadata ?? {},
        customMetadata: opts.customMetadata ?? {},
        httpEtag: `"etag-${key}-${bytes.byteLength}"`,
      });
    },
    async head(key) {
      calls.head.push(key);
      const entry = store.get(key);
      if (!entry) return null;
      return {
        key,
        size: entry.bytes.byteLength,
        httpMetadata: entry.httpMetadata,
        httpEtag: entry.httpEtag,
      };
    },
    async get(key, opts) {
      calls.get.push({ key, opts });
      const entry = store.get(key);
      if (!entry) return null;
      let slice = entry.bytes;
      if (opts?.range) {
        const { offset = 0, length } = opts.range;
        slice = entry.bytes.subarray(offset, length !== undefined ? offset + length : undefined);
      }
      return {
        key,
        size: entry.bytes.byteLength,
        httpMetadata: entry.httpMetadata,
        httpEtag: entry.httpEtag,
        body: makeBody(slice),
        async arrayBuffer() {
          return slice.slice().buffer;
        },
      };
    },
    async delete(key) {
      calls.delete.push(key);
      store.delete(key);
    },
  };
}

function createMockDesktopDO({ items = [], quotaReserved = true } = {}) {
  const itemList = [...items];
  const calls = [];
  const patches = [];
  const created = [];

  const stub = {
    async fetch(request) {
      const url = new URL(request.url);
      calls.push({ method: request.method, pathname: url.pathname });

      if (url.pathname === '/items' && request.method === 'GET') {
        return Response.json({ items: itemList });
      }
      if (url.pathname === '/items-internal' && request.method === 'POST') {
        const body = await request.json();
        created.push(body);
        itemList.push(body);
        return Response.json(body);
      }
      if (url.pathname === '/items' && request.method === 'PATCH') {
        const body = await request.json();
        patches.push(body);
        const updated = [];
        for (const patch of body) {
          const idx = itemList.findIndex((item) => item.id === patch.id);
          if (idx >= 0) {
            itemList[idx] = { ...itemList[idx], ...patch.updates };
            updated.push(itemList[idx]);
          }
        }
        return Response.json(updated);
      }
      if (url.pathname === '/quota/reserve' && request.method === 'POST') {
        return Response.json({
          reserved: quotaReserved,
          quota: { used: 0, limit: 100 * 1024 * 1024, remaining: 100 * 1024 * 1024 },
        });
      }
      if (url.pathname === '/quota/release' && request.method === 'POST') {
        return Response.json({ ok: true });
      }
      return new Response('Not found', { status: 404 });
    },
  };

  return {
    items: itemList,
    calls,
    patches,
    created,
    namespace: {
      idFromName(name) {
        return name;
      },
      get() {
        return stub;
      },
    },
  };
}

function createMockRateLimiter({ allow = true, fail = false } = {}) {
  const acquirePayloads = [];
  const stub = {
    async fetch(url, init) {
      const parsed = new URL(typeof url === 'string' ? url : url.url);
      if (parsed.pathname === '/ai/acquire') {
        const payload = JSON.parse(init.body);
        acquirePayloads.push(payload);
        if (fail) {
          return new Response('Guard error', { status: 500 });
        }
        if (allow) {
          return Response.json({
            allowed: true,
            remainingRequests: 10,
            remainingTokens: 1_000_000,
            resetAt: Date.now() + 3600_000,
          });
        }
        return Response.json({
          allowed: false,
          reason: 'budget',
          resetAt: Date.now() + 3600_000,
          retryAfterSeconds: 3600,
        });
      }
      return new Response('Not found', { status: 404 });
    },
  };

  return {
    acquirePayloads,
    namespace: {
      idFromName(name) {
        return name;
      },
      get() {
        return stub;
      },
    },
  };
}

function activeUserKV(uid, email = 'owner@example.com', extra = {}) {
  return createMockKV({
    [`uid:${uid}`]: JSON.stringify({ email }),
    [`user:${email}`]: JSON.stringify({ uid, email, username: 'owner', createdAt: 1, ...extra }),
  });
}

describe('parseByteRange', () => {
  it('parses valid bounded, open-ended, clamped, and suffix ranges', () => {
    assert.deepEqual(parseByteRange('bytes=0-4', 10), { kind: 'partial', start: 0, end: 4 });
    assert.deepEqual(parseByteRange('bytes=5-', 10), { kind: 'partial', start: 5, end: 9 });
    assert.deepEqual(parseByteRange('bytes=3-999', 10), { kind: 'partial', start: 3, end: 9 });
    assert.deepEqual(parseByteRange('bytes=-4', 10), { kind: 'partial', start: 6, end: 9 });
    assert.deepEqual(parseByteRange('bytes=-50', 10), { kind: 'partial', start: 0, end: 9 });
  });

  it('rejects reversed, negative, out-of-bounds, and empty-file ranges as unsatisfiable', () => {
    assert.deepEqual(parseByteRange('bytes=8-3', 10), { kind: 'unsatisfiable' });
    assert.deepEqual(parseByteRange('bytes=-5-10', 10), { kind: 'unsatisfiable' });
    assert.deepEqual(parseByteRange('bytes=2--1', 10), { kind: 'unsatisfiable' });
    assert.deepEqual(parseByteRange('bytes=10-12', 10), { kind: 'unsatisfiable' });
    assert.deepEqual(parseByteRange('bytes=10-', 10), { kind: 'unsatisfiable' });
    assert.deepEqual(parseByteRange('bytes=0-0', 0), { kind: 'unsatisfiable' });
    assert.deepEqual(parseByteRange('bytes=0-', 0), { kind: 'unsatisfiable' });
    assert.deepEqual(parseByteRange('bytes=-5', 0), { kind: 'unsatisfiable' });
    assert.deepEqual(parseByteRange('bytes=-0', 10), { kind: 'unsatisfiable' });
  });

  it('falls back to full response for missing, multi-range, or unrecognized headers', () => {
    assert.deepEqual(parseByteRange(null, 10), { kind: 'full' });
    assert.deepEqual(parseByteRange('items=0-5', 10), { kind: 'full' });
    assert.deepEqual(parseByteRange('bytes=0-1, 3-4', 10), { kind: 'full' });
    assert.deepEqual(parseByteRange('bytes=-', 10), { kind: 'full' });
  });
});

describe('handleServeFile hardening', () => {
  it('performs a single DO lookup for non-owner requests and returns 404 when item is missing without falling back to filename-built r2Key', async () => {
    const uid = 'uid-owner';
    const r2 = createMockR2();
    // Plant an orphan R2 object at the URL-constructed key to prove it is NEVER served
    r2.seed(`${uid}/missing-item/secret.txt`, 'orphan-secret', 'text/plain');
    r2.seed(`${uid}/pub-item/hello.txt`, 'hello world', 'text/plain');

    const desktop = createMockDesktopDO({
      items: [
        {
          id: 'pub-item',
          type: 'text',
          name: 'hello.txt',
          isPublic: true,
          isTrashed: false,
          r2Key: `${uid}/pub-item/hello.txt`,
        },
        {
          id: 'no-key-item',
          type: 'folder',
          name: 'folder',
          isPublic: true,
          isTrashed: false,
        },
      ],
    });

    const env = {
      AUTH_KV: activeUserKV(uid),
      USER_DESKTOP: desktop.namespace,
      ETERNALOS_FILES: r2,
    };

    // 1. Public item: exactly 1 DO lookup
    const okRes = await handleServeFile(
      new Request(`http://localhost/api/files/${uid}/pub-item/hello.txt`),
      env,
      uid,
      'pub-item',
      'hello.txt',
      null,
    );
    assert.equal(okRes.status, 200);
    assert.equal(await okRes.text(), 'hello world');
    assert.equal(desktop.calls.length, 1, 'non-owner serve must perform only one DO lookup');
    assert.equal(okRes.headers.get('vary'), 'Authorization');
    assert.equal(okRes.headers.get('cache-control'), 'private, no-store');
    assert.equal(okRes.headers.get('x-content-type-options'), 'nosniff');
    assert.match(okRes.headers.get('content-disposition') || '', /^attachment;/i);

    // 2. Missing item: must return 404 and NEVER touch R2 with filename-built key
    const r2GetsBefore = r2.calls.get.length;
    const missingRes = await handleServeFile(
      new Request(`http://localhost/api/files/${uid}/missing-item/secret.txt`),
      env,
      uid,
      'missing-item',
      'secret.txt',
      null,
    );
    assert.equal(missingRes.status, 404);
    assert.equal(r2.calls.get.length, r2GetsBefore, 'missing item must not read R2');

    // 3. Item without stored r2Key: must return 404
    r2.seed(`${uid}/no-key-item/secret.txt`, 'should-not-leak', 'text/plain');
    const noKeyRes = await handleServeFile(
      new Request(`http://localhost/api/files/${uid}/no-key-item/secret.txt`),
      env,
      uid,
      'no-key-item',
      'secret.txt',
      { uid, username: 'owner' },
    );
    assert.equal(noKeyRes.status, 404);
    assert.equal(r2.calls.get.length, r2GetsBefore, 'item without stored r2Key must not fall back to URL key');
  });

  it('returns 404 for public files (and file tokens) belonging to soft-deleted accounts', async () => {
    const uid = 'uid-deleted';
    const r2 = createMockR2();
    r2.seed(`${uid}/pub-item/note.txt`, 'public note', 'text/plain');
    const desktop = createMockDesktopDO({
      items: [
        {
          id: 'pub-item',
          type: 'text',
          name: 'note.txt',
          isPublic: true,
          isTrashed: false,
          r2Key: `${uid}/pub-item/note.txt`,
        },
      ],
    });
    const env = {
      AUTH_KV: activeUserKV(uid, 'deleted@example.com', { deletedAt: Date.now() - 1000 }),
      USER_DESKTOP: desktop.namespace,
      ETERNALOS_FILES: r2,
    };

    const visitorRes = await handleServeFile(
      new Request(`http://localhost/api/files/${uid}/pub-item/note.txt`),
      env,
      uid,
      'pub-item',
      'note.txt',
      null,
    );
    assert.equal(visitorRes.status, 404);
    assert.equal(desktop.calls.length, 0, 'soft-deleted account should bail before DO lookup');
    assert.equal(r2.calls.get.length, 0);

    // Even an unexpired ?ft= file token for the soft-deleted owner gets 404
    const ftRes = await handleServeFile(
      new Request(`http://localhost/api/files/${uid}/pub-item/note.txt`),
      env,
      uid,
      'pub-item',
      'note.txt',
      { uid, username: '', kind: 'file', fileScope: 'pub-item' },
    );
    assert.equal(ftRes.status, 404);
  });

  it('enforces fileScope and returns 416 on invalid ranges while keeping security headers on 206', async () => {
    const uid = 'uid-range';
    const r2 = createMockR2();
    r2.seed(`${uid}/item-a/a.txt`, '0123456789', 'text/plain');
    r2.seed(`${uid}/item-b/b.txt`, 'private-b', 'text/plain');
    r2.seed(`${uid}/item-empty/empty.txt`, '', 'text/plain');

    const desktop = createMockDesktopDO({
      items: [
        { id: 'item-a', type: 'text', name: 'a.txt', isPublic: false, r2Key: `${uid}/item-a/a.txt` },
        { id: 'item-b', type: 'text', name: 'b.txt', isPublic: false, r2Key: `${uid}/item-b/b.txt` },
        { id: 'item-empty', type: 'text', name: 'empty.txt', isPublic: true, r2Key: `${uid}/item-empty/empty.txt` },
      ],
    });
    const env = {
      AUTH_KV: activeUserKV(uid),
      USER_DESKTOP: desktop.namespace,
      ETERNALOS_FILES: r2,
    };

    const scopedAuth = { uid, username: '', kind: 'file', fileScope: 'item-a' };

    // Scoped token allowed on item-a with clamped 206 range + full security headers
    const okRange = await handleServeFile(
      new Request(`http://localhost/api/files/${uid}/item-a/a.txt`, {
        headers: { Range: 'bytes=6-999' },
      }),
      env,
      uid,
      'item-a',
      'a.txt',
      scopedAuth,
    );
    assert.equal(okRange.status, 206);
    assert.equal(await okRange.text(), '6789');
    assert.equal(okRange.headers.get('content-range'), 'bytes 6-9/10');
    assert.equal(okRange.headers.get('content-length'), '4');
    assert.equal(okRange.headers.get('vary'), 'Authorization');
    assert.equal(okRange.headers.get('cache-control'), 'private, no-store');
    assert.equal(okRange.headers.get('x-content-type-options'), 'nosniff');
    assert.match(okRange.headers.get('content-disposition') || '', /^attachment;/i);

    // Scoped token rejected on item-b (403)
    const deniedOther = await handleServeFile(
      new Request(`http://localhost/api/files/${uid}/item-b/b.txt`),
      env,
      uid,
      'item-b',
      'b.txt',
      scopedAuth,
    );
    assert.equal(deniedOther.status, 403);

    // Reversed, negative, out-of-bounds ranges -> 416 with Content-Range: bytes */10
    for (const badRange of ['bytes=7-2', 'bytes=-2-5', 'bytes=10-12']) {
      const res = await handleServeFile(
        new Request(`http://localhost/api/files/${uid}/item-a/a.txt`, {
          headers: { Range: badRange },
        }),
        env,
        uid,
        'item-a',
        'a.txt',
        scopedAuth,
      );
      assert.equal(res.status, 416, `expected 416 for ${badRange}`);
      assert.equal(res.headers.get('content-range'), 'bytes */10');
      assert.equal(res.headers.get('vary'), 'Authorization');
    }

    // Empty file range -> 416 with Content-Range: bytes */0
    const emptyRange = await handleServeFile(
      new Request(`http://localhost/api/files/${uid}/item-empty/empty.txt`, {
        headers: { Range: 'bytes=0-0' },
      }),
      env,
      uid,
      'item-empty',
      'empty.txt',
      null,
    );
    assert.equal(emptyRange.status, 416);
    assert.equal(emptyRange.headers.get('content-range'), 'bytes */0');
  });
});

describe('handleServeSound range hardening', () => {
  it('uses head before ranged get, clamps end, and returns 416 on invalid/empty ranges without calling get', async () => {
    const r2 = createMockR2();
    r2.seed('u1/sounds/s1/beep.wav', new Uint8Array([10, 20, 30, 40, 50, 60]), 'audio/wav');
    r2.seed('u1/sounds/s0/empty.wav', new Uint8Array([]), 'audio/wav');
    const env = { ETERNALOS_FILES: r2 };

    // Valid clamped range: head -> ranged get (never full get)
    const partial = await handleServeSound(
      new Request('http://localhost/api/sounds/u1/s1/beep.wav', {
        headers: { Range: 'bytes=2-999' },
      }),
      env,
      'u1',
      's1',
      'beep.wav',
    );
    assert.equal(partial.status, 206);
    assert.equal(partial.headers.get('content-range'), 'bytes 2-5/6');
    assert.equal(partial.headers.get('content-length'), '4');
    assert.equal(partial.headers.get('accept-ranges'), 'bytes');
    assert.equal(partial.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(Array.from(new Uint8Array(await partial.arrayBuffer())), [30, 40, 50, 60]);
    assert.equal(r2.calls.head.length, 1, 'should call head before ranged get');
    assert.equal(r2.calls.get.length, 1, 'should call get only once (ranged)');
    assert.deepEqual(r2.calls.get[0].opts, { range: { offset: 2, length: 4 } });

    // Invalid ranges -> 416 and zero additional get calls
    const getsBefore = r2.calls.get.length;
    for (const badRange of ['bytes=4-1', 'bytes=-1-3', 'bytes=6-8']) {
      const res = await handleServeSound(
        new Request('http://localhost/api/sounds/u1/s1/beep.wav', {
          headers: { Range: badRange },
        }),
        env,
        'u1',
        's1',
        'beep.wav',
      );
      assert.equal(res.status, 416, `expected 416 for ${badRange}`);
      assert.equal(res.headers.get('content-range'), 'bytes */6');
    }

    // Empty sound file -> 416 with bytes */0
    const emptyRes = await handleServeSound(
      new Request('http://localhost/api/sounds/u1/s0/empty.wav', {
        headers: { Range: 'bytes=0-' },
      }),
      env,
      'u1',
      's0',
      'empty.wav',
    );
    assert.equal(emptyRes.status, 416);
    assert.equal(emptyRes.headers.get('content-range'), 'bytes */0');
    assert.equal(r2.calls.get.length, getsBefore, 'unsatisfiable ranges must never call R2 get');
  });
});

describe('handleUpload detected MIME & AI budget charging', () => {
  it('stores magic-byte-detected MIME type on both R2 httpMetadata and DesktopItem.mimeType', async () => {
    const realPng = pngBytes();
    const resolved = await resolveUploadMimeType('image/jpeg', realPng.buffer.slice(realPng.byteOffset, realPng.byteOffset + realPng.byteLength));
    assert.deepEqual(resolved, { ok: true, mime: 'image/png' });

    const r2 = createMockR2();
    const desktop = createMockDesktopDO();
    const limiter = createMockRateLimiter({ allow: false });
    const bgTasks = [];
    const ctx = { waitUntil(p) { bgTasks.push(p); } };
    let aiCalls = 0;

    const env = {
      ETERNALOS_FILES: r2,
      USER_DESKTOP: desktop.namespace,
      RATE_LIMITER: limiter.namespace,
      AI: {
        async run() {
          aiCalls += 1;
          return { response: '{}' };
        },
      },
    };

    const form = new FormData();
    // Claim image/jpeg, but actual bytes are PNG
    form.set('file', new File([realPng], 'spoofed.jpg', { type: 'image/jpeg' }));

    const res = await handleUpload(
      new Request('http://localhost/api/upload', { method: 'POST', body: form }),
      env,
      { uid: 'uid-1', username: 'alice' },
      ctx,
    );
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.item.mimeType, 'image/png', 'DesktopItem.mimeType must use detected MIME');
    assert.equal(r2.calls.put.length, 1);
    assert.equal(r2.calls.put[0].opts.httpMetadata.contentType, 'image/png', 'R2 contentType must use detected MIME');

    // Await background enrichment: budget was exhausted -> skipped cleanly, AI not invoked
    await Promise.all(bgTasks);
    assert.equal(limiter.acquirePayloads.length, 1, 'upload enrichment must acquire AI budget');
    assert.equal(limiter.acquirePayloads[0].slot, false, 'upload enrichment must pass slot: false');
    assert.equal(aiCalls, 0, 'exhausted budget must skip provider call');
    assert.equal(desktop.items[0].imageAnalysis.status, 'skipped');
    assert.match(desktop.items[0].imageAnalysis.error, /Daily AI limit reached/i);
  });

  it('charges AI budget and runs analysis when budget allows', async () => {
    const realPng = pngBytes();
    const r2 = createMockR2();
    const desktop = createMockDesktopDO();
    const limiter = createMockRateLimiter({ allow: true });
    const bgTasks = [];
    const ctx = { waitUntil(p) { bgTasks.push(p); } };
    let aiCalls = 0;

    const env = {
      ETERNALOS_FILES: r2,
      USER_DESKTOP: desktop.namespace,
      RATE_LIMITER: limiter.namespace,
      AI: {
        async run() {
          aiCalls += 1;
          return {
            response: JSON.stringify({
              caption: 'A red square',
              tags: ['red', 'square'],
              detectedText: [],
            }),
          };
        },
      },
    };

    const form = new FormData();
    form.set('file', new File([realPng], 'red.png', { type: 'image/png' }));

    const res = await handleUpload(
      new Request('http://localhost/api/upload', { method: 'POST', body: form }),
      env,
      { uid: 'uid-2', username: 'bob' },
      ctx,
    );
    assert.equal(res.status, 200);

    await Promise.all(bgTasks);
    assert.equal(limiter.acquirePayloads.length, 1);
    assert.equal(limiter.acquirePayloads[0].slot, false);
    assert.equal(aiCalls, 1);
    assert.equal(desktop.items[0].imageAnalysis.status, 'complete');
    assert.equal(desktop.items[0].imageAnalysis.caption, 'A red square');
  });

  it('fails closed and marks upload analysis skipped if AI usage guard errors', async () => {
    const realPng = pngBytes();
    const r2 = createMockR2();
    const desktop = createMockDesktopDO();
    const limiter = createMockRateLimiter({ fail: true });
    const bgTasks = [];
    const ctx = { waitUntil(p) { bgTasks.push(p); } };
    let aiCalls = 0;

    const env = {
      ETERNALOS_FILES: r2,
      USER_DESKTOP: desktop.namespace,
      RATE_LIMITER: limiter.namespace,
      AI: {
        async run() {
          aiCalls += 1;
          return { response: '{}' };
        },
      },
    };

    const form = new FormData();
    form.set('file', new File([realPng], 'fail.png', { type: 'image/png' }));

    const res = await handleUpload(
      new Request('http://localhost/api/upload', { method: 'POST', body: form }),
      env,
      { uid: 'uid-3', username: 'carol' },
      ctx,
    );
    assert.equal(res.status, 200);

    await Promise.all(bgTasks);
    assert.equal(aiCalls, 0);
    assert.equal(desktop.items[0].imageAnalysis.status, 'skipped');
  });
});

describe('custom icon cache-busting versioning', () => {
  it('assigns distinct versioned R2 keys on re-upload, cleans up old key, and serves legacy URLs without immutable caching', async () => {
    const uid = 'uid-icon';
    const itemId = 'item-123';
    const r2 = createMockR2();
    const desktop = createMockDesktopDO({
      items: [{ id: itemId, type: 'folder', name: 'Stuff', isPublic: true }],
    });
    const env = {
      ETERNALOS_FILES: r2,
      USER_DESKTOP: desktop.namespace,
    };

    // First icon upload (red)
    const form1 = new FormData();
    form1.set('itemId', itemId);
    form1.set('file', new File([pngBytes([220, 20, 20, 255])], 'red.png', { type: 'image/png' }));
    const res1 = await handleIconUpload(
      new Request('http://localhost/api/icon', { method: 'POST', body: form1 }),
      env,
      { uid, username: 'owner' },
    );
    assert.equal(res1.status, 200);
    const body1 = await res1.json();
    assert.match(body1.r2Key, new RegExp(`^${uid}/icons/${itemId}\\.[0-9a-f]{16}\\.png$`));

    // Re-upload different icon (blue)
    const form2 = new FormData();
    form2.set('itemId', itemId);
    form2.set('file', new File([pngBytes([20, 20, 220, 255])], 'blue.png', { type: 'image/png' }));
    const res2 = await handleIconUpload(
      new Request('http://localhost/api/icon', { method: 'POST', body: form2 }),
      env,
      { uid, username: 'owner' },
    );
    assert.equal(res2.status, 200);
    const body2 = await res2.json();
    assert.notEqual(body2.r2Key, body1.r2Key, 're-uploaded icon must get a new versioned key');
    assert.ok(!r2.store.has(body1.r2Key), 'replaced icon key should be deleted from R2');
    assert.ok(r2.store.has(body2.r2Key), 'new icon key should exist in R2');

    // Serving the new versioned segment uses immutable caching
    const versionedSegment = body2.r2Key.slice(`${uid}/icons/`.length, -'.png'.length);
    const versionedRes = await handleServeIcon(
      new Request(`http://localhost/api/icon/${uid}/${versionedSegment}/icon.png`),
      env,
      uid,
      versionedSegment,
      'icon.png',
    );
    assert.equal(versionedRes.status, 200);
    assert.equal(versionedRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');

    // Serving the legacy unversioned URL falls back to current icon with short cache
    const legacyRes = await handleServeIcon(
      new Request(`http://localhost/api/icon/${uid}/${itemId}/icon.png`),
      env,
      uid,
      itemId,
      'icon.png',
    );
    assert.equal(legacyRes.status, 200);
    assert.equal(legacyRes.headers.get('cache-control'), 'public, max-age=300, must-revalidate');
    assert.deepEqual(
      Buffer.from(await legacyRes.arrayBuffer()),
      pngBytes([20, 20, 220, 255]),
    );
  });
});
