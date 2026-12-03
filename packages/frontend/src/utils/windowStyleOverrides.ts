/**
 * Per-Window Style Overrides — Presets, Normalization & CSS Presentation
 *
 * Pure helpers shared by WindowChrome, WindowTitleBar, WindowStyleMenu,
 * windowStore, and unit tests.
 */

import type React from 'react';
import type { WindowStyleOverride } from '../types';
import {
  adjustColor,
  getContrastingTextColor,
  getSecondaryTextColor,
  hexToRgb,
  isDarkColor,
} from './colorUtils';
import { FONT_CATALOG, isValidFontId } from './fontCatalog';

export interface WindowLookPreset {
  id: string;
  label: string;
  swatchBg: string;
  swatchTitle: string;
  swatchBorder: string;
  swatchText: string;
  /** `null` resets the window to match the global theme */
  override: WindowStyleOverride | null;
}

export const WINDOW_LOOK_PRESETS: WindowLookPreset[] = [
  {
    id: 'default',
    label: 'Match Theme',
    swatchBg: '#f4f4f6',
    swatchTitle: '#d4d6dc',
    swatchBorder: '#666b75',
    swatchText: '#1f2328',
    override: null,
  },
  {
    id: 'sticky',
    label: 'Sticky Note',
    swatchBg: '#fff6b3',
    swatchTitle: '#f2df74',
    swatchBorder: '#d6ba49',
    swatchText: '#3b2c12',
    override: {
      bgColor: '#fff6b3',
      textColor: '#3b2c12',
      titleBarStyle: 'flat',
      titleBg: '#f2df74',
      titleTextColor: '#4c3810',
      borderColor: '#d6ba49',
      borderWidth: 1,
      borderStyle: 'solid',
      radius: 4,
      shadow: 'soft',
      tilt: -1.5,
    },
  },
  {
    id: 'glass',
    label: 'Frosted Glass',
    swatchBg: '#e8f4ff',
    swatchTitle: '#ffffff',
    swatchBorder: '#b8d7f5',
    swatchText: '#18304a',
    override: {
      bgColor: '#ffffff',
      textColor: '#182433',
      titleBarStyle: 'flat',
      titleBg: '#eef5fc',
      titleTextColor: '#182433',
      borderColor: '#c8def2',
      borderWidth: 1,
      borderStyle: 'solid',
      radius: 14,
      blur: 14,
      shadow: 'soft',
    },
  },
  {
    id: 'terminal',
    label: 'Midnight Glow',
    swatchBg: '#131620',
    swatchTitle: '#0d1018',
    swatchBorder: '#3ee082',
    swatchText: '#86f5b0',
    override: {
      bgColor: '#131620',
      textColor: '#86f5b0',
      titleBarStyle: 'flat',
      titleBg: '#0d1018',
      titleTextColor: '#86f5b0',
      borderColor: '#3ee082',
      borderWidth: 1,
      borderStyle: 'solid',
      radius: 6,
      shadow: 'glow',
      font: 'spaceMono',
    },
  },
  {
    id: 'polaroid',
    label: 'Polaroid',
    swatchBg: '#fffdf8',
    swatchTitle: '#ebe6dc',
    swatchBorder: '#c9c2b6',
    swatchText: '#3f3a36',
    override: {
      frame: 'polaroid',
      shadow: 'soft',
      tilt: -2,
    },
  },
  {
    id: 'frameless',
    label: 'Borderless',
    swatchBg: '#ffffff',
    swatchTitle: '#ffffff',
    swatchBorder: '#cfd4dc',
    swatchText: '#22262c',
    override: {
      frame: 'frameless',
      radius: 12,
      shadow: 'soft',
    },
  },
  {
    id: 'chrome',
    label: 'Y2K Gradient',
    swatchBg: '#f0f5ff',
    swatchTitle: '#4c84e8',
    swatchBorder: '#2c52a8',
    swatchText: '#16274d',
    override: {
      titleBarStyle: 'gradient',
      titleBg: '#6aa7ff',
      titleBgEnd: '#24489e',
      titleTextColor: '#ffffff',
      bgColor: '#f0f5ff',
      textColor: '#16274d',
      borderColor: '#2c52a8',
      borderWidth: 2,
      borderStyle: 'solid',
      radius: 6,
      shadow: 'soft',
    },
  },
  {
    id: 'coquette',
    label: 'Coquette Lace',
    swatchBg: '#fff7fa',
    swatchTitle: '#ffd6e6',
    swatchBorder: '#d96b96',
    swatchText: '#4a2135',
    override: {
      frame: 'lace',
      bgColor: '#fff7fa',
      textColor: '#4a2135',
      titleBarStyle: 'flat',
      titleBg: '#ffd6e6',
      titleTextColor: '#662442',
      borderColor: '#d96b96',
      sticker: 'builtin:bow',
      stickerPosition: 'top-right',
    },
  },
];

