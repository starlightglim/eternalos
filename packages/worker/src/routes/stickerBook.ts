/**
 * Sticker Book routes — R2 + UserDesktop Durable Object persistence for
 * user-uploaded PNG stickers and server-granted airdrops.
 *
 *   GET    /api/sticker-book                         (owner: list PNGs & airdrops)
 *   POST   /api/sticker-book                         (owner: upload PNG to R2 + DO)
 *   DELETE /api/sticker-book/:stickerId              (owner: delete PNG from R2 + DO)
 *   GET    /api/sticker-book/:uid/:stickerId/:file   (public: serve immutable PNG)
 */

import type { Env } from '../index';
import type { AuthContext } from '../middleware/auth';
import type { StickerBookAirdrop, StickerBookItem } from '../types';
import { sanitizeText } from '../utils/sanitize';

const MAX_STICKER_BOOK_BYTES = 5 * 1024 * 1024; // 5MB per PNG/GIF/WebP
const MAX_STICKER_BOOK_COUNT = 36;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

interface DetectedStickerFormat {
  mime: 'image/png' | 'image/gif' | 'image/webp';
  ext: 'png' | 'gif' | 'webp';
}

function detectStickerImageFormat(bytes: Uint8Array): DetectedStickerFormat | null {
  if (bytes.length >= PNG_SIGNATURE.length) {
    let isPng = true;
    for (let i = 0; i < PNG_SIGNATURE.length; i++) {
      if (bytes[i] !== PNG_SIGNATURE[i]) {
        isPng = false;
        break;
      }
    }
    if (isPng) return { mime: 'image/png', ext: 'png' };
  }
  // GIF87a or GIF89a
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return { mime: 'image/gif', ext: 'gif' };
  }
  // RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

function contentTypeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/png';
}

function sanitizeStickerFilename(rawName: string, ext: 'png' | 'gif' | 'webp'): string {
  const withoutExt = rawName.replace(/\.(png|gif|webp)$/i, '');
  const cleaned = withoutExt
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/\.+/g, '.')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 64);
  return `${cleaned || 'sticker'}.${ext}`;
}

