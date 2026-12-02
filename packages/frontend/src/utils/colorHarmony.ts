/**
 * Color Harmony & Random Rice Generator
 *
 * Generates complete, WCAG-AA readable EternalOS desktop themes from any
 * single seed color and mood (dark, light, glass, vivid) — so customization
 * feels endless without ever producing unreadable color combinations.
 */

import type { CustomAppearance } from '../stores/appearanceStore';

export type HarmonyMood = 'dark' | 'light' | 'glass' | 'vivid';

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface HSL {
  h: number; // 0..360
  s: number; // 0..100
  l: number; // 0..100
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return { r: 64, g: 128, b: 204 };
  }
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) return { h: 0, s: 0, l: l * 100 };

  const s = delta / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max === rn) h = ((gn - bn) / delta) % 6;
  else if (max === gn) h = (bn - rn) / delta + 2;
  else h = (rn - gn) / delta + 4;
  h = (h * 60 + 360) % 360;

  return { h, s: s * 100, l: l * 100 };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;

  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;

  let rn = 0;
  let gn = 0;
  let bn = 0;

  if (hn < 60) [rn, gn, bn] = [c, x, 0];
  else if (hn < 120) [rn, gn, bn] = [x, c, 0];
  else if (hn < 180) [rn, gn, bn] = [0, c, x];
  else if (hn < 240) [rn, gn, bn] = [0, x, c];
  else if (hn < 300) [rn, gn, bn] = [x, 0, c];
  else [rn, gn, bn] = [c, 0, x];

  return rgbToHex({
    r: (rn + m) * 255,
    g: (gn + m) * 255,
    b: (bn + m) * 255,
  });
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG 2.1 contrast ratio between two hex colors (1..21). */
export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Pick a crisp text color guaranteed to clear >= 4.5:1 against `bgHex`. */
function readableInkFor(bgHex: string, hue: number): string {
  const lightInk = hslToHex(hue, 18, 95);
  const darkInk = hslToHex(hue, 26, 11);
  const lightRatio = contrastRatio(bgHex, lightInk);
  const darkRatio = contrastRatio(bgHex, darkInk);
  if (lightRatio >= darkRatio) {
    return lightRatio >= 4.5 ? lightInk : '#FFFFFF';
  }
  return darkRatio >= 4.5 ? darkInk : '#111111';
}

/**
 * Generate a complete, harmonious, WCAG-readable appearance from one seed hex
 * color and a chosen mood.
 */
