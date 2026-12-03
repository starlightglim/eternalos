/**
 * WindowStyleMenu — Full per-window right-click customizer popover.
 *
 * Organized into four focused tabs (Looks, Colors, Effects, Sticker) so owners
 * can independently style any individual window's frame, title bar, colors,
 * typography, frosted glass blur, corner radius, borders, shadows, tilt, and
 * corner sticker — plus Copy/Paste, Apply to All, and jump to Custom CSS.
 */

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  WindowBorderStyleOverride,
  WindowFrameOverride,
  WindowShadowOverride,
  WindowStickerPositionOverride,
  WindowStyleOverride,
  WindowTitleBarStyleOverride,
} from '../../types';
import { STARTER_STICKERS, getStickerArtworkUrl } from '../../utils/stickerCatalog';
import { FONT_CATALOG } from '../../utils/fontCatalog';
import {
  QUICK_BG_SWATCHES,
  QUICK_TITLE_SWATCHES,
  WINDOW_LOOK_PRESETS,
  buildWindowCssStarterSnippet,
  type WindowLookPreset,
} from '../../utils/windowStyleOverrides';
import { useAppearanceStore } from '../../stores/appearanceStore';
import { useWindowStore } from '../../stores/windowStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { openAppearance } from '../../utils/openAppearance';
import { openCSSEditor } from '../../utils/openCSSEditor';
import { getCSSAssetUrl, isApiConfigured, uploadCSSAsset } from '../../services/api';
import styles from './WindowStyleMenu.module.css';

type CustomizerTab = 'looks' | 'colors' | 'effects' | 'sticker';

const TABS: Array<{ id: CustomizerTab; label: string }> = [
  { id: 'looks', label: 'Looks' },
  { id: 'colors', label: 'Colors' },
  { id: 'effects', label: 'Effects' },
  { id: 'sticker', label: 'Sticker' },
];

const FRAME_CHOICES: Array<{ id: WindowFrameOverride; label: string }> = [
  { id: 'default', label: 'Match Theme' },
  { id: 'frameless', label: 'Borderless' },
  { id: 'polaroid', label: 'Polaroid' },
  { id: 'hearts', label: 'Hearts' },
  { id: 'bows', label: 'Bows' },
  { id: 'stars', label: 'Stars' },
  { id: 'lace', label: 'Lace' },
  { id: 'checker', label: 'Checker' },
  { id: 'sparkles', label: 'Sparkles' },
];

const TITLEBAR_CHOICES: Array<{ id: WindowTitleBarStyleOverride; label: string }> = [
  { id: 'default', label: 'Theme' },
  { id: 'classic', label: 'Striped' },
  { id: 'flat', label: 'Flat' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'hidden', label: 'Hidden' },
];

const BORDER_STYLE_CHOICES: Array<{ id: WindowBorderStyleOverride; label: string }> = [
  { id: 'default', label: 'Theme' },
  { id: 'solid', label: 'Solid' },
  { id: 'dashed', label: 'Dashed' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'double', label: 'Double' },
  { id: 'ridge', label: 'Ridge' },
  { id: 'groove', label: 'Groove' },
  { id: 'none', label: 'None' },
];

const SHADOW_CHOICES: Array<{ id: WindowShadowOverride; label: string }> = [
  { id: 'default', label: 'Theme' },
  { id: 'none', label: 'None' },
  { id: 'retro', label: 'Retro' },
  { id: 'soft', label: 'Soft' },
  { id: 'glow', label: 'Glow' },
];

const STICKER_CORNERS: Array<{ id: WindowStickerPositionOverride; label: string }> = [
  { id: 'default', label: 'Theme' },
  { id: 'top-left', label: '↖ TL' },
  { id: 'top-right', label: '↗ TR' },
  { id: 'bottom-left', label: '↙ BL' },
  { id: 'bottom-right', label: '↘ BR' },
];

const hasNativeFocusGroup =
  typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype;

function clampMenuPosition(pos: { x: number; y: number }): { x: number; y: number } {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const panelW = 344;
  const panelH = Math.min(500, vh - 44);
  return {
    x: Math.max(8, Math.min(pos.x, vw - panelW - 8)),
    y: Math.max(28, Math.min(pos.y, vh - panelH - 8)),
  };
}

