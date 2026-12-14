/**
 * MobileViewerSheet — Touch-first full-height sheet hosting any EternalOS viewer
 * (Holiday Tree, Guestbook, Video, Markdown, Messenger, Appearance, Apps, Games, etc.)
 * without desktop window dragging/resizing chrome getting in the way.
 */

import { Suspense } from 'react';
import type { DesktopItem, MobileBlockStyle, WindowState } from '../../types';
import { WindowContent } from '../window/WindowManager';
import { WindowErrorBoundary } from '../window/WindowErrorBoundary';
import styles from './MobileViewerSheet.module.css';

export interface MobileSheetTarget {
  windowId: string;
  title: string;
  contentType: WindowState['contentType'];
  contentId?: string;
  item?: DesktopItem;
}

interface MobileViewerSheetProps {
  target: MobileSheetTarget;
  themeStyle: MobileBlockStyle;
  isVisitorMode: boolean;
  visitorItems?: DesktopItem[];
  ownerUid?: string;
  onClose: () => void;
}

export function MobileViewerSheet({
  target,
  themeStyle,
  isVisitorMode,
  visitorItems,
  ownerUid,
  onClose,
}: MobileViewerSheetProps) {
  return (
    <div className={styles.backdrop} onClick={onClose} data-theme-immune="true">
      <div
        className={`${styles.sheet} ${styles[`style_${themeStyle}`]}`}
        role="dialog"
        aria-modal="true"
        aria-label={target.title}
        onClick={(e) => e.stopPropagation()}
      >
        <header className={styles.header}>
          <button type="button" className={styles.backBtn} onClick={onClose}>
            ‹ Back
          </button>
          <span className={styles.title}>{target.title}</span>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className={styles.body}>
          <WindowErrorBoundary title={target.title} onClose={onClose}>
            <Suspense fallback={<div className={styles.loading}>Loading…</div>}>
              <WindowContent
                windowId={target.windowId}
                contentType={target.contentType}
                contentId={target.contentId}
                item={target.item}
                isVisitorMode={isVisitorMode}
                visitorItems={visitorItems}
                ownerUid={ownerUid}
              />
            </Suspense>
          </WindowErrorBoundary>
        </div>
      </div>
    </div>
  );
}
