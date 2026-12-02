/**
 * Streaming request body readers with a hard byte cap.
 *
 * A `Content-Length` check alone is not a cap: chunked requests omit the
 * header, and a client can spoof a smaller length than the stream actually
 * delivers. `request.text()` / `request.json()` / `request.arrayBuffer()`
 * buffer the entire body before callers can measure it.
 *
 * These helpers enforce `maxBytes` while reading chunks from `request.body`
 * and cancel the stream immediately once the limit is exceeded, returning
 * `null` so callers can respond with `413 Payload Too Large`.
 */

function exceedsDeclaredLimit(request: Request, maxBytes: number): boolean {
  const header = request.headers.get('content-length');
  if (header === null) return false;
  const declared = Number(header);
  return Number.isFinite(declared) && declared > maxBytes;
}

/**
 * Read a request body as raw bytes with a hard streaming byte cap.
 * Returns `null` if the body exceeds `maxBytes`; returns an empty `Uint8Array`
 * when the request has no body.
 */
export async function readLimitedBytes(request: Request, maxBytes: number): Promise<Uint8Array | null> {
  if (!Number.isFinite(maxBytes) || maxBytes < 0) {
    await request.body?.cancel().catch(() => undefined);
    return null;
  }
  if (exceedsDeclaredLimit(request, maxBytes)) {
    await request.body?.cancel().catch(() => undefined);
    return null;
  }
  if (!request.body) return new Uint8Array(0);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (chunks.length === 0) return new Uint8Array(0);
  if (chunks.length === 1) return chunks[0];

  const out = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Read a request body as UTF-8 text with a hard streaming byte cap.
 * Counts encoded bytes (not UTF-16 code units) and cancels the stream as soon
 * as `maxBytes` is exceeded. Returns `null` if exceeded; returns `''` when the
 * request has no body.
 */
export async function readLimitedText(request: Request, maxBytes: number): Promise<string | null> {
  if (!Number.isFinite(maxBytes) || maxBytes < 0) {
    await request.body?.cancel().catch(() => undefined);
    return null;
  }
  if (exceedsDeclaredLimit(request, maxBytes)) {
    await request.body?.cancel().catch(() => undefined);
    return null;
  }
  if (!request.body) return '';

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }

  return text + decoder.decode();
}
