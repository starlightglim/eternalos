/**
 * MobileBlockEditorSheet — Compact inspector for customizing a mobile board
 * block (saved style presets, per-block Fill/Text/Border/Accent colors, size,
 * shape, frame style, tilt, caption, visibility) or a freeform sticker overlay.
 */

import { useState } from 'react';
import type {
  DesktopItem,
  MobileBlockPreset,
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
  linkedItem?: DesktopItem;
  sticker?: MobileStickerOverlay;
  presets?: MobileBlockPreset[];
  defaultPresetId?: string;
  onUpdateBlock?: (patch: Partial<MobileLayoutBlock>) => void;
  onRemoveBlock?: () => void;
  onToggleItemPublic?: (item: DesktopItem) => void;
  onSavePreset?: (name: string, block: MobileLayoutBlock, setAsDefault: boolean) => void;
  onApplyPreset?: (preset: MobileBlockPreset) => void;
  onDeletePreset?: (presetId: string) => void;
  onSetDefaultPreset?: (presetId: string | undefined) => void;
  onUpdateSticker?: (patch: Partial<MobileStickerOverlay>) => void;
  onRemoveSticker?: () => void;
  onClose: () => void;
}

type ColorSlot = 'bgColor' | 'textColor' | 'borderColor' | 'accentColor';

const COLOR_SLOTS: ReadonlyArray<{ key: ColorSlot; label: string; allowTransparent?: boolean }> = [
  { key: 'bgColor', label: 'Fill', allowTransparent: true },
  { key: 'textColor', label: 'Text' },
  { key: 'borderColor', label: 'Border', allowTransparent: true },
  { key: 'accentColor', label: 'Accent' },
];

const QUICK_SWATCHES: readonly string[] = [
  '#ffffff',
  '#fffaf0',
  '#111318',
  '#ffd6e8',
  '#e0f2fe',
  '#dcfce7',
  '#fef3c7',
  '#ede9fe',
  '#f43f5e',
  '#2563eb',
  '#10b981',
  '#f59e0b',
];

