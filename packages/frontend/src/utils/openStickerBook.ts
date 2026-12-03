/**
 * Open or focus the Sticker Book window, optionally switching to a specific tab
 * ("pack" | "achievements" | "mine" | "create").
 */

import { useWindowStore } from '../stores/windowStore';

export type StickerBookTab = 'pack' | 'achievements' | 'mine' | 'create';

export const STICKER_BOOK_TAB_EVENT = 'eternalos:sticker-book-tab';

export function openStickerBook(tab?: StickerBookTab): void {
  if (tab && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STICKER_BOOK_TAB_EVENT, { detail: tab }));
  }

  const store = useWindowStore.getState();
  const existing = store.windows.find(
    (w) => w.id === 'sticker-book' || w.contentType === 'sticker-book'
  );
  if (existing) {
    if (existing.minimized) store.restoreWindow(existing.id);
    store.focusWindow(existing.id);
    return;
  }

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const width = Math.min(760, Math.max(580, Math.round(vw * 0.58)));
  const height = Math.min(540, Math.max(460, vh - 110));

  store.openWindow({
    id: 'sticker-book',
    title: 'Sticker Book',
    position: { x: Math.max(24, Math.round((vw - width) / 2)), y: 38 },
    size: { width, height },
    minimized: false,
    maximized: false,
    contentType: 'sticker-book',
  });
}