function labelFromFilename(rawName: string): string {
  const base = rawName
    .replace(/\.(png|gif|webp)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return sanitizeText(base || 'Custom Sticker').slice(0, 40) || 'Custom Sticker';
}

function clampDim(raw: unknown, fallback = 128): number {
  const n = typeof raw === 'string' ? Number(raw) : NaN;
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.max(1, Math.min(2048, Math.round(n)));
}

/**
 * GET /api/sticker-book — List owner's uploaded Sticker Book PNGs and airdrops.
 */
export async function handleListStickerBook(
  _request: Request,
  env: Env,
  auth: AuthContext
): Promise<Response> {
  try {
    const stub = env.USER_DESKTOP.get(env.USER_DESKTOP.idFromName(auth.uid));
    const response = await stub.fetch(new Request('http://internal/sticker-book'));
    if (!response.ok) {
      return Response.json({ error: 'Failed to load Sticker Book' }, { status: 500 });
    }
    const data = (await response.json()) as {
      stickers?: StickerBookItem[];
      airdrops?: StickerBookAirdrop[];
    };
    const stickers = (data.stickers ?? []).map((s) => ({
      ...s,
      url: `/api/sticker-book/${auth.uid}/${s.id}/${encodeURIComponent(s.filename)}`,
    }));
    return Response.json({
      stickers,
      airdrops: data.airdrops ?? [],
    });
  } catch (error) {
    console.error('List Sticker Book error:', error);
    return Response.json({ error: 'Failed to load Sticker Book' }, { status: 500 });
  }
}

/**
 * POST /api/sticker-book — Upload a PNG sticker into the owner's Sticker Book (R2 + DO).
 */
export async function handleUploadStickerBookPng(
  request: Request,
  env: Env,
  auth: AuthContext
): Promise<Response> {
  try {
    let formData: Awaited<ReturnType<Request['formData']>>;
    try {
      formData = await request.formData();
    } catch {
      return Response.json({ error: 'Request must be multipart/form-data' }, { status: 400 });
    }
    const file = formData.get('file');
    if (!file || typeof file === 'string') {
      return Response.json({ error: 'No PNG file provided' }, { status: 400 });
    }

    const fileBlob = file as File;
    if (fileBlob.size <= 0) {
      return Response.json({ error: 'PNG file is empty' }, { status: 400 });
    }
    if (fileBlob.size > MAX_STICKER_BOOK_BYTES) {
      return Response.json(
        { error: 'Sticker image must be under 5MB.' },
        { status: 400 }
      );
    }

    const buffer = await fileBlob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const detected = detectStickerImageFormat(bytes);
    if (!detected) {
      return Response.json(
        { error: 'Only valid PNG, GIF, or WebP images are supported for Sticker Book.' },
        { status: 400 }
      );
    }

    const stub = env.USER_DESKTOP.get(env.USER_DESKTOP.idFromName(auth.uid));

    // Enforce per-user count cap
    const listRes = await stub.fetch(new Request('http://internal/sticker-book'));
    if (!listRes.ok) {
      return Response.json({ error: 'Failed to check Sticker Book' }, { status: 500 });
    }
    const existing = (await listRes.json()) as { stickers?: StickerBookItem[] };
    if ((existing.stickers?.length ?? 0) >= MAX_STICKER_BOOK_COUNT) {
      return Response.json(
        { error: `Sticker Book limit reached (${MAX_STICKER_BOOK_COUNT} max). Remove one first.` },
        { status: 400 }
      );
    }

    // Check user storage quota
    const quotaRes = await stub.fetch(
      new Request('http://internal/quota/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileSize: fileBlob.size }),
      })
    );
    if (!quotaRes.ok) {
      return Response.json({ error: 'Failed to check storage quota' }, { status: 500 });
    }
    const quotaCheck = (await quotaRes.json()) as { allowed: boolean };
    if (!quotaCheck.allowed) {
      return Response.json(
        { error: 'Storage quota exceeded. Delete some files to free up space.' },
        { status: 413 }
      );
    }

    const stickerId = crypto.randomUUID();
    const safeFilename = sanitizeStickerFilename(fileBlob.name || `sticker.${detected.ext}`, detected.ext);
    const rawLabel = formData.get('label');
    const label =
      typeof rawLabel === 'string' && rawLabel.trim()
        ? sanitizeText(rawLabel).slice(0, 40) || labelFromFilename(fileBlob.name || `sticker.${detected.ext}`)
        : labelFromFilename(fileBlob.name || `sticker.${detected.ext}`);
    const width = clampDim(formData.get('width'), 128);
    const height = clampDim(formData.get('height'), 128);
    const r2Key = `${auth.uid}/sticker-book/${stickerId}/${safeFilename}`;

    await env.ETERNALOS_FILES.put(r2Key, buffer, {
      httpMetadata: { contentType: detected.mime },
      customMetadata: {
        uploadedBy: auth.uid,
        stickerId,
        type: 'sticker-book',
      },
    });

    const item: StickerBookItem = {
      id: stickerId,
      label,
      filename: safeFilename,
      r2Key,
      url: `/api/sticker-book/${auth.uid}/${stickerId}/${encodeURIComponent(safeFilename)}`,
      width,
      height,
      size: fileBlob.size,
      createdAt: Date.now(),
    };

    const saveRes = await stub.fetch(
      new Request('http://internal/sticker-book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      })
    );
    if (!saveRes.ok) {
      await env.ETERNALOS_FILES.delete(r2Key);
      return Response.json({ error: 'Failed to save Sticker Book metadata' }, { status: 500 });
    }

    return Response.json({ success: true, sticker: item });
  } catch (error) {
    console.error('Upload Sticker Book PNG error:', error);
    return Response.json(
      { error: error instanceof Error ? error.message : 'Sticker upload failed' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/sticker-book/:stickerId — Remove a custom PNG from the owner's Sticker Book & R2.
 */
export async function handleDeleteStickerBookPng(
  _request: Request,
  env: Env,
  auth: AuthContext,
  stickerId: string
): Promise<Response> {
  try {
    const stub = env.USER_DESKTOP.get(env.USER_DESKTOP.idFromName(auth.uid));
    const delRes = await stub.fetch(
      new Request(`http://internal/sticker-book/${encodeURIComponent(stickerId)}`, {
        method: 'DELETE',
      })
    );
    if (delRes.status === 404) {
      return Response.json({ error: 'Sticker not found' }, { status: 404 });
    }
    if (!delRes.ok) {
      return Response.json({ error: 'Failed to delete Sticker Book item' }, { status: 500 });
    }

    const result = (await delRes.json()) as { deleted?: StickerBookItem };
    const r2Key = result.deleted?.r2Key;
    if (r2Key && r2Key.startsWith(`${auth.uid}/sticker-book/`)) {
      await env.ETERNALOS_FILES.delete(r2Key);
    }

    return Response.json({ success: true });
  } catch (error) {
    console.error('Delete Sticker Book PNG error:', error);
    return Response.json({ error: 'Failed to delete sticker' }, { status: 500 });
  }
}

/**
 * GET /api/sticker-book/:uid/:stickerId/:filename — Serve an immutable Sticker Book PNG from R2.
 */
export async function handleServeStickerBookPng(
  request: Request,
  env: Env,
  uid: string,
  stickerId: string,
  filename: string
): Promise<Response> {
  try {
    if (
      !uid ||
      !stickerId ||
      !filename ||
      uid.includes('..') ||
      uid.includes('/') ||
      uid.includes('\\') ||
      stickerId.includes('..') ||
      stickerId.includes('/') ||
      stickerId.includes('\\') ||
      filename.includes('..') ||
      filename.includes('/') ||
      filename.includes('\\') ||
      /\p{Cc}/u.test(`${uid}${stickerId}${filename}`)
    ) {
      return Response.json({ error: 'Invalid sticker path' }, { status: 400 });
    }

    const r2Key = `${uid}/sticker-book/${stickerId}/${filename}`;
    const object = await env.ETERNALOS_FILES.get(r2Key);
    if (!object) {
      return Response.json({ error: 'Sticker not found' }, { status: 404 });
    }

    const headers = new Headers();
    const storedType = object.httpMetadata?.contentType;
    const safeContentType =
      storedType === 'image/png' || storedType === 'image/gif' || storedType === 'image/webp'
        ? storedType
        : contentTypeFromFilename(filename);
    headers.set('Content-Type', safeContentType);
    headers.set('Content-Length', object.size.toString());
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    headers.set('ETag', object.httpEtag);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Content-Security-Policy', "default-src 'none'");

    const ifNoneMatch = request.headers.get('If-None-Match');
    if (ifNoneMatch === object.httpEtag) {
      return new Response(null, { status: 304, headers });
    }

    return new Response(object.body, { headers });
  } catch (error) {
    console.error('Serve Sticker Book PNG error:', error);
    return Response.json({ error: 'Failed to serve sticker' }, { status: 500 });
  }
}