export const QUICK_BG_SWATCHES = [
  { label: 'White', hex: '#ffffff' },
  { label: 'Warm Cream', hex: '#fbf6ea' },
  { label: 'Sticky Yellow', hex: '#fff6b3' },
  { label: 'Blush Pink', hex: '#ffe8f0' },
  { label: 'Sky Mist', hex: '#e6f3ff' },
  { label: 'Soft Mint', hex: '#e5faef' },
  { label: 'Lavender', hex: '#f1eaff' },
  { label: 'Charcoal', hex: '#1c1f29' },
  { label: 'Obsidian', hex: '#0f1117' },
];

export const QUICK_TITLE_SWATCHES = [
  { label: 'Cobalt', hex: '#3b82f6' },
  { label: 'Sakura', hex: '#f48fb1' },
  { label: 'Butter', hex: '#f2df74' },
  { label: 'Sage', hex: '#6ee7b7' },
  { label: 'Lilac', hex: '#a78bfa' },
  { label: 'Coral', hex: '#fb7185' },
  { label: 'Ink', hex: '#18181b' },
  { label: 'Parchment', hex: '#efe7d6' },
];

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

function cleanHex(value?: string): string | undefined {
  if (!value || typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : undefined;
}

function expandShortHex(hex: string): string {
  if (/^#[0-9a-fA-F]{3}$/.test(hex)) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }
  return hex.slice(0, 7);
}

function hexToRgba(hex: string, alpha: number): string | null {
  const rgb = hexToRgb(expandShortHex(hex));
  if (!rgb) return null;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

/**
 * Strip default/no-op entries and clamp numbers so persisted overrides stay lean.
 * Returns `undefined` when nothing overrides the global theme.
 */
export function normalizeWindowStyleOverride(
  raw: Partial<WindowStyleOverride> | undefined | null
): WindowStyleOverride | undefined {
  if (!raw) return undefined;
  const out: WindowStyleOverride = {};

  if (raw.frame && raw.frame !== 'default') out.frame = raw.frame;
  if (raw.titleBarStyle && raw.titleBarStyle !== 'default') {
    out.titleBarStyle = raw.titleBarStyle;
  }
  if (typeof raw.caption === 'string') {
    const trimmed = raw.caption.trim().slice(0, 80);
    if (trimmed) out.caption = trimmed;
  }

  const bgColor = cleanHex(raw.bgColor);
  if (bgColor) out.bgColor = bgColor;
  const textColor = cleanHex(raw.textColor);
  if (textColor) out.textColor = textColor;
  const titleBg = cleanHex(raw.titleBg);
  if (titleBg) out.titleBg = titleBg;
  const titleBgEnd = cleanHex(raw.titleBgEnd);
  if (titleBgEnd) out.titleBgEnd = titleBgEnd;
  const titleTextColor = cleanHex(raw.titleTextColor);
  if (titleTextColor) out.titleTextColor = titleTextColor;
  const borderColor = cleanHex(raw.borderColor);
  if (borderColor) out.borderColor = borderColor;

  if (typeof raw.radius === 'number' && Number.isFinite(raw.radius)) {
    out.radius = Math.max(0, Math.min(32, Math.round(raw.radius)));
  }
  if (typeof raw.borderWidth === 'number' && Number.isFinite(raw.borderWidth)) {
    out.borderWidth = Math.max(0, Math.min(12, Math.round(raw.borderWidth)));
  }
  if (raw.borderStyle && raw.borderStyle !== 'default') {
    out.borderStyle = raw.borderStyle;
  }
  if (raw.shadow && raw.shadow !== 'default') {
    out.shadow = raw.shadow;
  }
  if (typeof raw.opacity === 'number' && Number.isFinite(raw.opacity)) {
    const clamped = Math.round(Math.max(0.35, Math.min(1, raw.opacity)) * 100) / 100;
    if (clamped < 1) out.opacity = clamped;
  }
  if (typeof raw.blur === 'number' && Number.isFinite(raw.blur)) {
    const clamped = Math.max(0, Math.min(24, Math.round(raw.blur)));
    if (clamped > 0) out.blur = clamped;
  }
  if (raw.font && isValidFontId(raw.font)) {
    out.font = raw.font;
  }
  if (raw.sticker && raw.sticker !== 'default') {
    out.sticker = raw.sticker;
  }
  if (raw.stickerPosition && raw.stickerPosition !== 'default') {
    out.stickerPosition = raw.stickerPosition;
  }
  if (typeof raw.stickerSize === 'number' && Number.isFinite(raw.stickerSize)) {
    out.stickerSize = Math.max(22, Math.min(72, Math.round(raw.stickerSize)));
  }
  if (typeof raw.tilt === 'number' && Number.isFinite(raw.tilt)) {
    const clamped = Math.round(Math.max(-12, Math.min(12, raw.tilt)) * 2) / 2;
    if (clamped !== 0) out.tilt = clamped;
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

export interface WindowOverridePresentation {
  isGlass: boolean;
  hasCustomRadius: boolean;
  styles: React.CSSProperties & Record<string, string | number | undefined>;
}

/**
 * Translate a `WindowStyleOverride` into CSS custom properties and inline rules
 * applied directly on the outer `.window` element.
 */
export function buildWindowOverridePresentation(
  styleOverride: WindowStyleOverride | undefined,
  themeColors: {
    accentColor?: string;
    borderColor?: string;
    windowBg?: string;
  },
  isPatternFrame: boolean
): WindowOverridePresentation {
  const css: React.CSSProperties & Record<string, string | number | undefined> = {};
  if (!styleOverride) {
    return { isGlass: false, hasCustomRadius: false, styles: css };
  }

  const isFramelessOrPolaroid =
    styleOverride.frame === 'frameless' || styleOverride.frame === 'polaroid';
  const blur = styleOverride.blur && styleOverride.blur > 0 ? styleOverride.blur : 0;
  const isGlass = blur > 0 && styleOverride.frame !== 'polaroid';

  if (styleOverride.tilt) {
    css.transform = `rotate(${styleOverride.tilt}deg)`;
  }

  if (typeof styleOverride.opacity === 'number' && styleOverride.opacity < 1) {
    css.opacity = styleOverride.opacity;
  }

  // --- Window Background & Auto-Contrast Surface Tokens ---
  const bgHex = cleanHex(styleOverride.bgColor);
  const explicitText = cleanHex(styleOverride.textColor);
  const derivedText = explicitText ?? (bgHex ? getContrastingTextColor(expandShortHex(bgHex)) : undefined);

  if (isGlass) {
    const glassBaseHex = bgHex ?? cleanHex(themeColors.windowBg) ?? '#ffffff';
    const glassAlpha = isDarkColor(expandShortHex(glassBaseHex)) ? 0.68 : 0.7;
    const glassFill = hexToRgba(glassBaseHex, glassAlpha) ?? 'rgba(255, 255, 255, 0.7)';
    const chromeFill = hexToRgba(glassBaseHex, Math.min(0.86, glassAlpha + 0.14)) ?? glassFill;
    css.background = glassFill;
    css.backdropFilter = `blur(${blur}px) saturate(1.25)`;
    css.WebkitBackdropFilter = `blur(${blur}px) saturate(1.25)`;
    css['--eos-win-glass-bg'] = glassFill;
    css['--surface-chrome'] = chromeFill;
    css['--platinum'] = chromeFill;
  } else if (bgHex) {
    const fullBg = expandShortHex(bgHex);
    const darkBg = isDarkColor(fullBg);
    const chromeTone = adjustColor(fullBg, darkBg ? 8 : -7);
    const raisedTone = adjustColor(fullBg, darkBg ? 12 : 4);
    css.background = bgHex;
    css['--window-bg'] = bgHex;
    css['--surface'] = bgHex;
    css['--surface-raised'] = raisedTone;
    css['--surface-chrome'] = chromeTone;
    css['--platinum'] = chromeTone;
    css['--highlight'] = adjustColor(fullBg, darkBg ? 18 : 10);
    css['--shadow'] = adjustColor(fullBg, darkBg ? -18 : -24);
  }

  if (derivedText) {
    const muted = explicitText
      ? `color-mix(in srgb, ${explicitText} 68%, transparent)`
      : bgHex
        ? getSecondaryTextColor(expandShortHex(bgHex))
        : undefined;
    css.color = derivedText;
    css['--window-text-color'] = derivedText;
    css['--text'] = derivedText;
    css['--text-color'] = derivedText;
    if (muted) {
      css['--window-text-secondary'] = muted;
      css['--text-muted'] = muted;
    }
  }

  // --- Title Bar Colors & Gradient ---
  const titleBg = cleanHex(styleOverride.titleBg);
  const titleBgEnd = cleanHex(styleOverride.titleBgEnd);
  const explicitTitleText = cleanHex(styleOverride.titleTextColor);

  if (titleBg) {
    const fullTitle = expandShortHex(titleBg);
    const inactiveTone = adjustColor(fullTitle, isDarkColor(fullTitle) ? 10 : -8);
    css['--title-bar-active'] = titleBg;
    css['--title-bar-inactive'] = inactiveTone;
    css['--eos-titlebar-gradient-start'] = titleBg;
    css['--eos-titlebar-gradient-end'] =
      titleBgEnd ?? adjustColor(fullTitle, isDarkColor(fullTitle) ? -22 : -28);
  } else if (titleBgEnd) {
    css['--eos-titlebar-gradient-end'] = titleBgEnd;
  }

  const effectiveTitleText =
    explicitTitleText ?? (titleBg ? getContrastingTextColor(expandShortHex(titleBg)) : undefined);
  if (effectiveTitleText) {
    css['--appearance-title-text'] = effectiveTitleText;
  }

  // --- Border Color, Width, Style & Corner Radius ---
  const borderHex = cleanHex(styleOverride.borderColor);
  if (borderHex) {
    css['--border'] = borderHex;
    css['--control-border'] = borderHex;
    if (!isPatternFrame && !isFramelessOrPolaroid) {
      css.borderColor = borderHex;
    }
  }

  if (typeof styleOverride.borderWidth === 'number' && !isPatternFrame && !isFramelessOrPolaroid) {
    css['--eos-window-border-width'] = `${styleOverride.borderWidth}px`;
    css.borderWidth = styleOverride.borderWidth;
    if (styleOverride.borderWidth === 0) {
      css.borderStyle = 'none';
    }
  }

  if (
    styleOverride.borderStyle &&
    styleOverride.borderStyle !== 'default' &&
    !isPatternFrame &&
    !isFramelessOrPolaroid
  ) {
    css['--eos-window-border-style'] = styleOverride.borderStyle;
    css.borderStyle = styleOverride.borderStyle;
  }

  const hasCustomRadius =
    typeof styleOverride.radius === 'number' && !isPatternFrame && styleOverride.frame !== 'polaroid';
  if (hasCustomRadius) {
    css.borderRadius = styleOverride.radius;
    css['--eos-window-inner-radius'] = `${Math.max(0, styleOverride.radius! - 1)}px`;
  }

  // --- Shadow ---
  if (styleOverride.shadow && styleOverride.shadow !== 'default') {
    if (styleOverride.shadow === 'none') {
      css.boxShadow = 'none';
    } else if (styleOverride.shadow === 'retro') {
      css.boxShadow = '4px 4px 0 rgba(0, 0, 0, 0.42)';
    } else if (styleOverride.shadow === 'soft') {
      css.boxShadow = '0 14px 36px rgba(0, 0, 0, 0.24), 0 3px 10px rgba(0, 0, 0, 0.12)';
    } else if (styleOverride.shadow === 'glow') {
      const glowColor =
        borderHex ??
        titleBg ??
        cleanHex(themeColors.accentColor) ??
        cleanHex(themeColors.borderColor) ??
        '#60a5fa';
      const glowOuter = hexToRgba(glowColor, 0.55) ?? glowColor;
      const glowInner = hexToRgba(glowColor, 0.35) ?? glowColor;
      css.boxShadow = `0 0 0 1px ${glowOuter}, 0 0 24px ${glowOuter}, 0 0 8px ${glowInner}`;
    }
  }

  // --- Typography ---
  if (styleOverride.font && FONT_CATALOG[styleOverride.font]) {
    const family = FONT_CATALOG[styleOverride.font].family;
    css['--font-chicago'] = family;
    css['--font-geneva'] = family;
    css['--font-monaco'] = family;
  }

  return { isGlass, hasCustomRadius, styles: css };
}

/**
 * Build a safe Custom CSS starter snippet targeting a specific window by its
 * `eos-name` attribute (or `title` fallback).
 */
export function buildWindowCssStarterSnippet(eosName?: string, title?: string): string {
  const rawName = (eosName || title || 'window').replace(/["\\\r\n]/g, '').trim() || 'window';
  return [
    `/* Custom style for "${rawName}" */`,
    `.window[eos-name="${rawName}"] {`,
    `  /* Example: border-radius: 14px; box-shadow: 0 16px 40px rgba(0,0,0,0.3); */`,
    `}`,
    ``,
    `.window[eos-name="${rawName}"] [eos-part="titlebar"] {`,
    `  /* Example: background: linear-gradient(90deg, #ff7eb3, #8e7dff); */`,
    `}`,
  ].join('\n');
}
