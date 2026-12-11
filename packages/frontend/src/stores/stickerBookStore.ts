/**
 * Sticker Book Store — Worker-backed (R2 + UserDesktop DO) user-uploaded PNG
 * stickers, server-granted airdrops, local cache for instant load, and
 * pointer-driven drag-to-desktop state.
 */

import { create } from 'zustand';
import type { StickerBookAirdrop, StickerBookItem } from '../types';
import {
  deleteStickerBookPng,
  getAuthToken,
  getStickerBookAssetUrl,
  isApiConfigured,
  listStickerBook,
  uploadStickerBookPng,
} from '../services/api';

export interface CustomBookSticker {
  id: string;
  label: string;
  /** Worker R2 asset path ('/api/sticker-book/...') or data URL in offline demo mode */
  url: string;
  /** Present only for offline demo-mode stickers */
  dataUrl?: string;
  createdAt: number;
  width: number;
  height: number;
}

export type AirdroppedSticker = StickerBookAirdrop;

export interface DraggingStickerPayload {
  kind: 'builtin' | 'custom';
  stickerId?: string;
  /** Full or relative URL of a Worker-backed Sticker Book PNG */
  assetUrl?: string;
  /** Data URL fallback for offline demo-mode stickers */
  dataUrl?: string;
  label: string;
  previewSrc: string;
  size: number;
}

interface PersistedStickerBook {
  customStickers: CustomBookSticker[];
  airdrops: AirdroppedSticker[];
}

const STORAGE_PREFIX = 'eternalos-sticker-book-v2:';
const MAX_CUSTOM_STICKERS = 36;

function storageKey(uid?: string): string {
  return `${STORAGE_PREFIX}${uid || 'local'}`;
}

function readCache(uid?: string): PersistedStickerBook {
  if (typeof localStorage === 'undefined') {
    return { customStickers: [], airdrops: [] };
  }
  try {
    const raw = localStorage.getItem(storageKey(uid));
    if (!raw) return { customStickers: [], airdrops: [] };
    const parsed = JSON.parse(raw) as Partial<PersistedStickerBook>;
    return {
      customStickers: Array.isArray(parsed.customStickers) ? parsed.customStickers : [],
      airdrops: Array.isArray(parsed.airdrops) ? parsed.airdrops : [],
    };
  } catch {
    return { customStickers: [], airdrops: [] };
  }
}

function writeCache(uid: string | undefined, data: PersistedStickerBook): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(storageKey(uid), JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function fromServerItem(item: StickerBookItem): CustomBookSticker {
  return {
    id: item.id,
    label: item.label,
    url: item.url,
    createdAt: item.createdAt,
    width: item.width,
    height: item.height,
  };
}

function canUseWorkerApi(): boolean {
  return isApiConfigured && Boolean(getAuthToken());
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read PNG file'));
    reader.readAsDataURL(file);
  });
}

interface StickerBookState {
  ownerUid: string | undefined;
  customStickers: CustomBookSticker[];
  airdrops: AirdroppedSticker[];
  loading: boolean;
  uploading: boolean;

  dragging: DraggingStickerPayload | null;
  dragPos: { x: number; y: number };
  dragOverDesktop: boolean;

  hydrateForUser: (uid?: string) => Promise<void>;
  uploadCustomSticker: (
    file: File,
    meta: { label: string; width: number; height: number }
  ) => Promise<CustomBookSticker>;
  /** Local/offline helper (also used by unit tests) */
  addCustomSticker: (sticker: Omit<CustomBookSticker, 'id' | 'createdAt' | 'url'> & { url?: string }) => CustomBookSticker;
  removeCustomSticker: (id: string) => Promise<void>;
  receiveAirdrop: (drop: Omit<AirdroppedSticker, 'receivedAt'>) => void;

  startDrag: (payload: DraggingStickerPayload, x: number, y: number) => void;
  updateDrag: (x: number, y: number, overDesktop: boolean) => void;
  endDrag: () => void;
  reset: () => void;
}

const initial = readCache(undefined);

