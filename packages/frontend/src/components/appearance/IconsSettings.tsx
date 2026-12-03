/**
 * IconsSettings — Appearance → Icons tab
 *
 * Lets users customize their entire desktop's icon aesthetic live:
 *  - Icon pack (Tinted Duo, Studio Line, Crisp Pixel, Frosted Glass)
 *  - Custom icon tint (or auto-harmonize with theme accent)
 *  - Selection highlight style (Subtle Tint, Label Only, Crisp Outline, Soft Glow, None)
 *  - Icon size & label size sliders
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { useAppearanceStore, buildTokenUpdate } from '../../stores/appearanceStore';
import { isApiConfigured, uploadCSSAsset, getCSSAssetUrl } from '../../services/api';
import { getBuiltinStickerDataUrl } from '../../utils/decorativeFrames';
import {
  FolderIcon,
  TextFileIcon,
  AudioFileIcon,
  WidgetIcon,
} from '../icons/PixelIcons';
import { ICON_PACKS, resolveIconPack, type IconPackId } from '../icons/iconPack';
import {
  DEFAULT_ICON_SLOTS,
  getDefaultTypeIconValue,
  renderBuiltinTypeFallbackIcon,
  renderDefaultTypeIconValue,
  type DefaultIconItemType,
} from '../icons/defaultTypeIcons';
import styles from './IconsSettings.module.css';

const HIGHLIGHT_OPTIONS = [
  { id: 'subtle', label: 'Subtle Tint', hint: 'Soft backing + tight pill' },
  { id: 'label', label: 'Label Only', hint: 'Icon stays untouched' },
  { id: 'outline', label: 'Crisp Outline', hint: 'Thin 1px frame' },
  { id: 'glow', label: 'Soft Glow', hint: 'Gentle accent halo' },
  { id: 'none', label: 'None', hint: 'No visual highlight' },
] as const;

const TINT_SWATCHES = [
  { label: 'Auto (Theme Accent)', value: '' },
  { label: 'Periwinkle', value: '#7aa2f7' },
  { label: 'Cobalt', value: '#3b82f6' },
  { label: 'Sage', value: '#5ea882' },
  { label: 'Amber', value: '#d99b43' },
  { label: 'Rose', value: '#d96b8a' },
  { label: 'Violet', value: '#9d7cd8' },
  { label: 'Cyan', value: '#38bdf8' },
  { label: 'Slate', value: '#94a3b8' },
];

const LABEL_SHADOW_PRESETS = [
  { label: 'None', value: 'none' },
  { label: 'Soft Dark', value: '0 1px 3px rgba(0,0,0,0.8)' },
  { label: 'Crisp Light', value: '0 1px 2px rgba(255,255,255,0.9)' },
  { label: 'Retro Drop', value: '1px 1px 0 rgba(0,0,0,0.85)' },
] as const;

export function IconsSettings() {
  const appearance = useAppearanceStore((s) => s.appearance);
  const updateAppearance = useAppearanceStore((s) => s.updateAppearance);
  const tokens = useMemo(() => appearance.designTokens ?? {}, [appearance.designTokens]);

  const activePack = resolveIconPack(tokens['icon.pack']);
  const iconTint = typeof tokens['icon.tint'] === 'string' ? tokens['icon.tint'] : '';
  const iconSize = typeof tokens['icon.size'] === 'number' ? tokens['icon.size'] : 40;
  const labelSize = typeof tokens['icon.labelSize'] === 'number' ? tokens['icon.labelSize'] : 11;
  const labelShadow = typeof tokens['icon.labelShadow'] === 'string' ? tokens['icon.labelShadow'] : '';
  const trashEmpty = typeof tokens['icon.trashEmpty'] === 'string' ? tokens['icon.trashEmpty'] : '';
  const trashFull = typeof tokens['icon.trashFull'] === 'string' ? tokens['icon.trashFull'] : '';
  const trashEmptyRef = useRef<HTMLInputElement>(null);
  const trashFullRef = useRef<HTMLInputElement>(null);
  const typeUploadInputRef = useRef<HTMLInputElement>(null);
  const pendingTypeSlotRef = useRef<DefaultIconItemType | null>(null);
  const [trashUploading, setTrashUploading] = useState<'empty' | 'full' | null>(null);
  const [uploadingType, setUploadingType] = useState<DefaultIconItemType | null>(null);
  const [typeUploadError, setTypeUploadError] = useState<string | null>(null);
  const selectedStyle =
    typeof tokens['icon.selectedStyle'] === 'string' &&
    HIGHLIGHT_OPTIONS.some((o) => o.id === tokens['icon.selectedStyle'])
      ? tokens['icon.selectedStyle']
      : 'subtle';

  const setToken = useCallback(
    (path: string, value: string | number) => {
      updateAppearance(buildTokenUpdate(path, value, appearance));
    },
    [appearance, updateAppearance]
  );

  const handlePackSelect = useCallback(
    (packId: IconPackId) => {
      setToken('icon.pack', packId);
    },
    [setToken]
  );

  const handleTrashUpload = useCallback(
    async (slot: 'empty' | 'full', e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || file.size > 500 * 1024) return;
      setTrashUploading(slot);
      try {
        const result = await uploadCSSAsset(file);
        setToken(slot === 'empty' ? 'icon.trashEmpty' : 'icon.trashFull', result.asset.url);
      } catch (err) {
        console.error('Failed to upload custom Trash icon:', err);
      } finally {
        setTrashUploading(null);
      }
    },
    [setToken]
  );

  const handleTypeIconUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      const slot = pendingTypeSlotRef.current;
      e.target.value = '';
      pendingTypeSlotRef.current = null;
      if (!file || !slot) return;
      if (file.size > 500 * 1024) {
        setTypeUploadError('Icons must be under 500KB.');
        return;
      }
      setTypeUploadError(null);
      setUploadingType(slot);
      try {
        const result = await uploadCSSAsset(file);
        setToken(`icon.default.${slot}`, result.asset.url);
      } catch (err) {
        setTypeUploadError(err instanceof Error ? err.message : 'Upload failed');
      } finally {
        setUploadingType(null);
      }
    },
    [setToken]
  );

  const hasAnyCustomTypeIcon = DEFAULT_ICON_SLOTS.some(
    (s) => Boolean(getDefaultTypeIconValue(tokens, s.type))
  );

  const handleResetAllTypeIcons = useCallback(() => {
    const nextTokens = { ...tokens };
    for (const slot of DEFAULT_ICON_SLOTS) {
      delete nextTokens[slot.tokenKey];
    }
    updateAppearance({ designTokens: nextTokens });
  }, [tokens, updateAppearance]);

  const heartBinUrl = getBuiltinStickerDataUrl('builtin:heart-bin', appearance.accentColor, appearance.windowBorderColor);

  return (
    <div className={styles.stack}>
      <div className={styles.intro}>
        <div className={styles.title}>Icons & Selection</div>
        <div className={styles.hint}>
          Switch icon packs, tint icons to match or contrast your theme, and pick how selected items highlight.
        </div>
      </div>

      {/* Icon Pack Picker */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Icon Pack</span>
          <span className={styles.cardMeta}>Applies to desktop, folders & mobile</span>
        </div>
        <div className={styles.packGrid}>
          {ICON_PACKS.map((pack) => {
            const isActive = activePack === pack.id;
            return (
              <button
                key={pack.id}
                type="button"
                className={`${styles.packCard} ${isActive ? styles.packCardActive : ''}`}
                aria-pressed={isActive}
                onClick={() => handlePackSelect(pack.id)}
              >
                <div className={styles.packPreview}>
                  <FolderIcon size={28} pack={pack.id} />
                  <TextFileIcon size={28} pack={pack.id} />
                  <AudioFileIcon size={28} pack={pack.id} />
                  <WidgetIcon size={28} pack={pack.id} />
                </div>
                <div className={styles.packName}>{pack.name}</div>
                <div className={styles.packDesc}>{pack.description}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Default Icons by Item Type */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Default Icons by Type</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className={styles.cardMeta}>Custom PNG/GIF per file type</span>
            {hasAnyCustomTypeIcon && (
              <button
                type="button"
                className={styles.tinyResetBtn}
                onClick={handleResetAllTypeIcons}
              >
                Reset All
              </button>
            )}
          </div>
        </div>
        <input
          ref={typeUploadInputRef}
          type="file"
          accept="image/png,image/gif,image/webp,image/svg+xml"
          style={{ display: 'none' }}
          onChange={(e) => void handleTypeIconUpload(e)}
        />
        {typeUploadError && <div className={styles.errorText}>{typeUploadError}</div>}
        <div className={styles.typeIconGrid}>
          {DEFAULT_ICON_SLOTS.map((slot) => {
            const customVal = getDefaultTypeIconValue(tokens, slot.type);
            const customNode = customVal
              ? renderDefaultTypeIconValue(customVal, 30, slot.label)
              : null;
            const isUploadingThis = uploadingType === slot.type;
            return (
              <div
                key={slot.type}
                className={`${styles.typeIconCard} ${customVal ? styles.typeIconCardCustom : ''}`}
              >
                <div className={styles.typeIconPreview}>
                  {customNode ?? renderBuiltinTypeFallbackIcon(slot.type, 30)}
                </div>
                <div className={styles.typeIconLabel}>{slot.label}</div>
                <div className={styles.typeIconActions}>
                  {isApiConfigured && (
                    <button
                      type="button"
                      className={styles.typeIconBtn}
                      disabled={isUploadingThis}
                      onClick={() => {
                        pendingTypeSlotRef.current = slot.type;
                        typeUploadInputRef.current?.click();
                      }}
                    >
                      {isUploadingThis ? '…' : customVal ? 'Replace' : 'Upload'}
                    </button>
                  )}
                  {customVal && (
                    <button
                      type="button"
                      className={styles.typeIconResetBtn}
                      title={`Reset ${slot.label} icon to pack default`}
                      aria-label={`Reset ${slot.label} default icon`}
                      onClick={() => setToken(slot.tokenKey, '')}
                    >
                      ↺
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Icon Tint */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Icon Tint</span>
          <span className={styles.cardMeta}>
            {iconTint ? iconTint.toUpperCase() : 'Auto (Theme Accent)'}
          </span>
        </div>
        <div className={styles.tintRow}>
          {TINT_SWATCHES.map((swatch) => {
            const isActive = iconTint.toLowerCase() === swatch.value.toLowerCase();
            return (
              <button
                key={swatch.label}
                type="button"
                className={`${styles.swatchBtn} ${isActive ? styles.swatchBtnActive : ''}`}
                title={swatch.label}
                aria-label={swatch.label}
                aria-pressed={isActive}
                onClick={() => setToken('icon.tint', swatch.value)}
              >
                {swatch.value ? (
                  <span className={styles.swatchDot} style={{ backgroundColor: swatch.value }} />
                ) : (
                  <span className={styles.autoLabel}>Auto</span>
                )}
              </button>
            );
          })}
          <label className={styles.customColorLabel} title="Pick custom tint color">
            <input
              type="color"
              className={styles.colorInput}
              value={/^#[0-9a-fA-F]{6}$/.test(iconTint) ? iconTint : '#7aa2f7'}
              onChange={(e) => setToken('icon.tint', e.target.value)}
            />
            <span>Custom</span>
          </label>
        </div>
      </div>

      {/* Selection Highlight Style */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Selection Highlight</span>
          <span className={styles.cardMeta}>How clicked icons appear</span>
        </div>
        <div className={styles.highlightGrid}>
          {HIGHLIGHT_OPTIONS.map((opt) => {
            const isActive = selectedStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                className={`${styles.highlightBtn} ${isActive ? styles.highlightBtnActive : ''}`}
                aria-pressed={isActive}
                onClick={() => setToken('icon.selectedStyle', opt.id)}
              >
                <span className={styles.highlightTitle}>{opt.label}</span>
                <span className={styles.highlightHint}>{opt.hint}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Size & Label Sliders */}
      <div className={styles.card}>
        <div className={styles.sliderRow}>
          <div className={styles.sliderMeta}>
            <span className={styles.cardLabel}>Icon Size</span>
            <span className={styles.cardMeta}>{iconSize}px</span>
          </div>
          <input
            type="range"
            min={24}
            max={64}
            step={2}
            value={iconSize}
            className={styles.slider}
            onChange={(e) => setToken('icon.size', Number(e.target.value))}
          />
        </div>

        <div className={styles.sliderRow}>
          <div className={styles.sliderMeta}>
            <span className={styles.cardLabel}>Label Size</span>
            <span className={styles.cardMeta}>{labelSize}px</span>
          </div>
          <input
            type="range"
            min={9}
            max={14}
            step={1}
            value={labelSize}
            className={styles.slider}
            onChange={(e) => setToken('icon.labelSize', Number(e.target.value))}
          />
        </div>

        <div className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>Icon Label Shadow</span>
          <div className={styles.tintRow}>
            {LABEL_SHADOW_PRESETS.map((preset) => {
              const active =
                preset.value === 'none'
                  ? !labelShadow.trim() || labelShadow.trim() === 'none'
                  : labelShadow.trim() === preset.value;
              return (
                <button
                  key={preset.label}
                  type="button"
                  className={`${styles.swatchBtn} ${active ? styles.swatchBtnActive : ''}`}
                  aria-pressed={active}
                  onClick={() => setToken('icon.labelShadow', preset.value)}
                >
                  <span className={styles.autoLabel}>{preset.label}</span>
                </button>
              );
            })}
            <input
              className={styles.textInput}
              style={{ flex: 1, minWidth: 120, height: 26 }}
              value={labelShadow}
              placeholder="0 1px 3px rgba(0,0,0,0.8)"
              aria-label="Custom icon label shadow"
              onChange={(e) => setToken('icon.labelShadow', e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Custom Trash Icon */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Custom Trash Icon</span>
          <span className={styles.cardMeta}>Built-in or upload your own PNG/GIF</span>
        </div>
        <div className={styles.tintRow}>
          <button
            type="button"
            className={`${styles.swatchBtn} ${!trashEmpty ? styles.swatchBtnActive : ''}`}
            onClick={() => {
              setToken('icon.trashEmpty', '');
              setToken('icon.trashFull', '');
            }}
          >
            <span className={styles.autoLabel}>Default</span>
          </button>
          <button
            type="button"
            className={`${styles.swatchBtn} ${trashEmpty === 'builtin:heart-bin' ? styles.swatchBtnActive : ''}`}
            title="Heart Wastebasket"
            onClick={() => setToken('icon.trashEmpty', 'builtin:heart-bin')}
          >
            {heartBinUrl && <img src={heartBinUrl} alt="" width={18} height={18} style={{ marginRight: 4 }} />}
            <span className={styles.autoLabel}>Heart Bin</span>
          </button>
          {isApiConfigured && (
            <>
              <input ref={trashEmptyRef} type="file" accept="image/png,image/gif,image/webp" style={{ display: 'none' }} onChange={(e) => void handleTrashUpload('empty', e)} />
              <button
                type="button"
                className={`${styles.swatchBtn} ${trashEmpty.startsWith('/api/') ? styles.swatchBtnActive : ''}`}
                disabled={trashUploading === 'empty'}
                onClick={() => trashEmptyRef.current?.click()}
              >
                {trashEmpty.startsWith('/api/') && (
                  <img src={getCSSAssetUrl(trashEmpty)} alt="" width={16} height={16} style={{ objectFit: 'contain', marginRight: 4 }} />
                )}
                <span className={styles.autoLabel}>
                  {trashUploading === 'empty' ? 'Uploading…' : 'Upload Empty'}
                </span>
              </button>
              <input ref={trashFullRef} type="file" accept="image/png,image/gif,image/webp" style={{ display: 'none' }} onChange={(e) => void handleTrashUpload('full', e)} />
              <button
                type="button"
                className={`${styles.swatchBtn} ${trashFull.startsWith('/api/') ? styles.swatchBtnActive : ''}`}
                disabled={trashUploading === 'full'}
                onClick={() => trashFullRef.current?.click()}
              >
                {trashFull.startsWith('/api/') && (
                  <img src={getCSSAssetUrl(trashFull)} alt="" width={16} height={16} style={{ objectFit: 'contain', marginRight: 4 }} />
                )}
                <span className={styles.autoLabel}>
                  {trashUploading === 'full' ? 'Uploading…' : 'Upload Full'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
