/**
 * Shared placement engine for placing any Sticker Book sticker (built-in,
 * achievement/airdrop badge, or user-created PNG) onto the desktop canvas.
 */

import { useDesktopStore } from '../../stores/desktopStore';
import { createStickerFromFile } from './stickerUpload';
import type { DraggingStickerPayload } from '../../stores/stickerBookStore';

export const MAX_DESKTOP_STICKERS = 20;

export type PlaceStickerResult =
  | { ok: true }
  | { ok: false; reason: 'limit' | 'failed'; message: string };

function dataUrlToPngFile(dataUrl: string, label: string): File {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/data:([^;]+);/);
  const mime = mimeMatch?.[1] || 'image/png';
  const base64 = parts[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const safeName =
    label
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-sticker';
  const ext = mime === 'image/webp' ? 'webp' : mime === 'image/gif' ? 'gif' : 'png';
  return new File([bytes], `${safeName}.${ext}`, { type: mime });
}

export async function placeStickerOnDesktop(
  payload: DraggingStickerPayload,
  position?: { x: number; y: number }
): Promise<PlaceStickerResult> {
  const { items, addItem } = useDesktopStore.getState();
  const existingStickers = items.filter((i) => i.type === 'sticker' && !i.isTrashed);
  if (existingStickers.length >= MAX_DESKTOP_STICKERS) {
    return {
      ok: false,
      reason: 'limit',
      message: `Sticker limit reached (${MAX_DESKTOP_STICKERS} max on desktop). Remove one first!`,
    };
  }

  const size = Math.max(48, Math.min(200, Math.round(payload.size || 88)));
  const fallbackOffset = (existingStickers.length % 7) * 28;
  const targetPos = position
    ? {
        x: Math.max(0, Math.round(position.x - size / 2)),
        y: Math.max(0, Math.round(position.y - size / 2)),
      }
    : {
        x: 160 + fallbackOffset,
        y: 110 + fallbackOffset,
      };

  if (payload.kind === 'builtin' && payload.stickerId) {
    const now = Date.now();
    const created = await addItem({
      id: `sticker-${now}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'sticker',
      name: payload.label,
      parentId: null,
      position: targetPos,
      isPublic: true,
      customIcon: payload.stickerId,
      stickerConfig: {
        width: size,
        height: size,
        rotation: 0,
        opacity: 1,
        zIndex: 10,
      },
      createdAt: now,
      updatedAt: now,
    });
    if (!created) {
      return { ok: false, reason: 'failed', message: 'Could not place sticker on desktop.' };
    }
    return { ok: true };
  }

  if (payload.kind === 'custom' && payload.dataUrl) {
    const file = dataUrlToPngFile(payload.dataUrl, payload.label);
    const ok = await createStickerFromFile(file, targetPos);
    if (!ok) {
      return {
        ok: false,
        reason: 'failed',
        message: 'Could not upload custom sticker (check login/storage).',
      };
    }
    return { ok: true };
  }

  return { ok: false, reason: 'failed', message: 'Invalid sticker payload.' };
}
