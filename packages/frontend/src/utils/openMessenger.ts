import { useWindowStore } from '../stores/windowStore';

export function openMessengerWindow(): void {
  const { windows, openWindow, focusWindow, restoreWindow } = useWindowStore.getState();
  const existing = windows.find((w) => w.id === 'messenger' || w.contentType === 'messenger');
  if (existing) {
    if (existing.minimized) restoreWindow(existing.id);
    focusWindow(existing.id);
    return;
  }

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const width = Math.min(720, Math.max(520, vw - 80));
  const height = Math.min(520, Math.max(380, vh - 120));

  openWindow({
    id: 'messenger',
    title: 'Messenger',
    position: {
      x: Math.max(24, Math.round((vw - width) / 2)),
      y: Math.max(36, Math.round((vh - height) / 2) - 10),
    },
    size: { width, height },
    minimized: false,
    maximized: false,
    contentType: 'messenger',
  });
}
