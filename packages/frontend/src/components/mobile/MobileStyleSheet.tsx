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
  onUpdateLayoutStyle: (patch: Partial<Pick<MobileLayoutConfig, 'themeStyle' | 'gap'>>) => void;
  onApplyThemePreset: (preset: ThemePreset) => Promise<void>;
  onUploadWallpaper: (file: File) => Promise<void>;
  onResetAutoLayout: () => void;
  onOpenFullAppearance: () => void;
  onClose: () => void;
}

export function MobileStyleSheet({
  layout,
  onUpdateLayoutStyle,
  onApplyThemePreset,
  onUploadWallpaper,
  onResetAutoLayout,
  onOpenFullAppearance,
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
            <span className={styles.label}>Mobile Card Style</span>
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
