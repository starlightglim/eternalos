/**
 * Sticker Book Store — User-uploaded PNG stickers, future airdrop hooks,
 * and pointer-driven drag-to-desktop state.
 */

import { create } from 'zustand';

export interface CustomBookSticker {
  id: string;
  label: string;
  /** PNG data URL rendered in Sticker Book & uploaded to R2 when placed */
  dataUrl: string;
  createdAt: number;
  width: number;
  height: number;
}

export interface AirdroppedSticker {
  id: string;
  label: string;
  /** Built-in ID or PNG data/asset URL */
  artworkId: string;
  receivedAt: number;
}

export interface DraggingStickerPayload {
  kind: 'builtin' | 'custom';
  stickerId?: string;
  dataUrl?: string;
  label: string;
  previewSrc: string;
  size: number;
}

interface PersistedStickerBook {
  customStickers: CustomBookSticker[];
  airdrops: AirdroppedSticker[];
}

const STORAGE_PREFIX = 'eternalos-sticker-book-v1:';
const MAX_CUSTOM_STICKERS = 36;

function storageKey(uid?: string): string {
  return `${STORAGE_PREFIX}${uid || 'local'}`;
}

function readPersisted(uid?: string): PersistedStickerBook {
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

function writePersisted(uid: string | undefined, data: PersistedStickerBook): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(storageKey(uid), JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

interface StickerBookState {
  ownerUid: string | undefined;
  customStickers: CustomBookSticker[];
  airdrops: AirdroppedSticker[];

  dragging: DraggingStickerPayload | null;
  dragPos: { x: number; y: number };
  dragOverDesktop: boolean;

  hydrateForUser: (uid?: string) => void;
  addCustomSticker: (sticker: Omit<CustomBookSticker, 'id' | 'createdAt'>) => CustomBookSticker;
  removeCustomSticker: (id: string) => void;
  receiveAirdrop: (drop: Omit<AirdroppedSticker, 'receivedAt'>) => void;

  startDrag: (payload: DraggingStickerPayload, x: number, y: number) => void;
  updateDrag: (x: number, y: number, overDesktop: boolean) => void;
  endDrag: () => void;
}

const initial = readPersisted(undefined);

export const useStickerBookStore = create<StickerBookState>((set, get) => ({
  ownerUid: undefined,
  customStickers: initial.customStickers,
  airdrops: initial.airdrops,

  dragging: null,
  dragPos: { x: 0, y: 0 },
  dragOverDesktop: false,

  hydrateForUser: (uid) => {
    const loaded = readPersisted(uid);
    set({
      ownerUid: uid,
      customStickers: loaded.customStickers,
      airdrops: loaded.airdrops,
    });
  },

  addCustomSticker: (input) => {
    const created: CustomBookSticker = {
      ...input,
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: Date.now(),
    };
    const nextList = [created, ...get().customStickers].slice(0, MAX_CUSTOM_STICKERS);
    set({ customStickers: nextList });
    writePersisted(get().ownerUid, {
      customStickers: nextList,
      airdrops: get().airdrops,
    });
    return created;
  },

  removeCustomSticker: (id) => {
    const nextList = get().customStickers.filter((s) => s.id !== id);
    set({ customStickers: nextList });
    writePersisted(get().ownerUid, {
      customStickers: nextList,
      airdrops: get().airdrops,
    });
  },

  receiveAirdrop: (drop) => {
    const existing = get().airdrops;
    if (existing.some((d) => d.id === drop.id)) return;
    const nextDrops: AirdroppedSticker[] = [{ ...drop, receivedAt: Date.now() }, ...existing];
    set({ airdrops: nextDrops });
    writePersisted(get().ownerUid, {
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
}));
