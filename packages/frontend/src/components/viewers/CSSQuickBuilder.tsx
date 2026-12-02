/**
 * CSSQuickBuilder — Visual No-Code → Real CSS Rule Builder
 *
 * Lets users visually configure backgrounds, gradients, text color, radius,
 * blur, glow, and opacity for any desktop target and insert clean, editable
 * CSS directly into Custom CSS Studio.
 */

import { useMemo, useState } from 'react';
import styles from './CSSEditor.module.css';

interface TargetPreset {
  id: string;
  label: string;
  selector: string;
}

const TARGETS: TargetPreset[] = [
  { id: 'menubar', label: 'Menu Bar', selector: '.menu-bar' },
  { id: 'window', label: 'Windows', selector: '.window' },
  { id: 'titlebar', label: 'Title Bars', selector: '[eos-part="titlebar"]' },
  { id: 'content', label: 'Window Body', selector: '[eos-part="content"]' },
  { id: 'icons', label: 'Desktop Icons', selector: '.desktop-icon' },
  { id: 'labels', label: 'Icon Labels', selector: '.icon-label' },
  { id: 'dock', label: 'Floating Dock', selector: '.desktop-dock' },
];

type FillMode = 'none' | 'solid' | 'gradient';

function hexToRgba(hex: string, alphaPercent: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (alphaPercent >= 100) return hex;
  return `rgba(${r}, ${g}, ${b}, ${(alphaPercent / 100).toFixed(2)})`;
}

interface CSSQuickBuilderProps {
  onInsertCSS: (css: string) => void;
}

