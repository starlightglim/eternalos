/**
 * Sticker Book Store — Personal custom stickers, achievement/airdrop claims,
 * and pointer-driven drag-to-desktop state.
 *
 * Persists custom created stickers and claimed airdrops per user in localStorage
 * and exposes `receiveAirdrop()` / `unlockAchievement()` hooks so future
 * server-pushed achievement drops plug straight in.
 */

import { create } from 'zustand';
import type { StickerRarity } from '../utils/stickerCatalog';

export interface CustomBookSticker {
  id: string;
  label: string;
  /** Transparent PNG data URL (rendered in Sticker Book & uploaded on place) */
  dataUrl: string;
  createdAt: number;
  width: number;
  height: number;
}

export interface AirdroppedSticker {
  id: string;
  label: string;
  description: string;
  rarity: StickerRarity;
  airdropLabel: string;
  /** Either a `badge:*` / `builtin:*` ID or a data/asset URL */
  artworkId: string;
  receivedAt: number;
  claimed: boolean;
}

export interface DraggingStickerPayload {
  kind: 'builtin' | 'custom';
  /** Built-in or badge ID (`builtin:*` / `badge:*`) when kind === 'builtin' */
  stickerId?: string;
  /** Transparent PNG data URL when kind === 'custom' */
  dataUrl?: string;
  label: string;
  previewSrc: string;
  size: number;
}

interface PersistedStickerBook {
  customStickers: CustomBookSticker[];
  claimedAirdrops: string[];
  extraAirdrops: AirdroppedSticker[];
}

const STORAGE_PREFIX = 'eternalos-sticker-book-v1:';
const MAX_CUSTOM_STICKERS = 24;

function storageKey(uid?: string): string {
  return `${STORAGE_PREFIX}${uid || 'local'}`;
}

function readPersisted(uid?: string): PersistedStickerBook {
  if (typeof localStorage === 'undefined') {
    return { customStickers: [], claimedAirdrops: [], extraAirdrops: [] };
  }
  try {
    const raw = localStorage.getItem(storageKey(uid));
    if (!raw) return { customStickers: [], claimedAirdrops: [], extraAirdrops: [] };
    const parsed = JSON.parse(raw) as Partial<PersistedStickerBook>;
    return {
      customStickers: Array.isArray(parsed.customStickers) ? parsed.customStickers : [],
      claimedAirdrops: Array.isArray(parsed.claimedAirdrops) ? parsed.claimedAirdrops : [],
      extraAirdrops: Array.isArray(parsed.extraAirdrops) ? parsed.extraAirdrops : [],
    };
  } catch {
    return { customStickers: [], claimedAirdrops: [], extraAirdrops: [] };
  }
}

function writePersisted(uid: string | undefined, data: PersistedStickerBook): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(storageKey(uid), JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

interface StickerBookState {
  ownerUid: string | undefined;
  customStickers: CustomBookSticker[];
  claimedAirdrops: string[];
  extraAirdrops: AirdroppedSticker[];

  // Active pointer drag from Sticker Book -> Desktop
  dragging: DraggingStickerPayload | null;
  dragPos: { x: number; y: number };
  dragOverDesktop: boolean;

  hydrateForUser: (uid?: string) => void;
  addCustomSticker: (sticker: Omit<CustomBookSticker, 'id' | 'createdAt'>) => CustomBookSticker;
  removeCustomSticker: (id: string) => void;
  claimAirdrop: (id: string) => void;
  receiveAirdrop: (drop: Omit<AirdroppedSticker, 'receivedAt' | 'claimed'>) => void;

  startDrag: (payload: DraggingStickerPayload, x: number, y: number) => void;
  updateDrag: (x: number, y: number, overDesktop: boolean) => void;
  endDrag: () => void;
}

const initial = readPersisted(undefined);

export const useStickerBookStore = create<StickerBookState>((set, get) => ({
  ownerUid: undefined,
  customStickers: initial.customStickers,
  claimedAirdrops: initial.claimedAirdrops,
  extraAirdrops: initial.extraAirdrops,

  dragging: null,
  dragPos: { x: 0, y: 0 },
  dragOverDesktop: false,

  hydrateForUser: (uid) => {
    const loaded = readPersisted(uid);
    set({
      ownerUid: uid,
      customStickers: loaded.customStickers,
      claimedAirdrops: loaded.claimedAirdrops,
      extraAirdrops: loaded.extraAirdrops,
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
      claimedAirdrops: get().claimedAirdrops,
      extraAirdrops: get().extraAirdrops,
    });
    return created;
  },

  removeCustomSticker: (id) => {
    const nextList = get().customStickers.filter((s) => s.id !== id);
    set({ customStickers: nextList });
    writePersisted(get().ownerUid, {
      customStickers: nextList,
      claimedAirdrops: get().claimedAirdrops,
      extraAirdrops: get().extraAirdrops,
    });
  },

  claimAirdrop: (id) => {
    const current = get().claimedAirdrops;
    const nextClaimed = current.includes(id) ? current : [...current, id];
    const nextExtra = get().extraAirdrops.map((drop) =>
      drop.id === id ? { ...drop, claimed: true } : drop
    );
    set({ claimedAirdrops: nextClaimed, extraAirdrops: nextExtra });
    writePersisted(get().ownerUid, {
      customStickers: get().customStickers,
      claimedAirdrops: nextClaimed,
      extraAirdrops: nextExtra,
    });
  },

  receiveAirdrop: (drop) => {
    const existing = get().extraAirdrops;
    if (existing.some((d) => d.id === drop.id)) return;
    const nextExtra: AirdroppedSticker[] = [
      { ...drop, receivedAt: Date.now(), claimed: false },
      ...existing,
    ];
    set({ extraAirdrops: nextExtra });
    writePersisted(get().ownerUid, {
      customStickers: get().customStickers,
      claimedAirdrops: get().claimedAirdrops,
      extraAirdrops: nextExtra,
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
