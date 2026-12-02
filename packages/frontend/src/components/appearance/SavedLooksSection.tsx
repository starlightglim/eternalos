/**
 * SavedLooksSection — "My Saved Looks" personal wardrobe + 1-click Full-Room Templates.
 */

import { useState } from 'react';
import {
  loadSavedLooks,
  saveLookSnapshot,
  deleteSavedLook,
  ROOM_TEMPLATES,
  type SavedLook,
  type RoomTemplate,
} from '../../utils/savedLooks';
import type { CustomAppearance } from '../../stores/appearanceStore';
import styles from './IconsSettings.module.css';

interface SavedLooksSectionProps {
  appearance: CustomAppearance;
  wallpaper: string;
  wallpaperMode: 'cover' | 'tile' | 'center';
  onApplyLook: (appearance: CustomAppearance, wallpaper?: string, wallpaperMode?: 'cover' | 'tile' | 'center') => void;
  onFeedback: (msg: string) => void;
}

export function SavedLooksSection({
  appearance,
  wallpaper,
  wallpaperMode,
  onApplyLook,
  onFeedback,
}: SavedLooksSectionProps) {
  const [looks, setLooks] = useState<SavedLook[]>(() => loadSavedLooks());
  const [draftName, setDraftName] = useState('');
  const [showSaveInput, setShowSaveInput] = useState(false);

  const handleSaveLook = () => {
    const label = draftName.trim() || `Look ${looks.length + 1}`;
    const updated = saveLookSnapshot(label, appearance, wallpaper, wallpaperMode);
    setLooks(updated);
    setDraftName('');
    setShowSaveInput(false);
    onFeedback(`Saved "${label}" to My Looks.`);
  };

  const handleDelete = (id: string, name: string) => {
    setLooks(deleteSavedLook(id));
    onFeedback(`Removed "${name}" from My Looks.`);
  };

  const applyRoom = (room: RoomTemplate) => {
    onApplyLook(room.appearance, room.wallpaper, 'cover');
    onFeedback(`Loaded "${room.name}" room setup.`);
  };

  return (
    <div className={styles.stack}>
      {/* Personal Saved Looks Wardrobe */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>My Saved Looks ({looks.length})</span>
          {!showSaveInput ? (
            <button
              type="button"
              className={styles.swatchBtn}
              onClick={() => setShowSaveInput(true)}
            >
              <span className={styles.autoLabel}>+ Save Current Look</span>
            </button>
          ) : (
            <button
              type="button"
              className={styles.swatchBtn}
              onClick={() => setShowSaveInput(false)}
            >
              <span className={styles.autoLabel}>Cancel</span>
            </button>
          )}
        </div>

        {showSaveInput && (
          <div className={styles.tintRow}>
            <input
              type="text"
              className={styles.textInput}
              style={{ flex: 1, minWidth: 140, height: 28 }}
              value={draftName}
              maxLength={32}
              placeholder="e.g. Night Study, Scrapbook…"
              autoFocus
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveLook();
                if (e.key === 'Escape') setShowSaveInput(false);
              }}
            />
            <button
              type="button"
              className={`${styles.swatchBtn} ${styles.swatchBtnActive}`}
              onClick={handleSaveLook}
            >
              <span className={styles.autoLabel}>Save Slot</span>
            </button>
          </div>
        )}

        {looks.length === 0 ? (
          <div className={styles.hint}>
            Snapshot your current theme, wallpaper, stickers &amp; effects so you can switch styles anytime in 1 click.
          </div>
        ) : (
          <div className={styles.tintRow}>
            {looks.map((look) => (
              <div
                key={look.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '2px 4px 2px 6px',
                  borderRadius: 999,
                  border: '1px solid color-mix(in srgb, var(--control-border, var(--border)) 50%, transparent)',
                  background: 'var(--surface, var(--white))',
                }}
              >
                <button
                  type="button"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    border: 'none',
                    background: 'transparent',
                    color: 'inherit',
                    cursor: 'pointer',
                    padding: '2px 2px',
                    fontSize: 10.5,
                    fontWeight: 600,
                  }}
                  onClick={() => {
                    onApplyLook(look.appearance, look.wallpaper, look.wallpaperMode);
                    onFeedback(`Switched to "${look.name}".`);
                  }}
                >
                  <span style={{ display: 'inline-flex', gap: 2 }}>
                    <span className={styles.swatchDot} style={{ width: 9, height: 9, background: look.preview.desktop }} />
                    <span className={styles.swatchDot} style={{ width: 9, height: 9, background: look.preview.accent }} />
                  </span>
                  <span>{look.name}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${look.name}`}
                  title={`Remove ${look.name}`}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-muted, var(--shadow))',
                    cursor: 'pointer',
                    padding: '0 3px',
                    fontSize: 10,
                  }}
                  onClick={() => handleDelete(look.id, look.name)}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 1-Click Full-Room Templates */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>1-Click Room Setups</span>
          <span className={styles.cardMeta}>Theme + wallpaper + bar + dock + effects</span>
        </div>
        <div className={styles.highlightGrid}>
          {ROOM_TEMPLATES.map((room) => (
            <button
              key={room.id}
              type="button"
              className={styles.highlightBtn}
              onClick={() => applyRoom(room)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <span style={{ display: 'inline-flex', gap: 2 }}>
                  <span className={styles.swatchDot} style={{ width: 8, height: 8, background: room.preview.desktop }} />
                  <span className={styles.swatchDot} style={{ width: 8, height: 8, background: room.preview.titleBar }} />
                  <span className={styles.swatchDot} style={{ width: 8, height: 8, background: room.preview.accent }} />
                </span>
                <span className={styles.highlightTitle}>{room.name}</span>
              </div>
              <span className={styles.highlightHint}>{room.tagline}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
