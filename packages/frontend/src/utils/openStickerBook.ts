/**
 * Open or focus the Sticker Book window.
 */

import { useWindowStore } from '../stores/windowStore';

export function openStickerBook(): void {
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
  const width = Math.min(740, Math.max(580, Math.round(vw * 0.56)));
  const height = Math.min(520, Math.max(440, vh - 120));

  store.openWindow({
    id: 'sticker-book',
    title: 'Sticker Book',
    position: { x: Math.max(24, Math.round((vw - width) / 2)), y: 40 },
    size: { width, height },
    minimized: false,
    maximized: false,
    contentType: 'sticker-book',
  });
}