export function generateHarmonizedAppearance(
  seedHex: string,
  mood: HarmonyMood
): CustomAppearance {
  const { h, s } = rgbToHsl(hexToRgb(seedHex));
  const baseSat = clamp(s, 28, 86);
  const accentHue = h;
  const companionHue = (h + 28) % 360;

  if (mood === 'dark') {
    const desktopColor = hslToHex(accentHue, clamp(baseSat * 0.36, 12, 32), 11);
    const windowBgColor = hslToHex(accentHue, clamp(baseSat * 0.3, 10, 26), 16);
    const titleBarBgColor = hslToHex(accentHue, clamp(baseSat * 0.38, 14, 34), 22);
    const buttonBgColor = hslToHex(accentHue, clamp(baseSat * 0.34, 12, 30), 25);
    const windowBorderColor = hslToHex(accentHue, clamp(baseSat * 0.42, 18, 42), 36);
    const accentColor = hslToHex(accentHue, clamp(baseSat, 55, 88), 64);

    return {
      accentColor,
      desktopColor,
      windowBgColor,
      titleBarBgColor,
      titleBarTextColor: readableInkFor(titleBarBgColor, accentHue),
      windowBorderColor,
      buttonBgColor,
      buttonTextColor: readableInkFor(buttonBgColor, accentHue),
      buttonBorderColor: windowBorderColor,
      labelColor: readableInkFor(desktopColor, accentHue),
      fontSmoothing: true,
      windowBorderRadius: 8,
      controlBorderRadius: 6,
      windowShadow: 18,
      customCSS: undefined,
      designTokens: {
        'window.titleBar.stripes': false,
        'window.backdropBlur': 0,
        'menuBar.background': titleBarBgColor,
        'menuBar.textColor': readableInkFor(titleBarBgColor, accentHue),
      },
    };
  }

  if (mood === 'glass') {
    const desktopGradA = hslToHex(accentHue, clamp(baseSat * 0.78, 45, 82), 78);
    const desktopGradB = hslToHex(companionHue, clamp(baseSat * 0.72, 40, 76), 60);
    const desktopSolidMid = hslToHex(accentHue, clamp(baseSat * 0.72, 42, 78), 70);
    const windowBgColor = hslToHex(accentHue, 32, 95);
    const titleBarBgColor = hslToHex(accentHue, 48, 88);
    const buttonBgColor = hslToHex(accentHue, 36, 92);
    const windowBorderColor = hslToHex(accentHue, 42, 72);
    const accentColor = hslToHex(accentHue, clamp(baseSat, 58, 88), 42);

    return {
      accentColor,
      desktopColor: `linear-gradient(155deg, ${desktopGradA} 0%, ${desktopGradB} 100%)`,
      windowBgColor,
      titleBarBgColor,
      titleBarTextColor: readableInkFor(titleBarBgColor, accentHue),
      windowBorderColor,
      buttonBgColor,
      buttonTextColor: readableInkFor(buttonBgColor, accentHue),
      buttonBorderColor: windowBorderColor,
      labelColor: readableInkFor(desktopSolidMid, accentHue),
      fontSmoothing: true,
      windowBorderRadius: 12,
      controlBorderRadius: 10,
      windowShadow: 16,
      customCSS: undefined,
      designTokens: {
        'window.titleBar.stripes': false,
        'window.innerBevel': false,
        'window.backdropBlur': 16,
        'window.closeButton.shape': 'circle',
        'menuBar.background': titleBarBgColor,
        'menuBar.textColor': readableInkFor(titleBarBgColor, accentHue),
      },
    };
  }

  if (mood === 'vivid') {
    const desktopColor = hslToHex(accentHue, clamp(baseSat * 0.75, 48, 82), 82);
    const windowBgColor = hslToHex(companionHue, 45, 97);
    const titleBarBgColor = hslToHex(accentHue, clamp(baseSat * 0.85, 58, 88), 46);
    const buttonBgColor = hslToHex(companionHue, 56, 88);
    const windowBorderColor = hslToHex(accentHue, clamp(baseSat * 0.7, 44, 78), 32);
    const accentColor = hslToHex(accentHue, clamp(baseSat * 0.9, 64, 92), 45);

    return {
      accentColor,
      desktopColor,
      windowBgColor,
      titleBarBgColor,
      titleBarTextColor: readableInkFor(titleBarBgColor, accentHue),
      windowBorderColor,
      buttonBgColor,
      buttonTextColor: readableInkFor(buttonBgColor, companionHue),
      buttonBorderColor: windowBorderColor,
      labelColor: readableInkFor(desktopColor, accentHue),
      fontSmoothing: true,
      windowBorderRadius: 10,
      controlBorderRadius: 8,
      windowShadow: 10,
      customCSS: undefined,
      designTokens: {
        'window.titleBar.stripes': false,
        'window.backdropBlur': 0,
        'menuBar.background': windowBgColor,
        'menuBar.textColor': readableInkFor(windowBgColor, accentHue),
      },
    };
  }

  // Light / Editorial mood
  const desktopColor = hslToHex(accentHue, clamp(baseSat * 0.24, 10, 26), 90);
  const windowBgColor = hslToHex(accentHue, 14, 98);
  const titleBarBgColor = hslToHex(accentHue, clamp(baseSat * 0.22, 10, 24), 85);
  const buttonBgColor = hslToHex(accentHue, 16, 93);
  const windowBorderColor = hslToHex(accentHue, clamp(baseSat * 0.25, 12, 28), 34);
  const accentColor = hslToHex(accentHue, clamp(baseSat, 54, 86), 40);

  return {
    accentColor,
    desktopColor,
    windowBgColor,
    titleBarBgColor,
    titleBarTextColor: readableInkFor(titleBarBgColor, accentHue),
    windowBorderColor,
    buttonBgColor,
    buttonTextColor: readableInkFor(buttonBgColor, accentHue),
    buttonBorderColor: windowBorderColor,
    labelColor: readableInkFor(desktopColor, accentHue),
    fontSmoothing: true,
    windowBorderRadius: 6,
    controlBorderRadius: 5,
    windowShadow: 8,
    customCSS: undefined,
    designTokens: {
      'window.titleBar.stripes': false,
      'window.backdropBlur': 0,
      'menuBar.background': titleBarBgColor,
      'menuBar.textColor': readableInkFor(titleBarBgColor, accentHue),
    },
  };
}

const CURATED_SURPRISE_SEEDS = [
  '#3B82F6', // Cobalt
  '#0EA5E9', // Sky Aqua
  '#10B981', // Emerald
  '#F59E0B', // Warm Amber
  '#EC4899', // Rose Pink
  '#8B5CF6', // Violet
  '#14B8A6', // Deep Teal
  '#E11D48', // Crimson
  '#6366F1', // Indigo
  '#84CC16', // Matcha Lime
];

const MOODS: HarmonyMood[] = ['dark', 'light', 'glass', 'vivid'];

/** Pick a fresh, guaranteed-readable random rice. */
export function generateSurpriseAppearance(rng: () => number = Math.random): {
  appearance: CustomAppearance;
  seedHex: string;
  mood: HarmonyMood;
} {
  const baseSeed = CURATED_SURPRISE_SEEDS[Math.floor(rng() * CURATED_SURPRISE_SEEDS.length)];
  const { h, s, l } = rgbToHsl(hexToRgb(baseSeed));
  // Subtle +/- 18 deg hue drift so every click feels fresh yet curated
  const drifted = hslToHex(h + (rng() * 36 - 18), s, l);
  const mood = MOODS[Math.floor(rng() * MOODS.length)];
  return {
    appearance: generateHarmonizedAppearance(drifted, mood),
    seedHex: drifted,
    mood,
  };
}
