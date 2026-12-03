import { describe, expect, it } from 'vitest';
import {
  WINDOW_LOOK_PRESETS,
  buildWindowCssStarterSnippet,
  buildWindowOverridePresentation,
  normalizeWindowStyleOverride,
} from './windowStyleOverrides';

describe('windowStyleOverrides', () => {
  it('strips default and empty values during normalization', () => {
    expect(
      normalizeWindowStyleOverride({
        frame: 'default',
        titleBarStyle: 'default',
        borderStyle: 'default',
        shadow: 'default',
        sticker: 'default',
        stickerPosition: 'default',
        opacity: 1,
        blur: 0,
        tilt: 0,
        caption: '   ',
        bgColor: '',
        font: 'not-a-real-font',
      })
    ).toBeUndefined();
  });

  it('clamps numeric bounds and validates hex colors', () => {
    const normalized = normalizeWindowStyleOverride({
      bgColor: '#1a1b26',
      textColor: 'javascript:alert(1)',
      radius: 99,
      borderWidth: -5,
      opacity: 0.1,
      blur: 40,
      stickerSize: 120,
      tilt: -25,
      font: 'spaceMono',
    });

    expect(normalized).toEqual({
      bgColor: '#1a1b26',
      radius: 32,
      borderWidth: 0,
      opacity: 0.35,
      blur: 24,
      stickerSize: 72,
      tilt: -12,
      font: 'spaceMono',
    });
  });

  it('derives light auto-contrast text on dark backgrounds and sets font variables', () => {
    const res = buildWindowOverridePresentation(
      {
        bgColor: '#131620',
        titleBg: '#0d1018',
        borderColor: '#3ee082',
        shadow: 'glow',
        font: 'spaceMono',
        radius: 10,
      },
      {},
      false
    );

    expect(res.isGlass).toBe(false);
    expect(res.hasCustomRadius).toBe(true);
    expect(res.styles['--window-text-color']).toBe('#FFFFFF');
    expect(res.styles['--appearance-title-text']).toBe('#FFFFFF');
    expect(res.styles['--font-chicago']).toContain('Space Mono');
    expect(res.styles['--font-geneva']).toContain('Space Mono');
    expect(res.styles['--font-monaco']).toContain('Space Mono');
    expect(res.styles.boxShadow).toContain('rgba(62, 224, 130');
    expect(res.styles.borderRadius).toBe(10);
  });

  it('enables single-layer frosted glass when blur > 0', () => {
    const res = buildWindowOverridePresentation(
      {
        bgColor: '#ffffff',
        blur: 14,
        opacity: 0.9,
      },
      {},
      false
    );

    expect(res.isGlass).toBe(true);
    expect(res.styles.backdropFilter).toBe('blur(14px) saturate(1.25)');
    expect(res.styles.background).toBe('rgba(255, 255, 255, 0.7)');
    expect(res.styles.opacity).toBe(0.9);
  });

  it('keeps every built-in look preset normalized and valid', () => {
    for (const preset of WINDOW_LOOK_PRESETS) {
      if (preset.override === null) continue;
      const normalized = normalizeWindowStyleOverride(preset.override);
      expect(normalized).toEqual(preset.override);
    }
  });

  it('builds a safe targeted CSS snippet from eos-name', () => {
    const css = buildWindowCssStarterSnippet('Quick "Note".txt\n', 'Fallback');
    expect(css).toContain('.window[eos-name="Quick Note.txt"]');
    expect(css).not.toContain('\n"]');
  });
});
