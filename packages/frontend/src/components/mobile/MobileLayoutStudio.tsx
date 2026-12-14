/**
 * MobileLayoutStudio — Desktop phone-frame editor & live visitor preview for
 * designing your mobile /@username modular board right from a computer.
 */

import { useState } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { MobileBoard } from './MobileBoard';
import styles from './MobileLayoutStudio.module.css';

export function MobileLayoutStudio() {
  const [previewAsVisitor, setPreviewAsVisitor] = useState(false);
  const [copied, setCopied] = useState(false);
  const profile = useAuthStore((s) => s.profile);
  const items = useDesktopStore((s) => s.items);

  const username = profile?.username || '';
  const publicItems = items.filter((i) => !i.isTrashed && i.isPublic);

  const handleCopyLink = () => {
    if (!username) return;
    const url = `${window.location.origin}/@${username}`;
    void navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className={styles.studio} data-no-drag="true" data-theme-immune="true">
      <div className={styles.toolbar}>
        <div className={styles.modeTabs} role="tablist" aria-label="Phone preview mode">
          <button
            type="button"
            role="tab"
            aria-selected={!previewAsVisitor}
            className={`${styles.modeBtn} ${!previewAsVisitor ? styles.modeBtnActive : ''}`}
            onClick={() => setPreviewAsVisitor(false)}
          >
            ✎ Edit Board
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={previewAsVisitor}
            className={`${styles.modeBtn} ${previewAsVisitor ? styles.modeBtnActive : ''}`}
            onClick={() => setPreviewAsVisitor(true)}
          >
            👁 Visitor View
          </button>
        </div>

        {username && (
          <button type="button" className={styles.copyBtn} onClick={handleCopyLink}>
            {copied ? 'Copied!' : `Copy /@${username}`}
          </button>
        )}
      </div>

      <div className={styles.stage}>
        <div className={styles.phoneBezel}>
          <div className={styles.speakerNotch} aria-hidden="true" />
          <div className={styles.phoneScreen}>
            <MobileBoard
              key={previewAsVisitor ? 'visitor-preview' : 'owner-editor'}
              isVisitorMode={previewAsVisitor}
              visitorItems={previewAsVisitor ? publicItems : undefined}
              visitorProfile={previewAsVisitor ? profile ?? undefined : undefined}
              username={username}
              ownerUid={profile?.uid}
              embeddedPreview
              initialEditMode={!previewAsVisitor}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
