/**
 * WindowDecorSettings — Complete, intuitive Windows customization studio:
 *  - Window Frame & Borders (Classic, Minimal, Floating, Custom PNG + 3D inner bevel, border width & style)
 *  - Title Bar (Classic, Flat, Gradient w/ start+end colors, Custom PNG + Stripes toggle, height, text shadow & motif)
 *  - Decorative Repeating Border + Thickness
 *  - Floating Corner Sticker (built-ins + custom PNG/GIF/WebP upload, corner & size)
 *  - Window Buttons & Resize Grip (presets + custom symbol inputs + button shape & size + resize handle style)
 *  - Conditional SpriteEditor when any Custom PNG mode is selected
 */

import { useRef, useState } from 'react';
import { useAppearanceStore, buildTokenUpdate } from '../../stores/appearanceStore';
import { isApiConfigured, uploadCSSAsset, getCSSAssetUrl } from '../../services/api';
import {
  BUILTIN_STICKERS,
  TITLEBAR_MOTIFS,
  WINDOW_FRAME_PATTERNS,
  getBuiltinStickerDataUrl,
} from '../../utils/decorativeFrames';
import SpriteEditor from './SpriteEditor';
import styles from './IconsSettings.module.css';

const FRAME_STYLES = [
  { id: 'beveled', label: 'Classic', hint: 'Crisp retro bevel' },
  { id: 'flat', label: 'Minimal', hint: 'Clean 1px outline' },
  { id: 'floating', label: 'Floating', hint: 'Soft shadow card' },
  { id: 'sprite', label: 'Custom PNG', hint: 'Upload 9-slice frame' },
] as const;

const BORDER_STYLES = [
  { id: 'solid', label: 'Solid' },
  { id: 'double', label: 'Double' },
  { id: 'ridge', label: 'Ridge' },
  { id: 'groove', label: 'Groove' },
  { id: 'inset', label: 'Inset' },
  { id: 'outset', label: 'Outset' },
  { id: 'dashed', label: 'Dashed' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'none', label: 'None' },
] as const;

const TITLEBAR_STYLES = [
  { id: 'classic', label: 'Classic', hint: 'Mac title bar' },
  { id: 'flat', label: 'Flat', hint: 'Clean solid strip' },
  { id: 'gradient', label: 'Gradient', hint: 'Two-tone fade' },
  { id: 'sprite', label: 'Custom PNG', hint: 'Upload texture' },
] as const;

const TITLE_SHADOW_PRESETS = [
  { label: 'None', value: 'none' },
  { label: 'Soft', value: '0 1px 2px rgba(0,0,0,0.45)' },
  { label: 'Crisp', value: '1px 1px 0 rgba(0,0,0,0.65)' },
  { label: 'Glow', value: '0 0 6px rgba(255,255,255,0.85)' },
] as const;

const BUTTON_STYLES = [
  { id: 'square', label: 'Square', hint: 'Classic Mac' },
  { id: 'circle', label: 'Dots', hint: 'Traffic lights' },
  { id: 'hearts', label: 'Hearts ♡', hint: '−  ✧  ♡' },
  { id: 'stars', label: 'Stars ★', hint: '·  ✦  ★' },
  { id: 'floral', label: 'Floral ✿', hint: '−  ❀  ✿' },
  { id: 'classic-text', label: 'Symbols ×', hint: 'Custom glyphs' },
  { id: 'hidden', label: 'Hidden', hint: 'Hover only' },
  { id: 'sprite', label: 'Custom PNG', hint: 'Upload icons' },
] as const;

const BUTTON_SHAPES = [
  { id: 'square', label: 'Square' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'circle', label: 'Circle' },
] as const;

const RESIZE_STYLES = [
  { id: 'lines', label: 'Classic Lines', hint: 'Diagonal grip' },
  { id: 'dot', label: 'Minimal Dot', hint: 'Subtle corner dot' },
  { id: 'hidden', label: 'Hidden', hint: 'Invisible corner' },
  { id: 'sprite', label: 'Custom PNG', hint: 'Upload grip' },
] as const;

