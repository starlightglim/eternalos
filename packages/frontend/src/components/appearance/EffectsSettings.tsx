/**
 * EffectsSettings — Full studio controls for all 12 live desktop effects
 * (rendered by EffectsOverlay) plus Desktop Motion feel.
 */

import { useAppearanceStore, buildTokenUpdate } from '../../stores/appearanceStore';
import styles from './IconsSettings.module.css';

interface EffectItem {
  token: string;
  label: string;
  hint: string;
}

const SCREEN_OVERLAYS: EffectItem[] = [
  { token: 'effects.scanlines.enabled', label: 'Scanlines', hint: 'Retro CRT horizontal lines' },
  { token: 'effects.crt.enabled', label: 'CRT Vignette', hint: 'Curved monitor edge glow' },
];

const AMBIENT_PARTICLES: EffectItem[] = [
  { token: 'effects.stars.enabled', label: 'Twinkling Stars', hint: 'Soft blinking starfield' },
  { token: 'effects.fireflies.enabled', label: 'Fireflies', hint: 'Slow drifting glowing orbs' },
  { token: 'effects.snow.enabled', label: 'Snow', hint: 'Gentle drifting snowflakes' },
  { token: 'effects.rain.enabled', label: 'Rain', hint: 'Diagonal falling raindrops' },
  { token: 'effects.matrix.enabled', label: 'Matrix Rain', hint: 'Falling neon glyphs' },
  { token: 'effects.dust.enabled', label: 'Dust Motes', hint: 'Subtle floating specks' },
];

const CURSOR_TRAILS: EffectItem[] = [
  { token: 'effects.sparkleTrail.enabled', label: 'Sparkle Trail', hint: 'Glitter following cursor' },
  { token: 'effects.rainbowTrail.enabled', label: 'Rainbow Trail', hint: 'Color-cycling ribbon' },
  { token: 'effects.ghostTrail.enabled', label: 'Ghost Trail', hint: 'Fading cursor echoes' },
];

const ALL_EFFECT_TOGGLES = [
  ...SCREEN_OVERLAYS,
  ...AMBIENT_PARTICLES,
  ...CURSOR_TRAILS,
];

const EFFECT_COLOR_SWATCHES = [
  { label: 'Pure White', value: '#FFFFFF' },
  { label: 'Sakura Pink', value: '#FF7EB6' },
  { label: 'Sky Cyan', value: '#38BDF8' },
  { label: 'Matrix Green', value: '#34D399' },
  { label: 'Starlight Gold', value: '#FBBF24' },
  { label: 'Lavender', value: '#C084FC' },
  { label: 'Coral', value: '#FB7185' },
];

const MOTION_OPTIONS = [
  { id: 'smooth', label: 'Smooth', hint: '180ms gentle transitions' },
  { id: 'snappy', label: 'Snappy', hint: '90ms crisp response' },
  { id: 'instant', label: 'Instant', hint: '0ms zero-delay retro' },
] as const;

export function EffectsSettings() {
  const appearance = useAppearanceStore((s) => s.appearance);
  const updateAppearance = useAppearanceStore((s) => s.updateAppearance);
  const tokens = appearance.designTokens ?? {};

  const effectColor =
    typeof tokens['effects.color'] === 'string' && /^#[0-9a-fA-F]{6}$/.test(tokens['effects.color'])
      ? tokens['effects.color']
      : '#FFFFFF';
  const motion =
    tokens['desktop.motion'] === 'snappy' || tokens['desktop.motion'] === 'instant'
      ? tokens['desktop.motion']
      : 'smooth';

  const activeCount = ALL_EFFECT_TOGGLES.filter((e) => Boolean(tokens[e.token])).length;

  const setToken = (path: string, value: string | boolean) => {
    updateAppearance(buildTokenUpdate(path, value, appearance));
  };

  const toggleEffect = (path: string) => {
    setToken(path, !tokens[path]);
  };

  const turnOffAll = () => {
    const nextTokens = { ...tokens };
    for (const item of ALL_EFFECT_TOGGLES) {
      nextTokens[item.token] = false;
    }
    updateAppearance({ designTokens: nextTokens });
  };

  const renderGroup = (title: string, meta: string, items: EffectItem[]) => (
    <div className={styles.card}>
      <div className={styles.cardHeader}>
        <span className={styles.cardLabel}>{title}</span>
        <span className={styles.cardMeta}>{meta}</span>
      </div>
      <div className={styles.highlightGrid}>
        {items.map((item) => {
          const active = Boolean(tokens[item.token]);
          return (
            <button
              key={item.token}
              type="button"
              className={`${styles.highlightBtn} ${active ? styles.highlightBtnActive : ''}`}
              aria-pressed={active}
              onClick={() => toggleEffect(item.token)}
            >
              <span className={styles.highlightTitle}>
                {active ? '● ' : ''}
                {item.label}
              </span>
              <span className={styles.highlightHint}>{item.hint}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className={styles.stack}>
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Active Effects ({activeCount})</span>
          {activeCount > 0 ? (
            <button type="button" className={styles.swatchBtn} onClick={turnOffAll}>
              <span className={styles.autoLabel}>Turn Off All</span>
            </button>
          ) : (
            <span className={styles.cardMeta}>Layer any combination live</span>
          )}
        </div>
        <div className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>Effect Tint Color</span>
          <div className={styles.tintRow}>
            {EFFECT_COLOR_SWATCHES.map((swatch) => {
              const active = effectColor.toLowerCase() === swatch.value.toLowerCase();
              return (
                <button
                  key={swatch.value}
                  type="button"
                  className={`${styles.swatchBtn} ${active ? styles.swatchBtnActive : ''}`}
                  title={swatch.label}
                  aria-label={swatch.label}
                  aria-pressed={active}
                  onClick={() => setToken('effects.color', swatch.value)}
                >
                  <span className={styles.swatchDot} style={{ backgroundColor: swatch.value }} />
                </button>
              );
            })}
            <label className={styles.customColorLabel} title="Pick custom effect tint">
              <input
                type="color"
                className={styles.colorInput}
                value={effectColor}
                onChange={(e) => setToken('effects.color', e.target.value)}
              />
              <span>{effectColor.toUpperCase()}</span>
            </label>
          </div>
        </div>
      </div>

      {renderGroup('Screen Overlays', 'Retro CRT & scanline filters', SCREEN_OVERLAYS)}
      {renderGroup('Ambient Particles', 'Animated atmosphere across your wallpaper', AMBIENT_PARTICLES)}
      {renderGroup('Cursor Trails', 'Interactive trails that follow your pointer', CURSOR_TRAILS)}

      {/* Animation & Transition Feel */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Animation Feel</span>
          <span className={styles.cardMeta}>UI transitions &amp; hover pacing</span>
        </div>
        <div className={styles.highlightGrid}>
          {MOTION_OPTIONS.map((opt) => {
            const active = motion === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                className={`${styles.highlightBtn} ${active ? styles.highlightBtnActive : ''}`}
                aria-pressed={active}
                onClick={() => setToken('desktop.motion', opt.id)}
              >
                <span className={styles.highlightTitle}>{opt.label}</span>
                <span className={styles.highlightHint}>{opt.hint}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
