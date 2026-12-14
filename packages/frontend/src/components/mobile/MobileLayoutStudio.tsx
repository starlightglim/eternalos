/**
 * MobileLayoutStudio — 2-pane Desktop Studio for building your mobile /@username
 * modular board: drag files, folders, photos, music modules, or stickers straight
 * from the left palette onto any exact (col, row) grid cell inside the live phone frame.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuthStore } from '../../stores/authStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { resolveMobileLayout } from './mobileLayout';
import {
  subscribePaletteDrag,
  type ActivePaletteDrag,
  type MobilePaletteDragPayload,
} from './mobileDragState';
import { IconEdit, IconEye } from './MobileIcons';
import { MobileBoard } from './MobileBoard';
import { MobileFilesPalette } from './MobileFilesPalette';
import styles from './MobileLayoutStudio.module.css';

export function MobileLayoutStudio() {
  const [previewAsVisitor, setPreviewAsVisitor] = useState(false);
  const [copied, setCopied] = useState(false);
  const [activeDrag, setActiveDrag] = useState<ActivePaletteDrag | null>(null);
  const profile = useAuthStore((s) => s.profile);
  const items = useDesktopStore((s) => s.items);

  const boardActionsRef = useRef<{
    placePayload: (payload: MobilePaletteDragPayload, cell?: { col: number; row: number }) => Promise<void>;
    uploadFiles: (files: FileList, cell?: { col: number; row: number }) => Promise<void>;
    setDefaultPreset: (presetId: string | undefined) => void;
  } | null>(null);

  const registerActions = useCallback(
    (
      actions: {
        placePayload: (payload: MobilePaletteDragPayload, cell?: { col: number; row: number }) => Promise<void>;
        uploadFiles: (files: FileList, cell?: { col: number; row: number }) => Promise<void>;
        setDefaultPreset: (presetId: string | undefined) => void;
      } | null
    ) => {
      boardActionsRef.current = actions;
    },
    []
  );

  useEffect(() => {
    return subscribePaletteDrag((d) => setActiveDrag(d));
  }, []);

  const username = profile?.username || '';
  const publicItems = useMemo(() => items.filter((i) => !i.isTrashed && i.isPublic), [items]);

  const resolvedLayout = useMemo(
    () => resolveMobileLayout(profile, items, false),
    [profile, items]
  );

  const pinnedItemIds = useMemo(() => {
    const set = new Set<string>();
    for (const b of resolvedLayout.blocks) {
      if (b.kind === 'item' && b.itemId) set.add(b.itemId);
    }
    return set;
  }, [resolvedLayout]);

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
            <IconEdit size={13} />
            <span>Edit Board</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={previewAsVisitor}
            className={`${styles.modeBtn} ${previewAsVisitor ? styles.modeBtnActive : ''}`}
            onClick={() => setPreviewAsVisitor(true)}
          >
            <IconEye size={13} />
            <span>Visitor View</span>
          </button>
        </div>

        <span className={styles.toolbarTip}>
          {previewAsVisitor
            ? 'Live public phone preview'
            : 'Drag files onto any grid cell · Drag corners to resize'}
        </span>

        {username && (
          <button type="button" className={styles.copyBtn} onClick={handleCopyLink}>
            {copied ? 'Copied!' : `Copy /@${username}`}
          </button>
        )}
      </div>

      <div className={styles.workspace}>
        {!previewAsVisitor && (
          <MobileFilesPalette
            mode="sidebar"
            items={items}
            pinnedItemIds={pinnedItemIds}
            presets={resolvedLayout.presets}
            defaultPresetId={resolvedLayout.defaultPresetId}
            onSelectDefaultPreset={(id) => boardActionsRef.current?.setDefaultPreset(id)}
            onQuickAddPayload={(payload) => {
              void boardActionsRef.current?.placePayload(payload);
            }}
            onUploadFiles={async (files) => {
              await boardActionsRef.current?.uploadFiles(files);
            }}
          />
        )}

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
                onRegisterBoardActions={registerActions}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Portal drag ghost so dragged files glide cleanly across window & phone bezel */}
      {activeDrag &&
        createPortal(
          <div
            className={styles.dragGhost}
            style={{ left: activeDrag.clientX, top: activeDrag.clientY }}
            aria-hidden="true"
          >
            {activeDrag.payload.kind === 'sticker' ? (
              <img src={activeDrag.payload.previewUrl} alt="" className={styles.dragGhostSticker} />
            ) : (
              <>
                {activeDrag.payload.kind === 'item' && activeDrag.payload.thumbSrc && (
                  <img src={activeDrag.payload.thumbSrc} alt="" className={styles.dragGhostThumb} />
                )}
                <span>{activeDrag.payload.label}</span>
              </>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
