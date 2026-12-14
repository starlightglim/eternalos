/**
 * MobileBlockEditorSheet — One-thumb inspector for customizing a mobile board
 * block (size, shape, frame style, tilt, caption, order, visibility) or a
 * freeform sticker overlay (position, size, rotation).
 */

import type {
  DesktopItem,
  MobileLayoutBlock,
  MobileStickerOverlay,
} from '../../types';
import {
  MOBILE_SHAPE_OPTIONS,
  MOBILE_SIZE_PRESETS,
  MOBILE_STYLE_OPTIONS,
} from './mobileLayout';
import styles from './MobileSheets.module.css';

interface MobileBlockEditorSheetProps {
  block?: MobileLayoutBlock;
  blockIndex?: number;
  totalBlocks?: number;
  linkedItem?: DesktopItem;
  sticker?: MobileStickerOverlay;
  onUpdateBlock?: (patch: Partial<MobileLayoutBlock>) => void;
  onMoveBlock?: (delta: number) => void;
  onRemoveBlock?: () => void;
  onToggleItemPublic?: (item: DesktopItem) => void;
  onUpdateSticker?: (patch: Partial<MobileStickerOverlay>) => void;
  onRemoveSticker?: () => void;
  onClose: () => void;
}

export function MobileBlockEditorSheet({
  block,
  blockIndex = 0,
  totalBlocks = 1,
  linkedItem,
  sticker,
  onUpdateBlock,
  onMoveBlock,
  onRemoveBlock,
  onToggleItemPublic,
  onUpdateSticker,
  onRemoveSticker,
  onClose,
}: MobileBlockEditorSheetProps) {
  if (sticker && onUpdateSticker && onRemoveSticker) {
    return (
      <div className={styles.backdrop} onClick={onClose} data-theme-immune="true">
        <div className={styles.sheet} role="dialog" aria-modal="true" aria-label="Edit Sticker" onClick={(e) => e.stopPropagation()}>
          <div className={styles.handle} aria-hidden="true" />
          <header className={styles.header}>
            <span className={styles.title}>Edit Sticker</span>
            <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">×</button>
          </header>
          <div className={styles.body}>
            <div className={styles.section}>
              <div className={styles.labelRow}>
                <span className={styles.label}>Horizontal (X)</span>
                <span className={styles.valueBadge}>{Math.round(sticker.x)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={sticker.x}
                onChange={(e) => onUpdateSticker({ x: Number(e.target.value) })}
                className={styles.range}
              />
            </div>

            <div className={styles.section}>
              <div className={styles.labelRow}>
                <span className={styles.label}>Vertical (Y)</span>
                <span className={styles.valueBadge}>{Math.round(sticker.y)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={sticker.y}
                onChange={(e) => onUpdateSticker({ y: Number(e.target.value) })}
                className={styles.range}
              />
            </div>

            <div className={styles.section}>
              <div className={styles.labelRow}>
                <span className={styles.label}>Size</span>
                <span className={styles.valueBadge}>{sticker.size}px</span>
              </div>
              <input
                type="range"
                min={36}
                max={130}
                value={sticker.size}
                onChange={(e) => onUpdateSticker({ size: Number(e.target.value) })}
                className={styles.range}
              />
            </div>

            <div className={styles.section}>
              <div className={styles.labelRow}>
                <span className={styles.label}>Rotation</span>
                <span className={styles.valueBadge}>{sticker.rotation}°</span>
              </div>
              <input
                type="range"
                min={-45}
                max={45}
                value={sticker.rotation}
                onChange={(e) => onUpdateSticker({ rotation: Number(e.target.value) })}
                className={styles.range}
              />
            </div>

          </div>
          <footer className={styles.footer}>
            <button type="button" className={styles.dangerBtn} onClick={onRemoveSticker}>
              Remove Sticker
            </button>
            <button type="button" className={styles.primaryBtn} onClick={onClose}>
              Done
            </button>
          </footer>
        </div>
      </div>
    );
  }

  if (!block || !onUpdateBlock || !onRemoveBlock) return null;

  return (
    <div className={styles.backdrop} onClick={onClose} data-theme-immune="true">
      <div className={styles.sheet} role="dialog" aria-modal="true" aria-label="Edit Block" onClick={(e) => e.stopPropagation()}>
        <div className={styles.handle} aria-hidden="true" />
        <header className={styles.header}>
          <span className={styles.title}>
            Customize {linkedItem?.name || (block.kind === 'music-deck' ? 'Music Module' : 'Block')}
          </span>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">×</button>
        </header>

        <div className={styles.body}>
          {/* Size */}
          <div className={styles.section}>
            <span className={styles.label}>Size (4-column grid)</span>
            <div className={styles.pillRow}>
              {MOBILE_SIZE_PRESETS.map((p) => {
                const active = block.colSpan === p.colSpan && block.rowSpan === p.rowSpan;
                return (
                  <button
                    key={p.label}
                    type="button"
                    className={`${styles.pillBtn} ${active ? styles.pillBtnActive : ''}`}
                    onClick={() => onUpdateBlock({ colSpan: p.colSpan, rowSpan: p.rowSpan })}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Shape */}
          <div className={styles.section}>
            <span className={styles.label}>Shape</span>
            <div className={styles.pillRow}>
              {MOBILE_SHAPE_OPTIONS.map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  className={`${styles.pillBtn} ${block.shape === sh.id ? styles.pillBtnActive : ''}`}
                  onClick={() => onUpdateBlock({ shape: sh.id })}
                >
                  {sh.label}
                </button>
              ))}
            </div>
          </div>

          {/* Frame Style */}
          <div className={styles.section}>
            <span className={styles.label}>Frame Style</span>
            <div className={styles.pillRow}>
              {MOBILE_STYLE_OPTIONS.map((st) => {
                const cur = block.frameStyle || 'inherit';
                return (
                  <button
                    key={st.id}
                    type="button"
                    className={`${styles.pillBtn} ${cur === st.id ? styles.pillBtnActive : ''}`}
                    onClick={() => onUpdateBlock({ frameStyle: st.id })}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrapbook Tilt */}
          <div className={styles.section}>
            <div className={styles.labelRow}>
              <span className={styles.label}>Scrapbook Tilt</span>
              <span className={styles.valueBadge}>{block.tilt ?? 0}°</span>
            </div>
            <input
              type="range"
              min={-6}
              max={6}
              step={1}
              value={block.tilt ?? 0}
              onChange={(e) => onUpdateBlock({ tilt: Number(e.target.value) })}
              className={styles.range}
            />
          </div>

          {/* Caption / Status Text */}
          <div className={styles.section}>
            <span className={styles.label}>
              {block.kind === 'status' ? 'Status / Note Text' : 'Custom Caption (optional)'}
            </span>
            <input
              type="text"
              className={styles.input}
              maxLength={160}
              value={block.caption ?? ''}
              onChange={(e) => onUpdateBlock({ caption: e.target.value })}
              placeholder={block.kind === 'status' ? 'Write a short status or mood…' : 'Leave blank to use item name'}
            />
          </div>

          {/* Order & Visibility */}
          <div className={styles.actionRow}>
            {onMoveBlock && (
              <>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={blockIndex <= 0}
                  onClick={() => onMoveBlock(-1)}
                >
                  ← Earlier
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={blockIndex >= totalBlocks - 1}
                  onClick={() => onMoveBlock(1)}
                >
                  Later →
                </button>
              </>
            )}
            {linkedItem && onToggleItemPublic && (
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => onToggleItemPublic(linkedItem)}
              >
                {linkedItem.isPublic ? 'Public ✓' : 'Private (Make Public)'}
              </button>
            )}
          </div>
        </div>

        <footer className={styles.footer}>
          <button type="button" className={styles.dangerBtn} onClick={onRemoveBlock}>
            Remove from Board
          </button>
          <button type="button" className={styles.primaryBtn} onClick={onClose}>
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}