export function CSSQuickBuilder({ onInsertCSS }: CSSQuickBuilderProps) {
  const [targetId, setTargetId] = useState<string>('menubar');
  const [fillMode, setFillMode] = useState<FillMode>('gradient');
  const [colorA, setColorA] = useState('#161b2e');
  const [colorB, setColorB] = useState('#2b1e4a');
  const [angle, setAngle] = useState(90);
  const [fillOpacity, setFillOpacity] = useState(88);
  const [useTextColor, setUseTextColor] = useState(true);
  const [textColor, setTextColor] = useState('#f4f7ff');
  const [radius, setRadius] = useState(0);
  const [blur, setBlur] = useState(14);
  const [useGlow, setUseGlow] = useState(true);
  const [glowColor, setGlowColor] = useState('#7cc4ff');
  const [glowSpread, setGlowSpread] = useState(18);
  const [copied, setCopied] = useState(false);

  const target = TARGETS.find((t) => t.id === targetId) ?? TARGETS[0];

  const generatedCSS = useMemo(() => {
    const decls: string[] = [];

    if (fillMode === 'solid') {
      decls.push(`  background: ${hexToRgba(colorA, fillOpacity)};`);
    } else if (fillMode === 'gradient') {
      decls.push(
        `  background: linear-gradient(${angle}deg, ${hexToRgba(colorA, fillOpacity)}, ${hexToRgba(colorB, fillOpacity)});`
      );
    }

    if (useTextColor) {
      decls.push(`  color: ${textColor};`);
    }

    if (radius > 0) {
      decls.push(`  border-radius: ${radius}px;`);
      if (target.id === 'window') {
        decls.push('  overflow: hidden;');
      }
    }

    if (blur > 0) {
      decls.push(`  backdrop-filter: blur(${blur}px) saturate(150%);`);
      decls.push(`  -webkit-backdrop-filter: blur(${blur}px) saturate(150%);`);
    }

    if (useGlow && glowSpread > 0) {
      decls.push(`  box-shadow: 0 6px ${glowSpread}px ${hexToRgba(glowColor, 38)};`);
    }

    if (decls.length === 0) {
      return `${target.selector} {\n  /* Adjust controls above */\n}`;
    }

    return `/* Quick Style: ${target.label} */\n${target.selector} {\n${decls.join('\n')}\n}`;
  }, [
    angle,
    blur,
    colorA,
    colorB,
    fillMode,
    fillOpacity,
    glowColor,
    glowSpread,
    radius,
    target.id,
    target.label,
    target.selector,
    textColor,
    useGlow,
    useTextColor,
  ]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generatedCSS);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className={styles.builderPane}>
      <div className={styles.builderRow}>
        <label className={styles.builderLabel} htmlFor="css-quick-target">
          Target
        </label>
        <div className={styles.pillRow} id="css-quick-target">
          {TARGETS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={styles.filterPill}
              aria-pressed={targetId === t.id}
              onClick={() => setTargetId(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.builderGrid}>
        <div className={styles.builderControl}>
          <span className={styles.builderLabel}>Fill</span>
          <div className={styles.pillRow}>
            {(['none', 'solid', 'gradient'] as FillMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                className={styles.filterPill}
                aria-pressed={fillMode === mode}
                onClick={() => setFillMode(mode)}
              >
                {mode === 'none' ? 'None' : mode === 'solid' ? 'Solid' : 'Gradient'}
              </button>
            ))}
          </div>
          {fillMode !== 'none' && (
            <div className={styles.colorPickRow}>
              <label className={styles.colorChip}>
                <input
                  type="color"
                  value={colorA}
                  onChange={(e) => setColorA(e.target.value)}
                  aria-label="Primary fill color"
                />
                <span>{colorA}</span>
              </label>
              {fillMode === 'gradient' && (
                <label className={styles.colorChip}>
                  <input
                    type="color"
                    value={colorB}
                    onChange={(e) => setColorB(e.target.value)}
                    aria-label="Second gradient color"
                  />
                  <span>{colorB}</span>
                </label>
              )}
              <label className={styles.sliderMini}>
                <span>{fillOpacity}%</span>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={fillOpacity}
                  onChange={(e) => setFillOpacity(Number(e.target.value))}
                  aria-label="Fill opacity"
                />
              </label>
              {fillMode === 'gradient' && (
                <label className={styles.sliderMini}>
                  <span>{angle}°</span>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={15}
                    value={angle}
                    onChange={(e) => setAngle(Number(e.target.value))}
                    aria-label="Gradient angle"
                  />
                </label>
              )}
            </div>
          )}
        </div>

        <div className={styles.builderControl}>
          <span className={styles.builderLabel}>Text &amp; Glow</span>
          <div className={styles.colorPickRow}>
            <label className={styles.checkChip}>
              <input
                type="checkbox"
                checked={useTextColor}
                onChange={(e) => setUseTextColor(e.target.checked)}
              />
              <span>Text</span>
            </label>
            {useTextColor && (
              <label className={styles.colorChip}>
                <input
                  type="color"
                  value={textColor}
                  onChange={(e) => setTextColor(e.target.value)}
                  aria-label="Text color"
                />
                <span>{textColor}</span>
              </label>
            )}
            <label className={styles.checkChip}>
              <input
                type="checkbox"
                checked={useGlow}
                onChange={(e) => setUseGlow(e.target.checked)}
              />
              <span>Glow</span>
            </label>
            {useGlow && (
              <label className={styles.colorChip}>
                <input
                  type="color"
                  value={glowColor}
                  onChange={(e) => setGlowColor(e.target.value)}
                  aria-label="Glow color"
                />
                <span>{glowSpread}px</span>
              </label>
            )}
          </div>
          <div className={styles.colorPickRow}>
            <label className={styles.sliderMini}>
              <span>Radius {radius}px</span>
              <input
                type="range"
                min={0}
                max={24}
                value={radius}
                onChange={(e) => setRadius(Number(e.target.value))}
                aria-label="Border radius"
              />
            </label>
            <label className={styles.sliderMini}>
              <span>Blur {blur}px</span>
              <input
                type="range"
                min={0}
                max={24}
                value={blur}
                onChange={(e) => setBlur(Number(e.target.value))}
                aria-label="Backdrop blur"
              />
            </label>
            {useGlow && (
              <label className={styles.sliderMini}>
                <span>Glow {glowSpread}px</span>
                <input
                  type="range"
                  min={0}
                  max={36}
                  value={glowSpread}
                  onChange={(e) => setGlowSpread(Number(e.target.value))}
                  aria-label="Glow blur radius"
                />
              </label>
            )}
          </div>
        </div>
      </div>

      <div className={styles.builderPreviewWrap}>
        <pre className={styles.builderCode}>{generatedCSS}</pre>
        <div className={styles.builderFooter}>
          <button type="button" className={styles.miniBtn} onClick={() => void handleCopy()}>
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            className={styles.miniBtnAccent}
            onClick={() => onInsertCSS(generatedCSS)}
          >
            + Add to Stylesheet
          </button>
        </div>
      </div>
    </div>
  );
}
