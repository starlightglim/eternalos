import { expect, test, describe } from 'vitest';
import { THEME_PRESETS } from './onboardingPresets';
import { getLuminance, isValidHexColor } from './colorUtils';
import { sanitizeCustomCSS } from './cssSanitizer';
import { resolveTokensFromAppearance, compileTokensToCSS } from '../tokens/tokenCompiler';
import type { CustomAppearance } from '../stores/appearanceStore';

/**
 * Preset readability matrix (Workstream 2, item 1).
 *
 * Every shipped theme preset must render legible chrome. These are the cheapest
 * quality signal to regress, so pin them: structural shape, valid colors, a
 * contrast floor on the authored text/background pairs, and a clean trip
 * through the token + custom-CSS pipelines.
 */

// WCAG contrast ratio. Title-bar text and icon labels are large/bold UI text,
// so 3.0:1 is the "not unreadable" floor (AA for large text / UI components).
const CONTRAST_FLOOR = 3.0;

function contrastRatio(a: string, b: string): number {
  const la = getLuminance(a);
  const lb = getLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/**
 * Extract concrete surface hex colors from a solid hex, rgba(), or CSS
 * linear-gradient() value, alpha-compositing translucent stops over `backdropHex`.
 */
function extractSurfaceHexColors(cssValue: string, backdropHex: string): string[] {
  if (isValidHexColor(cssValue)) return [cssValue];
  const [br, bg, bb] = parseHexRgb(backdropHex);
  const colors: string[] = [];

  for (const match of cssValue.matchAll(/#[0-9a-fA-F]{6}\b/g)) {
    colors.push(match[0]);
  }
  for (const match of cssValue.matchAll(
    /rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d*(?:\.\d+)?))?\s*\)/gi,
  )) {
    const r = Number(match[1]);
    const g = Number(match[2]);
    const b = Number(match[3]);
    const a = match[4] !== undefined && match[4] !== '' ? Number(match[4]) : 1;
    const cr = r * a + br * (1 - a);
    const cg = g * a + bg * (1 - a);
    const cb = b * a + bb * (1 - a);
    colors.push(rgbToHex(cr, cg, cb));
  }
  return colors;
}

// The text/background pairs a preset authors explicitly (window body text is
// derived to max contrast, so it needs no floor check here).
const TEXT_PAIRS: Array<{ label: string; fg: keyof CustomAppearance; bg: keyof CustomAppearance }> = [
  { label: 'title text on title bar', fg: 'titleBarTextColor', bg: 'titleBarBgColor' },
  { label: 'button text on button', fg: 'buttonTextColor', bg: 'buttonBgColor' },
  { label: 'icon label on desktop', fg: 'labelColor', bg: 'desktopColor' },
];

// "Ink" fields — text + accent — that must be a valid 6-digit hex (derived
// text-color transforms and contrast checks only work on hex). Background and
// border fields may intentionally be gradients/rgba (xp, frutigerAero), so they
// are deliberately NOT checked here.
const HEX_COLOR_FIELDS: (keyof CustomAppearance)[] = [
  'accentColor', 'titleBarTextColor', 'buttonTextColor', 'labelColor',
];

test('there are presets and their ids are unique', () => {
  expect(THEME_PRESETS.length).toBeGreaterThan(0);
  const ids = THEME_PRESETS.map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
});

describe.each(THEME_PRESETS.map((p) => [p.id, p] as const))('preset: %s', (_id, preset) => {
  test('has the required structural fields', () => {
    expect(preset.name).toBeTruthy();
    expect(preset.description).toBeTruthy();
    expect(preset.wallpaper).toBeTruthy();
    expect(preset.highlights).toHaveLength(3);
    for (const field of ['desktop', 'titleBar', 'window', 'accent', 'label'] as const) {
      expect(preset.preview[field]).toBeTruthy();
    }
  });

  test('solid-color fields are valid 6-digit hex', () => {
    const a = preset.appearance as Record<string, unknown>;
    for (const field of HEX_COLOR_FIELDS) {
      const value = a[field];
      if (typeof value === 'string') {
        expect(isValidHexColor(value), `${String(field)}="${value}"`).toBe(true);
      }
    }
  });

  test('authored text/background pairs (including gradient and glass stops) clear the contrast floor', () => {
    const a = preset.appearance as Record<string, unknown>;
    const desktopHexMatches =
      typeof a.desktopColor === 'string' ? [...a.desktopColor.matchAll(/#[0-9a-fA-F]{6}\b/g)] : [];
    const backdrop =
      typeof a.desktopColor === 'string' && isValidHexColor(a.desktopColor)
        ? a.desktopColor
        : desktopHexMatches.length > 0
          ? desktopHexMatches[desktopHexMatches.length - 1][0]
          : '#C0C0C0';

    for (const { label, fg, bg } of TEXT_PAIRS) {
      const fv = a[fg];
      const bv = a[bg];
      if (typeof fv === 'string' && typeof bv === 'string' && isValidHexColor(fv)) {
        const bgStops = extractSurfaceHexColors(bv, backdrop);
        expect(bgStops.length, `${label}: expected parseable color stops in "${bv}"`).toBeGreaterThan(0);
        for (const stopHex of bgStops) {
          const ratio = contrastRatio(fv, stopHex);
          expect(ratio, `${label}: ${fv} on ${stopHex} (from ${bv}) = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(
            CONTRAST_FLOOR
          );
        }
      }
    }

    // Also verify authored menuBar textColor/background token pairs when present
    const dt = a.designTokens as Record<string, unknown> | undefined;
    const menuFg = dt?.['menuBar.textColor'];
    const menuBg = dt?.['menuBar.background'];
    if (typeof menuFg === 'string' && typeof menuBg === 'string' && isValidHexColor(menuFg)) {
      const stops = extractSurfaceHexColors(menuBg, backdrop);
      expect(stops.length, `menuBar: expected parseable color stops in "${menuBg}"`).toBeGreaterThan(0);
      for (const stopHex of stops) {
        const ratio = contrastRatio(menuFg, stopHex);
        expect(ratio, `menuBar: ${menuFg} on ${stopHex} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(
          CONTRAST_FLOOR
        );
      }
    }
  });

  test('compiles through the token pipeline without throwing', () => {
    expect(() => {
      const tokens = resolveTokensFromAppearance(preset.appearance as Record<string, unknown>);
      compileTokensToCSS(tokens, preset.appearance.variants);
    }).not.toThrow();
  });

  test('any bundled customCSS survives sanitization and stays scoped', () => {
    const css = preset.appearance.customCSS;
    if (!css) return;
    const out = sanitizeCustomCSS(css);
    expect(out.length).toBeGreaterThan(0);
    // Scoping happened, and nothing slipped the scope or loads a remote asset.
    // (Exhaustive per-selector scope checks live in cssSanitizer.test.ts.)
    expect(out).toContain('.user-desktop');
    expect(out).not.toContain('@font-face');
    expect(out).not.toMatch(/url\(\s*['"]?(https?:|\/\/)/i);
  });
});