export function WindowDecorSettings() {
  const appearance = useAppearanceStore((s) => s.appearance);
  const updateAppearance = useAppearanceStore((s) => s.updateAppearance);
  const tokens = appearance.designTokens ?? {};
  const variants = appearance.variants ?? {};

  const chromeVariant = variants['window.chrome'] ?? 'beveled';
  const titleBarVariant = variants['window.titleBar'] ?? 'classic';
  const buttonsVariant = variants['window.buttons'] ?? 'square';
  const resizeVariant = variants['window.resizeHandle'] ?? 'lines';

  const innerBevel = tokens['window.innerBevel'] !== false;
  const borderWidth = Number(tokens['window.border.width'] ?? 2) || 2;
  const borderStyle = String(tokens['window.border.style'] ?? 'solid');

  const stripesEnabled =
    tokens['window.titleBar.stripes'] !== undefined
      ? Boolean(tokens['window.titleBar.stripes'])
      : titleBarVariant === 'classic';
  const titleBarHeight = Number(tokens['window.titleBar.height'] ?? 20) || 20;
  const titleTextShadow = typeof tokens['window.titleBar.textShadow'] === 'string' ? tokens['window.titleBar.textShadow'] : '';
  const gradientStart =
    typeof tokens['window.titleBar.gradientStart'] === 'string' && /^#[0-9a-fA-F]{6}$/.test(tokens['window.titleBar.gradientStart'])
      ? tokens['window.titleBar.gradientStart']
      : '#4080C0';
  const gradientEnd =
    typeof tokens['window.titleBar.gradientEnd'] === 'string' && /^#[0-9a-fA-F]{6}$/.test(tokens['window.titleBar.gradientEnd'])
      ? tokens['window.titleBar.gradientEnd']
      : '#1A3050';

  const framePattern = String(tokens['window.frame.pattern'] ?? 'none');
  const frameWidth = Number(tokens['window.frame.width'] ?? 13) || 13;
  const titleBarMotif = String(tokens['window.titleBar.motif'] ?? 'none');

  const sticker = typeof tokens['window.sticker'] === 'string' ? tokens['window.sticker'] : '';
  const stickerPos = String(tokens['window.sticker.position'] ?? 'bottom-right');
  const stickerSize = Number(tokens['window.sticker.size'] ?? 38) || 38;

  const closeChar = String(tokens['window.buttons.closeChar'] ?? '×');
  const zoomChar = String(tokens['window.buttons.zoomChar'] ?? '□');
  const collapseChar = String(tokens['window.buttons.collapseChar'] ?? '−');
  const buttonShape = String(tokens['window.closeButton.shape'] ?? 'square');
  const buttonSize = Number(tokens['window.closeButton.size'] ?? 11) || 11;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const setToken = (path: string, value: string | number | boolean) => {
    updateAppearance(buildTokenUpdate(path, value, appearance));
  };

  const setFrameStyle = (id: (typeof FRAME_STYLES)[number]['id']) => {
    const nextTokens = { ...tokens };
    if (id === 'sprite') {
      nextTokens['window.frame.pattern'] = 'none';
    } else if (id === 'floating') {
      nextTokens['window.border.style'] = 'none';
    } else if (nextTokens['window.border.style'] === 'none') {
      nextTokens['window.border.style'] = 'solid';
    }
    updateAppearance({
      variants: { ...variants, 'window.chrome': id },
      designTokens: nextTokens,
    });
  };

  const setTitleBarStyle = (id: (typeof TITLEBAR_STYLES)[number]['id']) => {
    const nextTokens = { ...tokens };
    let nextTitleTextColor: string | undefined;
    if (id === 'gradient') {
      if (!nextTokens['window.titleBar.gradientStart']) nextTokens['window.titleBar.gradientStart'] = '#4080C0';
      if (!nextTokens['window.titleBar.gradientEnd']) nextTokens['window.titleBar.gradientEnd'] = '#1A3050';
      if (nextTokens['window.titleBar.stripes'] === undefined) nextTokens['window.titleBar.stripes'] = false;
      // Ensure title text stays legible against the default dark-blue gradient
      if (!tokens['window.titleBar.gradientStart']) {
        nextTitleTextColor = '#FFFFFF';
      }
    } else if (id === 'flat') {
      nextTokens['window.titleBar.stripes'] = false;
    } else if (id === 'classic' && nextTokens['window.titleBar.stripes'] === undefined) {
      nextTokens['window.titleBar.stripes'] = true;
    }
    updateAppearance({
      variants: { ...variants, 'window.titleBar': id },
      designTokens: nextTokens,
      ...(nextTitleTextColor ? { titleBarTextColor: nextTitleTextColor } : {}),
    });
  };

  const activeButtonStyleId = (() => {
    if (buttonsVariant === 'text') {
      if (closeChar === '♡' && zoomChar === '✧') return 'hearts';
      if (closeChar === '★' && zoomChar === '✦') return 'stars';
      if (closeChar === '✿' && zoomChar === '❀') return 'floral';
      return 'classic-text';
    }
    return buttonsVariant;
  })();

  const setButtonStyle = (id: (typeof BUTTON_STYLES)[number]['id']) => {
    if (id === 'hearts' || id === 'stars' || id === 'floral' || id === 'classic-text') {
      const chars =
        id === 'hearts'
          ? { close: '♡', zoom: '✧', collapse: '−' }
          : id === 'stars'
            ? { close: '★', zoom: '✦', collapse: '·' }
            : id === 'floral'
              ? { close: '✿', zoom: '❀', collapse: '−' }
              : { close: '×', zoom: '□', collapse: '−' };
      updateAppearance({
        variants: { ...variants, 'window.buttons': 'text' },
        designTokens: {
          ...tokens,
          'window.buttons.closeChar': chars.close,
          'window.buttons.zoomChar': chars.zoom,
          'window.buttons.collapseChar': chars.collapse,
        },
      });
      return;
    }
    updateAppearance({
      variants: { ...variants, 'window.buttons': id },
    });
  };

  const handleStickerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 500 * 1024) {
      setUploadError('Sticker must be under 500KB.');
      return;
    }
    setUploadError(null);
    setUploading(true);
    try {
      const result = await uploadCSSAsset(file);
      setToken('window.sticker', result.asset.url);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const isUploadedSticker =
    sticker.startsWith('/api/') || sticker.startsWith('https://') || sticker.startsWith('http://');
  const showSprites =
    chromeVariant === 'sprite' ||
    buttonsVariant === 'sprite' ||
    titleBarVariant === 'sprite' ||
    resizeVariant === 'sprite';

  return (
    <div className={styles.stack}>
      {/* 1. Base Window Frame & Border Details */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Window Frame &amp; Border</span>
          <label className={styles.customColorLabel} style={{ height: 22 }}>
            <input
              type="checkbox"
              checked={innerBevel}
              onChange={(e) => setToken('window.innerBevel', e.target.checked)}
            />
            <span>3D Inner Bevel</span>
          </label>
        </div>
        <div className={styles.highlightGrid}>
          {FRAME_STYLES.map((item) => {
            const active = chromeVariant === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`${styles.highlightBtn} ${active ? styles.highlightBtnActive : ''}`}
                aria-pressed={active}
                onClick={() => setFrameStyle(item.id)}
              >
                <span className={styles.highlightTitle}>{item.label}</span>
                <span className={styles.highlightHint}>{item.hint}</span>
              </button>
            );
          })}
        </div>

        <div className={styles.sliderRow}>
          <div className={styles.sliderMeta}>
            <span className={styles.cardLabel}>Border Thickness</span>
            <span className={styles.cardMeta}>{borderWidth}px</span>
          </div>
          <input
            type="range"
            min={1}
            max={6}
            step={1}
            value={borderWidth}
            className={styles.slider}
            onChange={(e) => setToken('window.border.width', Number(e.target.value))}
          />
        </div>

        <div className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>Border Line Style</span>
          <div className={styles.tintRow}>
            {BORDER_STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`${styles.swatchBtn} ${borderStyle === s.id ? styles.swatchBtnActive : ''}`}
                aria-pressed={borderStyle === s.id}
                onClick={() => setToken('window.border.style', s.id)}
              >
                <span className={styles.autoLabel}>{s.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Title Bar — Style, Stripes, Gradient, Height, Text Shadow, Motif */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Title Bar</span>
          <label className={styles.customColorLabel} style={{ height: 22 }}>
            <input
              type="checkbox"
              checked={stripesEnabled}
              onChange={(e) => setToken('window.titleBar.stripes', e.target.checked)}
            />
            <span>Classic Stripes</span>
          </label>
        </div>

        <div className={styles.highlightGrid}>
          {TITLEBAR_STYLES.map((item) => {
            const active = titleBarVariant === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`${styles.highlightBtn} ${active ? styles.highlightBtnActive : ''}`}
                aria-pressed={active}
                onClick={() => setTitleBarStyle(item.id)}
              >
                <span className={styles.highlightTitle}>{item.label}</span>
                <span className={styles.highlightHint}>{item.hint}</span>
              </button>
            );
          })}
        </div>

        {titleBarVariant === 'gradient' && (
          <div className={styles.tintRow}>
            <label className={styles.customColorLabel}>
              <input
                type="color"
                className={styles.colorInput}
                value={gradientStart}
                onChange={(e) => setToken('window.titleBar.gradientStart', e.target.value)}
              />
              <span>Top {gradientStart.toUpperCase()}</span>
            </label>
            <label className={styles.customColorLabel}>
              <input
                type="color"
                className={styles.colorInput}
                value={gradientEnd}
                onChange={(e) => setToken('window.titleBar.gradientEnd', e.target.value)}
              />
              <span>Bottom {gradientEnd.toUpperCase()}</span>
            </label>
          </div>
        )}

        <div className={styles.sliderRow}>
          <div className={styles.sliderMeta}>
            <span className={styles.cardLabel}>Title Bar Height</span>
            <span className={styles.cardMeta}>{titleBarHeight}px</span>
          </div>
          <input
            type="range"
            min={16}
            max={40}
            step={1}
            value={titleBarHeight}
            className={styles.slider}
            onChange={(e) => setToken('window.titleBar.height', Number(e.target.value))}
          />
        </div>

        <div className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>Title Text Shadow</span>
          <div className={styles.tintRow}>
            {TITLE_SHADOW_PRESETS.map((preset) => {
              const active =
                preset.value === 'none'
                  ? !titleTextShadow.trim() || titleTextShadow.trim() === 'none'
                  : titleTextShadow.trim() === preset.value;
              return (
                <button
                  key={preset.label}
                  type="button"
                  className={`${styles.swatchBtn} ${active ? styles.swatchBtnActive : ''}`}
                  aria-pressed={active}
                  onClick={() => setToken('window.titleBar.textShadow', preset.value)}
                >
                  <span className={styles.autoLabel}>{preset.label}</span>
                </button>
              );
            })}
            <input
              className={styles.textInput}
              style={{ flex: 1, minWidth: 120, height: 26 }}
              value={titleTextShadow}
              placeholder="0 1px 2px rgba(0,0,0,0.4)"
              aria-label="Custom title text shadow"
              onChange={(e) => setToken('window.titleBar.textShadow', e.target.value)}
            />
          </div>
        </div>

        <div className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>Title Bar Motif</span>
          <div className={styles.tintRow}>
            {TITLEBAR_MOTIFS.map((m) => {
              const active = titleBarMotif === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`${styles.swatchBtn} ${active ? styles.swatchBtnActive : ''}`}
                  aria-pressed={active}
                  onClick={() => setToken('window.titleBar.motif', m.id)}
                >
                  <span className={styles.autoLabel}>{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Decorative Repeating Border */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Decorative Repeating Border</span>
          <span className={styles.cardMeta}>Auto-colored to your theme</span>
        </div>
        <div className={styles.highlightGrid}>
          {WINDOW_FRAME_PATTERNS.map((p) => {
            const active = framePattern === p.id && chromeVariant !== 'sprite';
            return (
              <button
                key={p.id}
                type="button"
                className={`${styles.highlightBtn} ${active ? styles.highlightBtnActive : ''}`}
                aria-pressed={active}
                onClick={() => {
                  if (chromeVariant === 'sprite' && p.id !== 'none') {
                    updateAppearance({
                      variants: { ...variants, 'window.chrome': 'beveled' },
                      designTokens: { ...tokens, 'window.frame.pattern': p.id },
                    });
                  } else {
                    setToken('window.frame.pattern', p.id);
                  }
                }}
              >
                <span className={styles.highlightTitle}>{p.label}</span>
              </button>
            );
          })}
        </div>

        {framePattern !== 'none' && chromeVariant !== 'sprite' && (
          <div className={styles.sliderRow}>
            <div className={styles.sliderMeta}>
              <span className={styles.cardLabel}>Pattern Frame Width</span>
              <span className={styles.cardMeta}>{frameWidth}px</span>
            </div>
            <input
              type="range"
              min={8}
              max={22}
              step={1}
              value={frameWidth}
              className={styles.slider}
              onChange={(e) => setToken('window.frame.width', Number(e.target.value))}
            />
          </div>
        )}
      </div>

      {/* 4. Window Corner Sticker */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Corner Sticker</span>
          <span className={styles.cardMeta}>Built-in charm or upload any PNG/GIF</span>
        </div>
        <div className={styles.tintRow}>
          <button
            type="button"
            className={`${styles.swatchBtn} ${!sticker ? styles.swatchBtnActive : ''}`}
            onClick={() => setToken('window.sticker', '')}
          >
            <span className={styles.autoLabel}>None</span>
          </button>
          {BUILTIN_STICKERS.map((s) => {
            const src = getBuiltinStickerDataUrl(s.id, appearance.accentColor, appearance.windowBorderColor);
            const active = sticker === s.id;
            return (
              <button
                key={s.id}
                type="button"
                className={`${styles.swatchBtn} ${active ? styles.swatchBtnActive : ''}`}
                title={s.label}
                aria-label={s.label}
                aria-pressed={active}
                onClick={() => setToken('window.sticker', s.id)}
              >
                {src && <img src={src} alt="" width={18} height={18} style={{ display: 'block' }} />}
              </button>
            );
          })}
          {isApiConfigured && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/gif,image/webp"
                style={{ display: 'none' }}
                onChange={handleStickerUpload}
              />
              <button
                type="button"
                className={`${styles.swatchBtn} ${isUploadedSticker ? styles.swatchBtnActive : ''}`}
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                {isUploadedSticker && (
                  <img
                    src={getCSSAssetUrl(sticker)}
                    alt=""
                    width={16}
                    height={16}
                    style={{ objectFit: 'contain', marginRight: 4 }}
                  />
                )}
                <span className={styles.autoLabel}>
                  {uploading ? 'Uploading…' : 'Upload PNG/GIF'}
                </span>
              </button>
            </>
          )}
        </div>
        {uploadError && <div className={styles.hint} style={{ color: '#e11d48' }}>{uploadError}</div>}

        {sticker && (
          <>
            <div className={styles.tintRow}>
              {(
                [
                  ['bottom-right', 'Bottom Right'],
                  ['bottom-left', 'Bottom Left'],
                  ['top-right', 'Top Right'],
                  ['top-left', 'Top Left'],
                ] as const
              ).map(([pos, label]) => (
                <button
                  key={pos}
                  type="button"
                  className={`${styles.swatchBtn} ${stickerPos === pos ? styles.swatchBtnActive : ''}`}
                  aria-pressed={stickerPos === pos}
                  onClick={() => setToken('window.sticker.position', pos)}
                >
                  <span className={styles.autoLabel}>{label}</span>
                </button>
              ))}
            </div>
            <div className={styles.sliderRow}>
              <div className={styles.sliderMeta}>
                <span className={styles.cardLabel}>Sticker Size</span>
                <span className={styles.cardMeta}>{stickerSize}px</span>
              </div>
              <input
                type="range"
                min={22}
                max={72}
                step={2}
                value={stickerSize}
                className={styles.slider}
                onChange={(e) => setToken('window.sticker.size', Number(e.target.value))}
              />
            </div>
          </>
        )}
      </div>

      {/* 5. Window Control Buttons & Resize Grip */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Window Buttons &amp; Resize Grip</span>
          <span className={styles.cardMeta}>Style, symbols, size &amp; corner grip</span>
        </div>
        <div className={styles.highlightGrid}>
          {BUTTON_STYLES.map((b) => {
            const active = activeButtonStyleId === b.id;
            return (
              <button
                key={b.id}
                type="button"
                className={`${styles.highlightBtn} ${active ? styles.highlightBtnActive : ''}`}
                aria-pressed={active}
                onClick={() => setButtonStyle(b.id)}
              >
                <span className={styles.highlightTitle}>{b.label}</span>
                <span className={styles.highlightHint}>{b.hint}</span>
              </button>
            );
          })}
        </div>

        {buttonsVariant === 'text' && (
          <div className={styles.tintRow}>
            <label className={styles.customColorLabel}>
              <span>Close</span>
              <input
                className={styles.shortInput}
                style={{ width: 38, height: 20, border: 'none', padding: 0 }}
                value={closeChar}
                maxLength={4}
                aria-label="Close button symbol"
                onChange={(e) => setToken('window.buttons.closeChar', e.target.value)}
              />
            </label>
            <label className={styles.customColorLabel}>
              <span>Zoom</span>
              <input
                className={styles.shortInput}
                style={{ width: 38, height: 20, border: 'none', padding: 0 }}
                value={zoomChar}
                maxLength={4}
                aria-label="Zoom button symbol"
                onChange={(e) => setToken('window.buttons.zoomChar', e.target.value)}
              />
            </label>
            <label className={styles.customColorLabel}>
              <span>Collapse</span>
              <input
                className={styles.shortInput}
                style={{ width: 38, height: 20, border: 'none', padding: 0 }}
                value={collapseChar}
                maxLength={4}
                aria-label="Collapse button symbol"
                onChange={(e) => setToken('window.buttons.collapseChar', e.target.value)}
              />
            </label>
          </div>
        )}

        <div className={styles.tintRow}>
          <span className={styles.fieldLabel} style={{ marginRight: 4 }}>Shape:</span>
          {BUTTON_SHAPES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`${styles.swatchBtn} ${buttonShape === s.id ? styles.swatchBtnActive : ''}`}
              aria-pressed={buttonShape === s.id}
              onClick={() => setToken('window.closeButton.shape', s.id)}
            >
              <span className={styles.autoLabel}>{s.label}</span>
            </button>
          ))}
        </div>

        <div className={styles.sliderRow}>
          <div className={styles.sliderMeta}>
            <span className={styles.cardLabel}>Button Size</span>
            <span className={styles.cardMeta}>{buttonSize}px</span>
          </div>
          <input
            type="range"
            min={8}
            max={24}
            step={1}
            value={buttonSize}
            className={styles.slider}
            onChange={(e) => setToken('window.closeButton.size', Number(e.target.value))}
          />
        </div>

        <div className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>Resize Handle Grip</span>
          <div className={styles.highlightGrid}>
            {RESIZE_STYLES.map((item) => {
              const active = resizeVariant === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`${styles.highlightBtn} ${active ? styles.highlightBtnActive : ''}`}
                  aria-pressed={active}
                  onClick={() => updateAppearance({ variants: { ...variants, 'window.resizeHandle': item.id } })}
                >
                  <span className={styles.highlightTitle}>{item.label}</span>
                  <span className={styles.highlightHint}>{item.hint}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 6. Custom Sprite Asset Uploader (only when any Custom PNG mode is chosen) */}
      {showSprites && (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <span className={styles.cardLabel}>Custom PNG Sprite Assets</span>
            <span className={styles.cardMeta}>Upload your own frame, title bar, button or grip graphics</span>
          </div>
          <SpriteEditor
            showChrome={chromeVariant === 'sprite'}
            showTitleBar={titleBarVariant === 'sprite'}
            showButtons={buttonsVariant === 'sprite'}
            showResize={resizeVariant === 'sprite'}
          />
        </div>
      )}
    </div>
  );
}