function toHexForInput(color?: string): string {
  if (color && /^#[0-9a-fA-F]{6}$/.test(color)) return color;
  return '#ff6b9d';
}

export function MobileBlockEditorSheet({
  block,
  linkedItem,
  sticker,
  presets = [],
  defaultPresetId,
  onUpdateBlock,
  onRemoveBlock,
  onToggleItemPublic,
  onSavePreset,
  onApplyPreset,
  onDeletePreset,
  onSetDefaultPreset,
  onUpdateSticker,
  onRemoveSticker,
  onClose,
}: MobileBlockEditorSheetProps) {
  const [activeColorSlot, setActiveColorSlot] = useState<ColorSlot>('bgColor');
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [makeDefault, setMakeDefault] = useState(true);

  if (sticker && onUpdateSticker && onRemoveSticker) {
    return (
      <div className={styles.backdrop} onClick={onClose} data-theme-immune="true">
        <div
          className={styles.sheet}
          role="dialog"
          aria-modal="true"
          aria-label="Edit Sticker"
          onClick={(e) => e.stopPropagation()}
        >
          <div className={styles.handle} aria-hidden="true" />
          <header className={styles.header}>
            <span className={styles.title}>Edit Sticker</span>
            <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">
              ×
            </button>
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

  const activeSlotMeta = COLOR_SLOTS.find((s) => s.key === activeColorSlot) ?? COLOR_SLOTS[0];
  const activeColorVal = block[activeColorSlot];

  const handleConfirmSavePreset = () => {
    if (!onSavePreset) return;
    const name = presetName.trim() || `Preset ${presets.length + 1}`;
    onSavePreset(name, block, makeDefault);
    setPresetName('');
    setSavingPreset(false);
  };

  return (
    <div className={styles.backdrop} onClick={onClose} data-theme-immune="true">
      <div
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-label="Edit Block"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.handle} aria-hidden="true" />
        <header className={styles.header}>
          <span className={styles.title}>
            Customize {linkedItem?.name || (block.kind === 'music-deck' ? 'Music Module' : 'Block')}
          </span>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className={styles.body}>
          {/* Saved Style Presets */}
          {onSavePreset && (
            <div className={styles.section}>
              <div className={styles.labelRow}>
                <span className={styles.label}>Saved Presets</span>
                {!savingPreset && (
                  <button
                    type="button"
                    className={styles.inlineLinkBtn}
                    onClick={() => setSavingPreset(true)}
                  >
                    + Save Current
                  </button>
                )}
              </div>

              {savingPreset && (
                <div className={styles.presetSaveBox}>
                  <input
                    type="text"
                    className={styles.input}
                    maxLength={40}
                    autoFocus
                    placeholder="Preset name (e.g. Pink Polaroid)…"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleConfirmSavePreset();
                    }}
                  />
                  <div className={styles.presetSaveFooter}>
                    <label className={styles.checkLabel}>
                      <input
                        type="checkbox"
                        checked={makeDefault}
                        onChange={(e) => setMakeDefault(e.target.checked)}
                      />
                      <span>Auto-apply to new blocks</span>
                    </label>
                    <div className={styles.presetSaveBtns}>
                      <button
                        type="button"
                        className={styles.miniBtn}
                        onClick={() => setSavingPreset(false)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className={styles.miniBtnPrimary}
                        onClick={handleConfirmSavePreset}
                      >
                        Save
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {presets.length > 0 ? (
                <div className={styles.presetChipList}>
                  {presets.map((p) => {
                    const isDef = defaultPresetId === p.id;
                    return (
                      <div key={p.id} className={`${styles.presetChip} ${isDef ? styles.presetChipDefault : ''}`}>
                        <button
                          type="button"
                          className={styles.presetApplyBtn}
                          onClick={() => onApplyPreset?.(p)}
                          title={`Apply "${p.name}" to this block`}
                        >
                          <span
                            className={styles.presetDot}
                            style={{
                              background: p.bgColor || '#f1f5f9',
                              borderColor: p.borderColor || p.accentColor || '#64748b',
                            }}
                          />
                          <span className={styles.presetChipName}>{p.name}</span>
                        </button>
                        {onSetDefaultPreset && (
                          <button
                            type="button"
                            className={`${styles.presetIconBtn} ${isDef ? styles.presetStarOn : ''}`}
                            title={isDef ? 'Default for new blocks (click to turn off)' : 'Use automatically for new blocks'}
                            aria-label={isDef ? `Unset ${p.name} as default` : `Set ${p.name} as default for new blocks`}
                            onClick={() => onSetDefaultPreset(isDef ? undefined : p.id)}
                          >
                            ★
                          </button>
                        )}
                        {onDeletePreset && (
                          <button
                            type="button"
                            className={styles.presetIconBtn}
                            title={`Delete ${p.name}`}
                            aria-label={`Delete preset ${p.name}`}
                            onClick={() => onDeletePreset(p.id)}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                !savingPreset && (
                  <p className={styles.mutedHint}>
                    Save any color, shape &amp; style combo as a preset to reuse or auto-apply to new items.
                  </p>
                )
              )}
            </div>
          )}

          {/* Colors (Fill / Text / Border / Accent) */}
          <div className={styles.section}>
            <div className={styles.labelRow}>
              <span className={styles.label}>Colors</span>
              {activeColorVal && (
                <button
                  type="button"
                  className={styles.inlineLinkBtn}
                  onClick={() => onUpdateBlock({ [activeColorSlot]: undefined })}
                >
                  Reset {activeSlotMeta.label}
                </button>
              )}
            </div>

            <div className={styles.colorTabs}>
              {COLOR_SLOTS.map((slot) => {
                const val = block[slot.key];
                const active = activeColorSlot === slot.key;
                return (
                  <button
                    key={slot.key}
                    type="button"
                    className={`${styles.colorTabBtn} ${active ? styles.colorTabBtnActive : ''}`}
                    onClick={() => setActiveColorSlot(slot.key)}
                  >
                    <span
                      className={styles.colorMiniSwatch}
                      style={{
                        background:
                          val === 'transparent'
                            ? 'repeating-conic-gradient(#cbd5e1 0% 25%, #fff 0% 50%) 50% / 8px 8px'
                            : val || 'linear-gradient(135deg, #e2e8f0 50%, #94a3b8 50%)',
                      }}
                    />
                    <span>{slot.label}</span>
                  </button>
                );
              })}
            </div>

            <div className={styles.swatchRow}>
              <label className={styles.colorPickerBtn} title={`Pick custom ${activeSlotMeta.label.toLowerCase()} color`}>
                <input
                  type="color"
                  className={styles.nativeColorInput}
                  value={toHexForInput(activeColorVal)}
                  onChange={(e) => onUpdateBlock({ [activeColorSlot]: e.target.value })}
                  aria-label={`Custom ${activeSlotMeta.label} color`}
                />
                <span className={styles.colorWheelIcon} aria-hidden="true" />
              </label>

              {activeSlotMeta.allowTransparent && (
                <button
                  type="button"
                  className={`${styles.swatchBtn} ${styles.swatchTransparent} ${activeColorVal === 'transparent' ? styles.swatchActive : ''}`}
                  title="Transparent / None"
                  aria-label="Transparent"
                  onClick={() => onUpdateBlock({ [activeColorSlot]: 'transparent' })}
                />
              )}

              {QUICK_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`${styles.swatchBtn} ${activeColorVal?.toLowerCase() === hex ? styles.swatchActive : ''}`}
                  style={{ background: hex }}
                  title={hex}
                  aria-label={`Set ${activeSlotMeta.label} to ${hex}`}
                  onClick={() => onUpdateBlock({ [activeColorSlot]: hex })}
                />
              ))}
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

          {/* Size */}
          <div className={styles.section}>
            <span className={styles.label}>Size (or drag corner on grid)</span>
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
              placeholder={
                block.kind === 'status' ? 'Write a short status or mood…' : 'Leave blank to use item name'
              }
            />
          </div>

          {/* Visibility toggle (only when linked to a desktop item) */}
          {linkedItem && onToggleItemPublic && (
            <div className={styles.actionRow}>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => onToggleItemPublic(linkedItem)}
              >
                {linkedItem.isPublic
                  ? 'Visible to Visitors (Public ✓)'
                  : 'Hidden from Visitors (Make Public)'}
              </button>
            </div>
          )}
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
