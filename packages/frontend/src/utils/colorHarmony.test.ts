import { describe, expect, test } from 'vitest';
import {
  contrastRatio,
  generateHarmonizedAppearance,
  generateSurpriseAppearance,
  type HarmonyMood,
} from './colorHarmony';
import { compileTokensToCSS, resolveTokensFromAppearance } from '../tokens/tokenCompiler';

const SEEDS = ['#FF0000', '#00FF88', '#3B82F6', '#FACC15', '#111111', '#FAFAFA', '#EC4899'];
const MOODS: HarmonyMood[] = ['dark', 'light', 'glass', 'vivid'];

describe('colorHarmony generator', () => {
  test('guarantees WCAG AA (>= 4.5:1) contrast for title bar and buttons across seeds and moods', () => {
    for (const seed of SEEDS) {
      for (const mood of MOODS) {
        const theme = generateHarmonizedAppearance(seed, mood);
        expect(contrastRatio(theme.titleBarBgColor!, theme.titleBarTextColor!)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(theme.buttonBgColor!, theme.buttonTextColor!)).toBeGreaterThanOrEqual(4.5);
        if (theme.desktopColor && theme.desktopColor.startsWith('#')) {
          expect(contrastRatio(theme.desktopColor, theme.labelColor!)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  test('glass mood enables frosted glass blur token and compiles backdrop-filter rules', () => {
    const glass = generateHarmonizedAppearance('#0EA5E9', 'glass');
    expect(glass.designTokens?.['window.backdropBlur']).toBe(16);
    const compiled = compileTokensToCSS(resolveTokensFromAppearance(glass as Record<string, unknown>));
    expect(compiled.rules.join('\n')).toContain('backdrop-filter: blur(16px)');
  });

  test('wallpaper blur and dim tokens compile cleanly to a non-interactive overlay', () => {
    const compiled = compileTokensToCSS({
      'desktop.wallpaper.blur': 8,
      'desktop.wallpaper.dim': 35,
      'desktop.motion': 'snappy',
    });
    const css = compiled.rules.join('\n');
    expect(css).toContain('.user-desktop::before');
    expect(css).toContain('backdrop-filter: blur(8px)');
    expect(css).toContain('rgba(0, 0, 0, 0.35)');
    expect(compiled.cssVars.get('--eos-motion-ms')).toBe('90ms');
  });

  test('generateSurpriseAppearance returns valid hex seed, mood, and readable appearance', () => {
    const res = generateSurpriseAppearance(() => 0.42);
    expect(res.seedHex).toMatch(/^#[0-9A-F]{6}$/);
    expect(MOODS).toContain(res.mood);
    expect(contrastRatio(res.appearance.titleBarBgColor!, res.appearance.titleBarTextColor!)).toBeGreaterThanOrEqual(4.5);
  });
});