function isPresetActive(
  preset: WindowLookPreset,
  current: WindowStyleOverride | undefined
): boolean {
  if (preset.override === null) {
    return !current || Object.keys(current).length === 0;
  }
  if (!current) return false;
  const keys = Object.keys(preset.override) as Array<keyof WindowStyleOverride>;
  return keys.every((k) => current[k] === preset.override![k]);
}

interface WindowStyleMenuProps {
  windowId: string;
  windowTitle?: string;
  eosName?: string;
  contentId?: string;
  position: { x: number; y: number };
  styleOverride?: WindowStyleOverride;
  onClose: () => void;
}

export function WindowStyleMenu({
  windowId,
  windowTitle,
  eosName,
  contentId,
  position,
  styleOverride,
  onClose,
}: WindowStyleMenuProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const tablistRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const dragStateRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const idPrefix = useId();
  const [activeTab, setActiveTab] = useState<CustomizerTab>('looks');
  const [coords, setCoords] = useState(() => clampMenuPosition(position));
  const [feedback, setFeedback] = useState<string | null>(null);
  const [uploadingSticker, setUploadingSticker] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const accentColor = useAppearanceStore((s) => s.appearance.accentColor);
  const borderColor = useAppearanceStore((s) => s.appearance.windowBorderColor);
  const customCSS = useAppearanceStore((s) => s.appearance.customCSS);

  const windowsCount = useWindowStore((s) => s.windows.length);
  const copiedStyleOverride = useWindowStore((s) => s.copiedStyleOverride);
  const setWindowStyleOverride = useWindowStore((s) => s.setWindowStyleOverride);
  const copyWindowStyleOverride = useWindowStore((s) => s.copyWindowStyleOverride);
  const pasteWindowStyleOverride = useWindowStore((s) => s.pasteWindowStyleOverride);
  const applyWindowStyleOverrideToAll = useWindowStore((s) => s.applyWindowStyleOverrideToAll);

  const item = useDesktopStore((s) =>
    contentId ? s.items.find((i) => i.id === contentId) : undefined
  );
  const updateItem = useDesktopStore((s) => s.updateItem);

  const flashFeedback = useCallback((msg: string) => {
    setFeedback(msg);
    if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 2200);
  }, []);

  // Open as top-layer manual popover so OS color pickers & live window previews never auto-dismiss it
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let openedPopover = false;
    try {
      if (typeof dialog.showPopover === 'function') {
        dialog.showPopover();
        openedPopover = true;
      } else if (typeof dialog.show === 'function' && !dialog.open) {
        dialog.show();
      } else {
        dialog.setAttribute('open', '');
      }
    } catch {
      dialog.setAttribute('open', '');
    }

    return () => {
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
      try {
        if (openedPopover && dialog.matches(':popover-open')) {
          dialog.hidePopover();
        } else if (dialog.open) {
          dialog.close();
        }
      } catch {
        // Ignore teardown errors
      }
    };
  }, []);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      if (!inside) onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [onClose]);

  const patchStyle = useCallback(
    (patch: Partial<WindowStyleOverride>) => {
      setWindowStyleOverride(windowId, patch);
    },
    [setWindowStyleOverride, windowId]
  );

  const handleTablistKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (hasNativeFocusGroup) return;
    const list = tablistRef.current;
    if (!list) return;
    const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const idx = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (idx === -1) return;

    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;

    if (nextIdx !== -1) {
      e.preventDefault();
      const target = TABS[nextIdx];
      if (target) setActiveTab(target.id);
      tabs[nextIdx].focus();
    }
  }, []);

  const handleHeaderDragStart = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).closest('button')) return;
      e.preventDefault();
      dragStateRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origX: coords.x,
        origY: coords.y,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [coords.x, coords.y]
  );

  const handleHeaderDragMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const next = clampMenuPosition({
      x: drag.origX + (e.clientX - drag.startX),
      y: drag.origY + (e.clientY - drag.startY),
    });
    setCoords(next);
  }, []);

  const handleHeaderDragEnd = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current) return;
    dragStateRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Capture may already have been released
    }
  }, []);

  const handleStickerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 500 * 1024) {
      setUploadError('Sticker must be under 500KB.');
      return;
    }
    setUploadError(null);
    setUploadingSticker(true);
    try {
      const result = await uploadCSSAsset(file);
      patchStyle({ sticker: result.asset.url });
      flashFeedback('Applied custom sticker');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingSticker(false);
    }
  };

  const handleOpenTargetedCss = () => {
    const snippet = buildWindowCssStarterSnippet(eosName, windowTitle);
    const existing = customCSS?.trim() ?? '';
    const nextCss = existing ? `${existing}\n\n${snippet}\n` : `${snippet}\n`;
    onClose();
    openCSSEditor({
      loadCSS: nextCss,
      summary: `Added selector for "${windowTitle || eosName || 'window'}" — previewing live`,
    });
  };

  const activeFrame = styleOverride?.frame ?? 'default';
  const activeTitleBarStyle = styleOverride?.titleBarStyle ?? 'default';
  const activeBorderStyle = styleOverride?.borderStyle ?? 'default';
  const activeShadow = styleOverride?.shadow ?? 'default';
  const activeSticker = styleOverride?.sticker ?? 'default';
  const activeStickerPos = styleOverride?.stickerPosition ?? 'default';
  const activeFont = styleOverride?.font ?? '';

  const radiusVal = styleOverride?.radius ?? 0;
  const blurVal = styleOverride?.blur ?? 0;
  const opacityPct = Math.round((styleOverride?.opacity ?? 1) * 100);
  const tiltVal = styleOverride?.tilt ?? 0;
  const borderWidthVal = styleOverride?.borderWidth ?? 2;
  const stickerSizeVal = styleOverride?.stickerSize ?? 38;

  const hasOverrides = Boolean(styleOverride && Object.keys(styleOverride).length > 0);
  const isUploadedSticker =
    activeSticker.startsWith('/api/') ||
    activeSticker.startsWith('https://') ||
    activeSticker.startsWith('http://');

  const sliderVars = (value: number, min: number, max: number): React.CSSProperties =>
    ({
      '--control-value': value,
      '--attr-min': min,
      '--attr-max': max,
    }) as React.CSSProperties;

  return createPortal(
    <dialog
      ref={dialogRef}
      popover="manual"
      data-theme-immune="true"
      aria-labelledby={`${idPrefix}-title`}
      className={styles.dialog}
      style={{ left: coords.x, top: coords.y }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/webp,image/gif"
        className={styles.hiddenInput}
        onChange={handleStickerUpload}
      />

      {/* Header */}
      <div
        className={styles.header}
        onPointerDown={handleHeaderDragStart}
        onPointerMove={handleHeaderDragMove}
        onPointerUp={handleHeaderDragEnd}
      >
        <div className={styles.headerTitleWrap}>
          <h2 id={`${idPrefix}-title`} className={styles.headerHeading}>
            Customize Window
          </h2>
          {windowTitle && <span className={styles.headerSub}>{windowTitle}</span>}
        </div>
        <div className={styles.headerActions}>
          {hasOverrides && (
            <button
              type="button"
              className={styles.headerBtn}
              onClick={() => {
                copyWindowStyleOverride(windowId);
                flashFeedback('Copied window style');
              }}
              title="Copy this window's style"
            >
              Copy
            </button>
          )}
          {copiedStyleOverride && (
            <button
              type="button"
              className={styles.headerBtn}
              onClick={() => {
                pasteWindowStyleOverride(windowId);
                flashFeedback('Pasted style');
              }}
              title="Paste copied style onto this window"
            >
              Paste
            </button>
          )}
          {hasOverrides && (
            <button
              type="button"
              className={styles.headerBtn}
              onClick={() => {
                setWindowStyleOverride(windowId, null);
                flashFeedback('Reset to theme');
              }}
              title="Reset this window back to global theme"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            className={styles.closeBtn}
            aria-label="Close window customizer"
            onClick={onClose}
          >
            ×
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div
        ref={tablistRef}
        role="tablist"
        aria-label="Window style sections"
        className={styles.tabList}
        onKeyDown={handleTablistKeyDown}
        {...({ focusgroup: 'tablist nomemory' } as Record<string, string>)}
      >
        {TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              id={`${idPrefix}-tab-${tab.id}`}
              role="tab"
              aria-selected={selected}
              tabIndex={hasNativeFocusGroup ? undefined : selected ? 0 : -1}
              className={styles.tabBtn}
              onClick={() => setActiveTab(tab.id)}
              {...(selected ? ({ focusgroupstart: '' } as Record<string, string>) : {})}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Panel Body */}
      <div
        role="tabpanel"
        aria-labelledby={`${idPrefix}-tab-${activeTab}`}
        className={styles.panelBody}
      >
        {/* ================= TAB 1: LOOKS & FRAME ================= */}
        {activeTab === 'looks' && (
          <>
            <div className={styles.section}>
              <span className={styles.sectionLabel}>Quick Looks</span>
              <div className={styles.lookGrid}>
                {WINDOW_LOOK_PRESETS.map((preset) => {
                  const pressed = isPresetActive(preset, styleOverride);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={styles.lookCard}
                      aria-pressed={pressed}
                      onClick={() => {
                        if (preset.override === null) {
                          setWindowStyleOverride(windowId, null);
                        } else {
                          setWindowStyleOverride(windowId, preset.override, { replace: true });
                        }
                      }}
                    >
                      <span
                        className={styles.miniWindowSwatch}
                        aria-hidden="true"
                        style={{
                          background: preset.swatchBg,
                          borderColor: preset.swatchBorder,
                        }}
                      >
                        <span
                          className={styles.miniWindowBar}
                          style={{ background: preset.swatchTitle }}
                        />
                        <span
                          className={styles.miniWindowBody}
                          style={{ color: preset.swatchText }}
                        >
                          Aa
                        </span>
                      </span>
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={styles.section}>
              <span className={styles.sectionLabel}>Window Frame</span>
              <div className={styles.pillWrap}>
                {FRAME_CHOICES.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={styles.pillBtn}
                    aria-pressed={activeFrame === f.id}
                    onClick={() => patchStyle({ frame: f.id })}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {activeFrame === 'polaroid' && (
              <div className={styles.section}>
                <label htmlFor={`${idPrefix}-caption`} className={styles.sectionLabel}>
                  Polaroid Caption
                </label>
                <input
                  id={`${idPrefix}-caption`}
                  type="text"
                  maxLength={80}
                  className={styles.textInput}
                  placeholder={windowTitle || 'Write a caption...'}
                  value={styleOverride?.caption ?? ''}
                  onChange={(e) => patchStyle({ caption: e.target.value })}
                />
              </div>
            )}

            <div className={styles.section}>
              <span className={styles.sectionLabel}>Title Bar</span>
              <div className={styles.segmentedRow}>
                {TITLEBAR_CHOICES.map((tb) => (
                  <button
                    key={tb.id}
                    type="button"
                    className={styles.pillBtn}
                    aria-pressed={activeTitleBarStyle === tb.id}
                    onClick={() => patchStyle({ titleBarStyle: tb.id })}
                  >
                    {tb.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ================= TAB 2: COLORS & TYPOGRAPHY ================= */}
        {activeTab === 'colors' && (
          <>
            <div className={styles.section}>
              <div className={styles.colorRow}>
                <div className={styles.colorLabelGroup}>
                  <label htmlFor={`${idPrefix}-bg`} className={styles.colorLabel}>
                    Window Background
                  </label>
                  <span className={styles.colorHint}>Body &amp; inner surface</span>
                </div>
                <div className={styles.colorControls}>
                  <label className={styles.colorPickerWrap}>
                    <input
                      id={`${idPrefix}-bg`}
                      type="color"
                      value={styleOverride?.bgColor ?? '#ffffff'}
                      onChange={(e) => patchStyle({ bgColor: e.target.value })}
                    />
                    <span className={styles.colorHexText}>
                      {styleOverride?.bgColor ?? 'Theme'}
                    </span>
                  </label>
                  {styleOverride?.bgColor && (
                    <button
                      type="button"
                      className={styles.clearTinyBtn}
                      aria-label="Reset window background color"
                      onClick={() => patchStyle({ bgColor: '' })}
                    >
                      ↺
                    </button>
                  )}
                </div>
              </div>
              <div className={styles.swatchDotsRow}>
                {QUICK_BG_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    className={styles.swatchDot}
                    style={{ background: sw.hex }}
                    aria-label={`Background ${sw.label}`}
                    aria-pressed={styleOverride?.bgColor?.toLowerCase() === sw.hex}
                    title={sw.label}
                    onClick={() => patchStyle({ bgColor: sw.hex })}
                  />
                ))}
              </div>
            </div>

            <div className={styles.section}>
              <div className={styles.colorRow}>
                <div className={styles.colorLabelGroup}>
                  <label htmlFor={`${idPrefix}-text`} className={styles.colorLabel}>
                    Window Text
                  </label>
                  <span className={styles.colorHint}>
                    {styleOverride?.textColor ? 'Custom ink' : 'Auto contrast'}
                  </span>
                </div>
                <div className={styles.colorControls}>
                  <label className={styles.colorPickerWrap}>
                    <input
                      id={`${idPrefix}-text`}
                      type="color"
                      value={styleOverride?.textColor ?? '#171717'}
                      onChange={(e) => patchStyle({ textColor: e.target.value })}
                    />
                    <span className={styles.colorHexText}>
                      {styleOverride?.textColor ?? 'Auto'}
                    </span>
                  </label>
                  {styleOverride?.textColor && (
                    <button
                      type="button"
                      className={styles.clearTinyBtn}
                      aria-label="Reset window text color"
                      onClick={() => patchStyle({ textColor: '' })}
                    >
                      ↺
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className={styles.section}>
              <div className={styles.colorRow}>
                <div className={styles.colorLabelGroup}>
                  <label htmlFor={`${idPrefix}-titlebg`} className={styles.colorLabel}>
                    Title Bar Color
                  </label>
                  <span className={styles.colorHint}>
                    {activeTitleBarStyle === 'gradient' ? 'Gradient start → end' : 'Header strip'}
                  </span>
                </div>
                <div className={styles.colorControls}>
                  <label className={styles.colorPickerWrap}>
                    <input
                      id={`${idPrefix}-titlebg`}
                      type="color"
                      value={styleOverride?.titleBg ?? '#3b82f6'}
                      onChange={(e) => patchStyle({ titleBg: e.target.value })}
                    />
                    <span className={styles.colorHexText}>
                      {styleOverride?.titleBg ?? 'Theme'}
                    </span>
                  </label>
                  {activeTitleBarStyle === 'gradient' && (
                    <label className={styles.colorPickerWrap} title="Gradient end color">
                      <input
                        aria-label="Title bar gradient end color"
                        type="color"
                        value={styleOverride?.titleBgEnd ?? '#1e3a8a'}
                        onChange={(e) => patchStyle({ titleBgEnd: e.target.value })}
                      />
                    </label>
                  )}
                  {(styleOverride?.titleBg || styleOverride?.titleBgEnd) && (
                    <button
                      type="button"
                      className={styles.clearTinyBtn}
                      aria-label="Reset title bar color"
                      onClick={() => patchStyle({ titleBg: '', titleBgEnd: '' })}
                    >
                      ↺
                    </button>
                  )}
                </div>
              </div>
              <div className={styles.swatchDotsRow}>
                {QUICK_TITLE_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    className={styles.swatchDot}
                    style={{ background: sw.hex }}
                    aria-label={`Title bar ${sw.label}`}
                    aria-pressed={styleOverride?.titleBg?.toLowerCase() === sw.hex}
                    title={sw.label}
                    onClick={() => patchStyle({ titleBg: sw.hex })}
                  />
                ))}
              </div>
            </div>

            <div className={styles.section}>
              <div className={styles.colorRow}>
                <div className={styles.colorLabelGroup}>
                  <label htmlFor={`${idPrefix}-titletext`} className={styles.colorLabel}>
                    Title Text
                  </label>
                  <span className={styles.colorHint}>
                    {styleOverride?.titleTextColor ? 'Custom' : 'Auto contrast'}
                  </span>
                </div>
                <div className={styles.colorControls}>
                  <label className={styles.colorPickerWrap}>
                    <input
                      id={`${idPrefix}-titletext`}
                      type="color"
                      value={styleOverride?.titleTextColor ?? '#111111'}
                      onChange={(e) => patchStyle({ titleTextColor: e.target.value })}
                    />
                    <span className={styles.colorHexText}>
                      {styleOverride?.titleTextColor ?? 'Auto'}
                    </span>
                  </label>
                  {styleOverride?.titleTextColor && (
                    <button
                      type="button"
                      className={styles.clearTinyBtn}
                      aria-label="Reset title text color"
                      onClick={() => patchStyle({ titleTextColor: '' })}
                    >
                      ↺
                    </button>
                  )}
                </div>
              </div>

              <div className={styles.colorRow}>
                <div className={styles.colorLabelGroup}>
                  <label htmlFor={`${idPrefix}-bordercolor`} className={styles.colorLabel}>
                    Border &amp; Glow
                  </label>
                  <span className={styles.colorHint}>Outline &amp; neon glow tint</span>
                </div>
                <div className={styles.colorControls}>
                  <label className={styles.colorPickerWrap}>
                    <input
                      id={`${idPrefix}-bordercolor`}
                      type="color"
                      value={styleOverride?.borderColor ?? '#333333'}
                      onChange={(e) => patchStyle({ borderColor: e.target.value })}
                    />
                    <span className={styles.colorHexText}>
                      {styleOverride?.borderColor ?? 'Theme'}
                    </span>
                  </label>
                  {styleOverride?.borderColor && (
                    <button
                      type="button"
                      className={styles.clearTinyBtn}
                      aria-label="Reset border color"
                      onClick={() => patchStyle({ borderColor: '' })}
                    >
                      ↺
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className={styles.section}>
              <span className={styles.sectionLabel}>Font</span>
              <div className={styles.fontGrid}>
                <button
                  type="button"
                  className={styles.fontBtn}
                  aria-pressed={!activeFont}
                  onClick={() => patchStyle({ font: '' })}
                >
                  Match Theme
                </button>
                {Object.entries(FONT_CATALOG).map(([fontId, entry]) => (
                  <button
                    key={fontId}
                    type="button"
                    className={styles.fontBtn}
                    style={{ fontFamily: entry.family }}
                    aria-pressed={activeFont === fontId}
                    onClick={() => patchStyle({ font: fontId })}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ================= TAB 3: EFFECTS, GLASS & GEOMETRY ================= */}
        {activeTab === 'effects' && (
          <>
            <div className={styles.sliderRow}>
              <div className={styles.sliderHeader}>
                <label htmlFor={`${idPrefix}-blur`} className={styles.sliderLabel}>
                  Frosted Glass Blur
                </label>
                <span className={styles.valueBadge}>
                  {blurVal === 0 ? 'Off' : `${blurVal}px`}
                </span>
              </div>
              <input
                id={`${idPrefix}-blur`}
                type="range"
                min={0}
                max={24}
                step={1}
                value={blurVal}
                aria-valuetext={blurVal === 0 ? 'Off' : `${blurVal} pixels`}
                className={styles.rangeInput}
                style={sliderVars(blurVal, 0, 24)}
                onChange={(e) => patchStyle({ blur: Number(e.target.value) })}
              />
            </div>

            <div className={styles.sliderRow}>
              <div className={styles.sliderHeader}>
                <label htmlFor={`${idPrefix}-opacity`} className={styles.sliderLabel}>
                  Window Opacity
                </label>
                <span className={styles.valueBadge}>{opacityPct}%</span>
              </div>
              <input
                id={`${idPrefix}-opacity`}
                type="range"
                min={35}
                max={100}
                step={5}
                value={opacityPct}
                aria-valuetext={`${opacityPct}%`}
                className={styles.rangeInput}
                style={sliderVars(opacityPct, 35, 100)}
                onChange={(e) => patchStyle({ opacity: Number(e.target.value) / 100 })}
              />
            </div>

            <div className={styles.sliderRow}>
              <div className={styles.sliderHeader}>
                <label htmlFor={`${idPrefix}-radius`} className={styles.sliderLabel}>
                  Corner Radius
                </label>
                <div className={styles.sliderMeta}>
                  <span className={styles.valueBadge}>
                    {styleOverride?.radius === undefined ? 'Theme' : `${radiusVal}px`}
                  </span>
                  {styleOverride?.radius !== undefined && (
                    <button
                      type="button"
                      className={styles.clearTinyBtn}
                      aria-label="Reset corner radius"
                      onClick={() => patchStyle({ radius: undefined })}
                    >
                      ↺
                    </button>
                  )}
                </div>
              </div>
              <input
                id={`${idPrefix}-radius`}
                type="range"
                min={0}
                max={32}
                step={1}
                value={radiusVal}
                aria-valuetext={`${radiusVal} pixels`}
                className={styles.rangeInput}
                style={sliderVars(radiusVal, 0, 32)}
                onChange={(e) => patchStyle({ radius: Number(e.target.value) })}
              />
            </div>

            <div className={styles.sliderRow}>
              <div className={styles.sliderHeader}>
                <label htmlFor={`${idPrefix}-tilt`} className={styles.sliderLabel}>
                  Scrapbook Tilt
                </label>
                <div className={styles.sliderMeta}>
                  <span className={styles.valueBadge}>
                    {tiltVal > 0 ? `+${tiltVal}°` : `${tiltVal}°`}
                  </span>
                  {tiltVal !== 0 && (
                    <button
                      type="button"
                      className={styles.clearTinyBtn}
                      aria-label="Reset tilt to 0 degrees"
                      onClick={() => patchStyle({ tilt: 0 })}
                    >
                      0°
                    </button>
                  )}
                </div>
              </div>
              <input
                id={`${idPrefix}-tilt`}
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={tiltVal}
                aria-valuetext={`${tiltVal} degrees`}
                className={styles.rangeInput}
                style={sliderVars(tiltVal, -12, 12)}
                onChange={(e) => patchStyle({ tilt: Number(e.target.value) })}
              />
            </div>

            <div className={styles.sliderRow}>
              <div className={styles.sliderHeader}>
                <label htmlFor={`${idPrefix}-bw`} className={styles.sliderLabel}>
                  Border Thickness
                </label>
                <div className={styles.sliderMeta}>
                  <span className={styles.valueBadge}>
                    {styleOverride?.borderWidth === undefined ? 'Theme' : `${borderWidthVal}px`}
                  </span>
                  {styleOverride?.borderWidth !== undefined && (
                    <button
                      type="button"
                      className={styles.clearTinyBtn}
                      aria-label="Reset border thickness"
                      onClick={() => patchStyle({ borderWidth: undefined })}
                    >
                      ↺
                    </button>
                  )}
                </div>
              </div>
              <input
                id={`${idPrefix}-bw`}
                type="range"
                min={0}
                max={12}
                step={1}
                value={borderWidthVal}
                aria-valuetext={`${borderWidthVal} pixels`}
                className={styles.rangeInput}
                style={sliderVars(borderWidthVal, 0, 12)}
                onChange={(e) => patchStyle({ borderWidth: Number(e.target.value) })}
              />
            </div>

            <div className={styles.section}>
              <span className={styles.sectionLabel}>Border Style</span>
              <div className={styles.pillWrap}>
                {BORDER_STYLE_CHOICES.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={styles.pillBtn}
                    aria-pressed={activeBorderStyle === b.id}
                    onClick={() => patchStyle({ borderStyle: b.id })}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.section}>
              <span className={styles.sectionLabel}>Shadow</span>
              <div className={styles.segmentedRow}>
                {SHADOW_CHOICES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={styles.pillBtn}
                    aria-pressed={activeShadow === s.id}
                    onClick={() => patchStyle({ shadow: s.id })}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ================= TAB 4: CORNER STICKER ================= */}
        {activeTab === 'sticker' && (
          <>
            <div className={styles.section}>
              <div className={styles.sectionHeader}>
                <span className={styles.sectionLabel}>Corner Sticker</span>
                {isApiConfigured && (
                  <button
                    type="button"
                    className={styles.headerBtn}
                    disabled={uploadingSticker}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploadingSticker ? 'Uploading…' : '+ Upload PNG'}
                  </button>
                )}
              </div>
              <div className={styles.pillWrap}>
                <button
                  type="button"
                  className={styles.pillBtn}
                  aria-pressed={activeSticker === 'default'}
                  onClick={() => patchStyle({ sticker: 'default' })}
                >
                  Match Theme
                </button>
                <button
                  type="button"
                  className={styles.pillBtn}
                  aria-pressed={activeSticker === 'none'}
                  onClick={() => patchStyle({ sticker: 'none' })}
                >
                  None
                </button>
                {isUploadedSticker && (
                  <span className={styles.pillBtn} aria-pressed="true">
                    Custom PNG ✓
                  </span>
                )}
              </div>
              {uploadError && <div className={styles.uploadStatus}>{uploadError}</div>}

              {isUploadedSticker && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <img
                    src={getCSSAssetUrl(activeSticker)}
                    alt="Uploaded corner sticker"
                    className={styles.stickerThumbImg}
                  />
                  <span className={styles.colorHint}>Using uploaded PNG on this window</span>
                </div>
              )}

              <div className={styles.stickerGrid}>
                {STARTER_STICKERS.map((s) => {
                  const src =
                    getStickerArtworkUrl(
                      s.id,
                      styleOverride?.titleBg ?? accentColor,
                      styleOverride?.borderColor ?? borderColor
                    ) ?? '';
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className={styles.stickerThumbBtn}
                      aria-label={s.label}
                      aria-pressed={activeSticker === s.id}
                      title={s.label}
                      onClick={() => patchStyle({ sticker: s.id })}
                    >
                      {src && (
                        <img
                          src={src}
                          alt=""
                          className={styles.stickerThumbImg}
                          draggable={false}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={styles.section}>
              <span className={styles.sectionLabel}>Sticker Corner</span>
              <div className={styles.segmentedRow}>
                {STICKER_CORNERS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={styles.pillBtn}
                    aria-pressed={activeStickerPos === c.id}
                    onClick={() => patchStyle({ stickerPosition: c.id })}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.sliderRow}>
              <div className={styles.sliderHeader}>
                <label htmlFor={`${idPrefix}-stickersize`} className={styles.sliderLabel}>
                  Sticker Size
                </label>
                <span className={styles.valueBadge}>{stickerSizeVal}px</span>
              </div>
              <input
                id={`${idPrefix}-stickersize`}
                type="range"
                min={22}
                max={72}
                step={2}
                value={stickerSizeVal}
                aria-valuetext={`${stickerSizeVal} pixels`}
                className={styles.rangeInput}
                style={sliderVars(stickerSizeVal, 22, 72)}
                onChange={(e) => patchStyle({ stickerSize: Number(e.target.value) })}
              />
            </div>
          </>
        )}
      </div>

      {/* Footer Actions */}
      <div className={styles.footer}>
        {feedback && (
          <div className={styles.feedbackNote} role="status" aria-live="polite">
            {feedback}
          </div>
        )}
        {item && (
          <button
            type="button"
            className={styles.publicBtn}
            aria-pressed={Boolean(item.isPublic)}
            onClick={() => updateItem(item.id, { isPublic: !item.isPublic })}
          >
            {item.isPublic
              ? '✓ Public — Shown Open on /@username'
              : 'Make Public (Show Open to Visitors)'}
          </button>
        )}
        <div className={styles.footerRow}>
          {windowsCount > 1 && (
            <button
              type="button"
              className={styles.footerBtn}
              onClick={() => {
                applyWindowStyleOverrideToAll(styleOverride ?? null);
                flashFeedback(
                  hasOverrides
                    ? `Applied style to all ${windowsCount} windows`
                    : `Reset all ${windowsCount} windows`
                );
              }}
              title="Apply this window's style to all open windows"
            >
              Apply to All
            </button>
          )}
          <button
            type="button"
            className={styles.footerBtn}
            onClick={handleOpenTargetedCss}
            title="Write raw Custom CSS targeting this exact window"
          >
            Edit CSS…
          </button>
          <button
            type="button"
            className={styles.footerBtn}
            onClick={() => {
              onClose();
              openAppearance('windows');
            }}
            title="Open global Window Settings in Appearance"
          >
            Global…
          </button>
        </div>
      </div>
    </dialog>,
    document.body
  );
}