export const useStickerBookStore = create<StickerBookState>((set, get) => ({
  ownerUid: undefined,
  customStickers: initial.customStickers,
  airdrops: initial.airdrops,
  loading: false,
  uploading: false,

  dragging: null,
  dragPos: { x: 0, y: 0 },
  dragOverDesktop: false,

  hydrateForUser: async (uid) => {
    const cached = readCache(uid);
    set({
      ownerUid: uid,
      customStickers: cached.customStickers,
      airdrops: cached.airdrops,
    });

    if (!canUseWorkerApi()) return;

    set({ loading: true });
    try {
      const remote = await listStickerBook();
      // Ignore stale responses if the user switched accounts while in flight
      if (get().ownerUid !== uid) return;
      const customStickers = remote.stickers.map(fromServerItem);
      const airdrops = remote.airdrops;
      set({ customStickers, airdrops, loading: false });
      writeCache(uid, { customStickers, airdrops });
    } catch (err) {
      console.warn('Failed to load Sticker Book from server:', err);
      if (get().ownerUid === uid) set({ loading: false });
    }
  },

  uploadCustomSticker: async (file, meta) => {
    set({ uploading: true });
    try {
      if (canUseWorkerApi()) {
        const res = await uploadStickerBookPng(file, meta);
        const created = fromServerItem(res.sticker);
        const nextList = [created, ...get().customStickers.filter((s) => s.id !== created.id)].slice(
          0,
          MAX_CUSTOM_STICKERS
        );
        set({ customStickers: nextList, uploading: false });
        writeCache(get().ownerUid, { customStickers: nextList, airdrops: get().airdrops });
        return created;
      }

      // Offline / demo mode fallback
      const dataUrl = await fileToDataUrl(file);
      const created = get().addCustomSticker({
        label: meta.label,
        dataUrl,
        url: dataUrl,
        width: meta.width,
        height: meta.height,
      });
      set({ uploading: false });
      return created;
    } catch (err) {
      set({ uploading: false });
      throw err;
    }
  },

  addCustomSticker: (input) => {
    const url = input.url || input.dataUrl || '';
    const created: CustomBookSticker = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: input.label,
      url,
      ...(input.dataUrl ? { dataUrl: input.dataUrl } : {}),
      width: input.width,
      height: input.height,
      createdAt: Date.now(),
    };
    const nextList = [created, ...get().customStickers].slice(0, MAX_CUSTOM_STICKERS);
    set({ customStickers: nextList });
    writeCache(get().ownerUid, {
      customStickers: nextList,
      airdrops: get().airdrops,
    });
    return created;
  },

  removeCustomSticker: async (id) => {
    const prevList = get().customStickers;
    const nextList = prevList.filter((s) => s.id !== id);
    set({ customStickers: nextList });
    writeCache(get().ownerUid, {
      customStickers: nextList,
      airdrops: get().airdrops,
    });

    if (canUseWorkerApi() && !id.startsWith('custom-')) {
      try {
        await deleteStickerBookPng(id);
      } catch (err) {
        console.warn('Failed to delete Sticker Book item on server:', err);
        // Roll back if server delete failed
        set({ customStickers: prevList });
        writeCache(get().ownerUid, {
          customStickers: prevList,
          airdrops: get().airdrops,
        });
        throw err;
      }
    }
  },

  receiveAirdrop: (drop) => {
    const existing = get().airdrops;
    if (existing.some((d) => d.id === drop.id)) return;
    const nextDrops: AirdroppedSticker[] = [{ ...drop, receivedAt: Date.now() }, ...existing];
    set({ airdrops: nextDrops });
    writeCache(get().ownerUid, {
      customStickers: get().customStickers,
      airdrops: nextDrops,
    });
  },

  startDrag: (payload, x, y) =>
    set({
      dragging: payload,
      dragPos: { x, y },
      dragOverDesktop: false,
    }),

  updateDrag: (x, y, overDesktop) =>
    set({
      dragPos: { x, y },
      dragOverDesktop: overDesktop,
    }),

  endDrag: () =>
    set({
      dragging: null,
      dragOverDesktop: false,
    }),

  reset: () =>
    set({
      ownerUid: undefined,
      loading: false,
      customStickers: [],
      airdrops: [],
      dragging: null,
      dragOverDesktop: false,
    }),
}));

export function resolveStickerBookSrc(sticker: CustomBookSticker): string {
  return getStickerBookAssetUrl(sticker.url || sticker.dataUrl || '');
}
