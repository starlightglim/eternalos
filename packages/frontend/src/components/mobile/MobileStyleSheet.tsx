/**
 * MobileStyleSheet — Mobile-first theme, card style, grid density & wallpaper picker.
 */

import { useRef, useState } from 'react';
import type { MobileBlockStyle, MobileLayoutConfig } from '../../types';
import { THEME_PRESETS, type ThemePreset } from '../../utils/onboardingPresets';
import { MOBILE_STYLE_OPTIONS } from './mobileLayout';
import styles from './MobileSheets.module.css';

interface MobileStyleSheetProps {
  layout: MobileLayoutConfig;
  canvasColor?: string;
  onChangeCanvasColor: (hex: string) => void;
  onUpdateLayoutStyle: (patch: Partial<Pick<MobileLayoutConfig, 'themeStyle' | 'gap'>>) => void;
  onApplyStyleToAll?: (style: MobileBlockStyle) => void;
  onApplyThemePreset: (preset: ThemePreset) => Promise<void>;
  onUploadWallpaper: (file: File) => Promise<void>;
  onResetAutoLayout: () => void;
  onOpenFullAppearance: () => void;
  onOpenStoryCard?: () => void;
  onOpenBazaar?: () => void;
  onClose: () => void;
}

const CANVAS_SWATCHES: readonly string[] = [
  '#6699cc',
  '#c0c0c0',
  '#1a1a2e',
  '#0f172a',
  '#ffe4f1',
  '#f5efe6',
  '#d8f3dc',
  '#dbeafe',
  '#2d1b69',
  '#3d1c2e',
];

export function MobileStyleSheet({
  layout,
  canvasColor,
  onChangeCanvasColor,
  onUpdateLayoutStyle,
  onApplyStyleToAll,
  onApplyThemePreset,
  onUploadWallpaper,
  onResetAutoLayout,
  onOpenFullAppearance,
  onOpenStoryCard,
  onOpenBazaar,
  onClose,
}: MobileStyleSheetProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wallRef = useRef<HTMLInputElement>(null);

  const curStyle: MobileBlockStyle = layout.themeStyle || 'inherit';
  const curGap = layout.gap || 'normal';

  const handleWall = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await onUploadWallpaper(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallpaper upload failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.backdrop} onClick={onClose} data-theme-immune="true">
      <div className={styles.sheet} role="dialog" aria-modal="true" aria-label="Mobile Style" onClick={(e) => e.stopPropagation()}>
        <div className={styles.handle} aria-hidden="true" />
        <header className={styles.header}>
          <span className={styles.title}>Mobile Look &amp; Theme</span>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">×</button>
        </header>

        <div className={styles.body}>
          {error && <div className={styles.errorBox} role="alert">{error}</div>}

          <div className={styles.section}>
            <div className={styles.labelRow}>
              <span className={styles.label}>Mobile Card Style</span>
              {onApplyStyleToAll && (
                <button
                  type="button"
                  className={styles.inlineLinkBtn}
                  onClick={() => onApplyStyleToAll(curStyle)}
                >
                  Apply to All Blocks
                </button>
              )}
            </div>
            <div className={styles.pillRow}>
              {MOBILE_STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`${styles.pillBtn} ${curStyle === opt.id ? styles.pillBtnActive : ''}`}
                  onClick={() => onUpdateLayoutStyle({ themeStyle: opt.id })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.section}>
            <span className={styles.label}>Grid Spacing</span>
            <div className={styles.pillRow}>
              {(['tight', 'normal', 'airy'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`${styles.pillBtn} ${curGap === g ? styles.pillBtnActive : ''}`}
                  onClick={() => onUpdateLayoutStyle({ gap: g })}
                >
                  {g === 'tight' ? 'Tight' : g === 'normal' ? 'Balanced' : 'Airy'}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.section}>
            <span className={styles.label}>Canvas Background Color</span>
            <div className={styles.swatchRow}>
              <label className={styles.colorPickerBtn} title="Pick any canvas color">
                <input
                  type="color"
                  className={styles.nativeColorInput}
                  value={canvasColor && /^#[0-9a-fA-F]{6}$/.test(canvasColor) ? canvasColor : '#6699cc'}
                  onChange={(e) => onChangeCanvasColor(e.target.value)}
                  aria-label="Custom canvas background color"
                />
                <span className={styles.colorWheelIcon} aria-hidden="true" />
              </label>
              {CANVAS_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`${styles.swatchBtn} ${canvasColor?.toLowerCase() === hex ? styles.swatchActive : ''}`}
                  style={{ background: hex }}
                  title={hex}
                  aria-label={`Set canvas color to ${hex}`}
                  onClick={() => onChangeCanvasColor(hex)}
                />
              ))}
            </div>
          </div>

          <div className={styles.section}>
            <div className={styles.labelRow}>
              <span className={styles.label}>Wallpaper &amp; Theme Presets</span>
              <input ref={wallRef} type="file" accept="image/*" className={styles.hiddenInput} onChange={handleWall} />
              <button
                type="button"
                className={styles.pillBtn}
                disabled={busy}
                onClick={() => wallRef.current?.click()}
              >
                {busy ? 'Uploading…' : '+ Wallpaper'}
              </button>
            </div>
            <div className={styles.themeGrid}>
              {THEME_PRESETS.slice(0, 10).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={styles.themeCard}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError(null);
                    try {
                      await onApplyThemePreset(preset);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Could not apply theme.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <div className={styles.themeSwatch} style={{ background: preset.preview.desktop }}>
                    <div className={styles.themeSwatchWin} style={{ background: preset.preview.window }} />
                  </div>
                  <span className={styles.themeName}>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>

          {(onOpenStoryCard || onOpenBazaar) && (
            <div className={styles.actionRow}>
              {onOpenStoryCard && (
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => {
                    onClose();
                    onOpenStoryCard();
                  }}
                >
                  Save 9:16 Story Card
                </button>
              )}
              {onOpenBazaar && (
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => {
                    onClose();
                    onOpenBazaar();
                  }}
                >
                  Publish to Bazaar
                </button>
              )}
            </div>
          )}

          <div className={styles.actionRow}>
            <button type="button" className={styles.secondaryBtn} onClick={onOpenFullAppearance}>
              Full Appearance…
            </button>
            <button
              type="button"
              className={styles.dangerBtn}
              onClick={() => {
                onResetAutoLayout();
                onClose();
              }}
            >
              Reset Auto-Layout
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
