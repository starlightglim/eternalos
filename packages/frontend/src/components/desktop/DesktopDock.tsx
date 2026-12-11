/**
 * DesktopDock — Switchable bottom dock/taskbar controlled by `dock.style`:
 *   - 'classic'  : Classic Mac minimized-windows strip at bottom-left
 *   - 'floating' : Frosted-glass floating pill dock with quick launchers + live open/minimized windows
 *   - 'hidden'   : Clean borderless desktop with no bottom dock
 */

import { useAppearanceStore } from '../../stores/appearanceStore';
import { useWindowStore } from '../../stores/windowStore';
import { useAuthStore } from '../../stores/authStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { openAppearance } from '../../utils/openAppearance';
import { openStickerBook } from '../../utils/openStickerBook';
import styles from './DesktopDock.module.css';

interface DesktopDockProps {
  isVisitorMode?: boolean;
}

const WINDOW_GLYPH: Record<string, string> = {
  folder: '▤',
  image: '▣',
  video: '▶',
  audio: '♪',
  text: '≡',
  markdown: '≡',
  code: '</>',
  widget: '✦',
  appearance: '◐',
  bazaar: '★',
  profile: '☺',
  'share-dialog': '↗',
  'css-editor': '{}',
  'sticker-book': '✦',
  messenger: '✉',
  trash: '⌫',
};

export function DesktopDock({ isVisitorMode = false }: DesktopDockProps) {
  const dockStyleRaw = useAppearanceStore((s) => s.appearance.designTokens?.['dock.style']);
  const windows = useWindowStore((s) => s.windows);
  const { focusWindow, restoreWindow, minimizeWindow, openWindow } = useWindowStore();
  const profile = useAuthStore((s) => s.profile);

  const dockStyle =
    dockStyleRaw === 'floating' || dockStyleRaw === 'hidden' ? dockStyleRaw : 'classic';

  if (dockStyle === 'hidden') return null;

  const minimized = windows.filter((w) => w.minimized);

  // Classic strip: only visible when at least one window is minimized
  if (dockStyle === 'classic') {
    if (minimized.length === 0) return null;
    return (
      <div className={`${styles.classicDock} desktopDock`} eos-name="dock" eos-part="dock" data-theme-immune>
        {minimized.map((win) => (
          <button
            key={win.id}
            type="button"
            className={styles.classicItem}
            onClick={() => {
              restoreWindow(win.id);
              focusWindow(win.id);
            }}
            title={`Restore "${win.title}"`}
          >
            <span className={styles.classicTitle}>{win.title}</span>
          </button>
        ))}
      </div>
    );
  }

  // Floating Glass Dock
  const visibleWindows = windows.filter((w) => !w.minimized);
  const topWindowId =
    visibleWindows.length > 0
      ? visibleWindows.reduce((top, w) => (w.zIndex > top.zIndex ? w : top)).id
      : null;

  const handleQuickNewNote = async () => {
    const { addItem } = useDesktopStore.getState();
    const now = Date.now();
    const tempId = `note-${now}`;
    const created = await addItem({
      id: tempId,
      type: 'text',
      name: 'Quick Note.txt',
      parentId: null,
      position: { x: 1, y: 0 },
      isPublic: false,
      textContent: '',
      createdAt: now,
      updatedAt: now,
    });
    const finalItem = created ?? { id: tempId, name: 'Quick Note.txt' };
    openWindow({
      id: `text-${finalItem.id}`,
      title: finalItem.name,
      position: { x: 140, y: 70 },
      size: { width: 380, height: 300 },
      minimized: false,
      maximized: false,
      contentType: 'text',
      contentId: finalItem.id,
    });
  };

  const handlePreviewVisitor = () => {
    if (profile?.username) {
      window.open(`/@${encodeURIComponent(profile.username)}`, '_blank', 'noopener,noreferrer');
    }
  };

  if (isVisitorMode && windows.length === 0) {
    return null;
  }

  return (
    <div className={styles.floatingWrap} data-theme-immune data-dock="floating">
      <div className={`${styles.floatingDock} desktopDock`} eos-name="dock" eos-part="dock" role="toolbar" aria-label="Desktop dock">
        {!isVisitorMode && (
          <>
            <button
              type="button"
              className={styles.dockAction}
              onClick={() => openAppearance('themes')}
              title="Customize Appearance"
            >
              <span className={styles.dockGlyph}>◐</span>
              <span className={styles.dockLabel}>Style</span>
            </button>
            <button
              type="button"
              className={styles.dockAction}
              onClick={() => openAppearance('wallpaper')}
              title="Wallpaper"
            >
              <span className={styles.dockGlyph}>▦</span>
              <span className={styles.dockLabel}>Wall</span>
            </button>
            <button
              type="button"
              className={styles.dockAction}
              onClick={() => openStickerBook()}
              title="Open Sticker Book — drag stickers onto your desktop"
            >
              <span className={styles.dockGlyph}>✦</span>
              <span className={styles.dockLabel}>Stickers</span>
            </button>
            <button
              type="button"
              className={styles.dockAction}
              onClick={handleQuickNewNote}
              title="New Quick Note"
            >
              <span className={styles.dockGlyph}>＋</span>
              <span className={styles.dockLabel}>Note</span>
            </button>
            {profile?.username && (
              <button
                type="button"
                className={styles.dockAction}
                onClick={handlePreviewVisitor}
                title={`Preview /@${profile.username} as visitor`}
              >
                <span className={styles.dockGlyph}>↗</span>
                <span className={styles.dockLabel}>Visit</span>
              </button>
            )}
          </>
        )}

        {windows.length > 0 && !isVisitorMode && <div className={styles.divider} aria-hidden="true" />}

        {windows.map((win) => {
          const isTop = !win.minimized && win.id === topWindowId;
          const glyph = WINDOW_GLYPH[win.contentType] ?? '▢';
          return (
            <button
              key={win.id}
              type="button"
              className={`${styles.dockWindow} ${isTop ? styles.dockWindowActive : ''} ${win.minimized ? styles.dockWindowMin : ''}`}
              title={win.minimized ? `Restore "${win.title}"` : win.title}
              onClick={() => {
                if (win.minimized) {
                  restoreWindow(win.id);
                  focusWindow(win.id);
                } else if (isTop) {
                  minimizeWindow(win.id);
                } else {
                  focusWindow(win.id);
                }
              }}
            >
              <span className={styles.dockGlyph}>{glyph}</span>
              <span className={styles.dockWinTitle}>{win.title}</span>
              <span className={styles.dockDot} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
