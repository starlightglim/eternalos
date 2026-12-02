import { expect, test, describe, beforeAll, afterAll, vi, beforeEach, afterEach } from 'vitest';
import { resolveTokensFromAppearance, compileTokensToCSS, isFirstPartyAssetUrl } from './tokenCompiler';
import { getContrastingTextColor, getSecondaryTextColor } from '../utils/colorUtils';

/**
 * Token compiler — the heart of the customization pipeline. These exercise the
 * pure appearance → tokens → CSS transform directly (no DOM). The compiler's
 * correctness is what the whole "customization round-trip" rests on.
 */

describe('resolveTokensFromAppearance', () => {
  test('maps a legacy profile field to its token path', () => {
    const tokens = resolveTokensFromAppearance({ accentColor: '#FF0000' });
    expect(tokens['color.accent']).toBe('#FF0000');
  });

  test('merges the designTokens blob by token path', () => {
    const tokens = resolveTokensFromAppearance({
      accentColor: '#FF0000',
      designTokens: { 'window.titleBar.background': '#123456' },
    });
    expect(tokens['color.accent']).toBe('#FF0000');
    expect(tokens['window.titleBar.background']).toBe('#123456');
  });

  test('ignores undefined fields and non-appearance keys', () => {
    const tokens = resolveTokensFromAppearance({ accentColor: undefined, username: 'bob' });
    expect('color.accent' in tokens).toBe(false);
    expect(Object.values(tokens)).not.toContain('bob');
  });
});

describe('compileTokensToCSS — CSS variables', () => {
  test('a color token sets all of its CSS vars', () => {
    const { cssVars } = compileTokensToCSS({ 'color.accent': '#FF0000' });
    expect(cssVars.get('--selection')).toBe('#FF0000');
    expect(cssVars.get('--accent')).toBe('#FF0000');
  });

  test('derived text colors are computed from a hex background', () => {
    const { cssVars } = compileTokensToCSS({ 'color.windowBg': '#000000' });
    expect(cssVars.get('--window-bg')).toBe('#000000');
    expect(cssVars.get('--window-text-color')).toBe(getContrastingTextColor('#000000')); // #FFFFFF
    expect(cssVars.get('--window-text-secondary')).toBe(getSecondaryTextColor('#000000'));
  });

  test('a light background derives dark text', () => {
    const { cssVars } = compileTokensToCSS({ 'color.windowBg': '#FFFFFF' });
    expect(cssVars.get('--window-text-color')).toBe('#000000');
  });

  test('derived transforms are SKIPPED for non-hex values (gradients/rgba)', () => {
    // The raw var is still set, but the derived text var must not be computed
    // from a value the luminance math can't read — it would otherwise emit a
    // bogus text color.
    const { cssVars } = compileTokensToCSS({ 'color.accent': 'linear-gradient(#fff, #000)' });
    expect(cssVars.get('--accent')).toBe('linear-gradient(#fff, #000)');
    expect(cssVars.has('--selection-text')).toBe(false);
  });
});

describe('compileTokensToCSS — numeric CSS variable units', () => {
  test('appends px units so --menu-bar-height and --icon-size produce valid CSS lengths', () => {
    const { cssVars } = compileTokensToCSS({
      'menuBar.height': 26,
      'window.titleBar.height': 28,
      'window.border.width': 3,
      'icon.size': 42,
      'icon.labelSize': 11,
    });
    expect(cssVars.get('--menu-bar-height')).toBe('26px');
    expect(cssVars.get('--eos-titlebar-height')).toBe('28px');
    expect(cssVars.get('--eos-window-border-width')).toBe('3px');
    expect(cssVars.get('--icon-size')).toBe('42px');
    expect(cssVars.get('--eos-icon-label-size')).toBe('11px');
  });
});

describe('compileTokensToCSS — body styles (font smoothing)', () => {
  test('enabled → antialiased', () => {
    const { bodyStyles } = compileTokensToCSS({ 'typography.fontSmoothing': true });
    expect(bodyStyles.get('-webkit-font-smoothing')).toBe('antialiased');
    expect(bodyStyles.get('-moz-osx-font-smoothing')).toBe('grayscale');
  });

  test('disabled → none (pixel-crisp retro fonts)', () => {
    const { bodyStyles } = compileTokensToCSS({ 'typography.fontSmoothing': false });
    expect(bodyStyles.get('-webkit-font-smoothing')).toBe('none');
  });
});

describe('compileTokensToCSS — window opacity', () => {
  test('opacity < 100 makes the window translucent', () => {
    const { rules } = compileTokensToCSS({ 'window.opacity': 90 });
    const joined = rules.join('\n');
    expect(joined).toContain('.windowInner { opacity: 0.9; }');
    expect(joined).toContain('background: transparent;');
  });

  test('opacity 100 emits no translucency rules', () => {
    const { rules } = compileTokensToCSS({ 'window.opacity': 100 });
    expect(rules.join('\n')).not.toContain('opacity:');
  });

  test('very low opacity is clamped to a floor of 0.3', () => {
    const { rules } = compileTokensToCSS({ 'window.opacity': 5 });
    expect(rules.join('\n')).toContain('opacity: 0.3;');
  });
});

describe('compileTokensToCSS — title bar', () => {
  test('emits scoped title-bar background + text rules', () => {
    const { rules } = compileTokensToCSS({
      'window.titleBar.background': '#222222',
      'window.titleBar.textColor': '#ffffff',
    });
    const joined = rules.join('\n');
    expect(joined).toContain('.user-desktop [eos-part="titlebar"]');
    expect(joined).toContain('background: #222222;');
    expect(joined).toContain('.user-desktop [eos-part="title"] { color: #ffffff; }');
  });

  test('does not clobber gradient or sprite title bars with titleBar.background', () => {
    const grad = compileTokensToCSS(
      {
        'window.titleBar.background': '#222222',
        'window.titleBar.gradientStart': '#4080C0',
        'window.titleBar.gradientEnd': '#1A3050',
      },
      { 'window.titleBar': 'gradient' }
    );
    expect(grad.rules.join('\n')).not.toContain('background: #222222;');

    const sprite = compileTokensToCSS(
      {
        'window.titleBar.background': '#222222',
        'titlebar.sprite.url': '/api/css-assets/u1/a1/tb.png',
      },
      { 'window.titleBar': 'sprite' }
    );
    expect(sprite.rules.join('\n')).not.toContain('background: #222222;');
  });

  test('compiles stripes toggle and title text shadow explicitly', () => {
    const off = compileTokensToCSS({ 'window.titleBar.stripes': false });
    expect(off.rules.join('\n')).toContain('.user-desktop .titleBarStripes { display: none; }');
    expect(off.rules.join('\n')).toContain('.user-desktop .titleText { background: transparent; }');

    const on = compileTokensToCSS({
      'window.titleBar.stripes': true,
      'window.titleBar.textShadow': '0 1px 2px rgba(0,0,0,0.5)',
    });
    expect(on.rules.join('\n')).toContain('.user-desktop .titleBarStripes { display: block; opacity: 0.45; }');
    expect(on.rules.join('\n')).toContain('text-shadow: 0 1px 2px rgba(0,0,0,0.5);');
  });
});

describe('compileTokensToCSS — rounded corners and corner stickers', () => {
  test('clips rounded corners on .windowInner instead of .window so stickers overhang cleanly', () => {
    const { rules, cssVars } = compileTokensToCSS({
      'window.border.radius': 12,
      'window.sticker': 'builtin:kitty',
    });
    const joined = rules.join('\n');
    expect(cssVars.get('--eos-window-inner-radius')).toBe('11px');
    expect(joined).toContain('.user-desktop .windowInner { border-radius: 11px; overflow: hidden; }');
    expect(joined).not.toContain('.user-desktop .window { border-radius: 12px; overflow: hidden;');
    expect(joined).toContain('.user-desktop .window[data-has-sticker="true"] { overflow: visible !important; }');
  });

  test('decorative repeating frame flattens inner radius and shifts sticker outward', () => {
    const { rules } = compileTokensToCSS({
      'window.border.radius': 14,
      'window.frame.pattern': 'hearts',
      'window.frame.width': 16,
      'window.sticker': 'builtin:bow',
    });
    const joined = rules.join('\n');
    expect(joined).toContain('border-radius: 0 !important;');
    expect(joined).toContain('--eos-sticker-offset: -25px;');
    expect(joined).toContain('.windowInner, .user-desktop .window:not([data-frameless]) .titleBar { border-radius: 0 !important; }');
  });
});

describe('compileTokensToCSS — cross-feature composition matrix', () => {
  test('title bar motif layers on ::before so gradient title bars stay intact without invalid color-mix', () => {
    const { rules } = compileTokensToCSS(
      {
        'window.titleBar.gradientStart': '#FF4D8D',
        'window.titleBar.gradientEnd': '#4F46E5',
        'window.titleBar.motif': 'hearts',
      },
      { 'window.titleBar': 'gradient' }
    );
    const joined = rules.join('\n');
    expect(joined).toContain('.user-desktop [eos-part="titlebar"]::before');
    expect(joined).not.toContain('.user-desktop [eos-part="titlebar"] { background-image:');
    expect(joined).toContain('color-mix(in srgb, #FF4D8D 76%, transparent)');
  });

  test('explicit closeButton.shape is not overridden by controls.borderRadius', () => {
    const { rules } = compileTokensToCSS({
      'controls.borderRadius': 14,
      'window.closeButton.shape': 'square',
    });
    const joined = rules.join('\n');
    expect(joined).toContain('border-radius: 0 !important;');
    expect(joined).not.toContain('[eos-part="close"], .user-desktop [eos-part="zoom"], .user-desktop [eos-part="collapse"] { border-radius: 14px;');
  });

  test('frosted glass composes with window.opacity and surface.content without dimming inner text', () => {
    const { rules } = compileTokensToCSS({
      'window.backdropBlur': 16,
      'window.opacity': 70,
      'surface.content': '#1E1E2E',
    });
    const joined = rules.join('\n');
    expect(joined).toContain('backdrop-filter: blur(16px)');
    expect(joined).toContain('color-mix(in srgb, #1E1E2E 45%, transparent)');
    expect(joined).not.toContain('.windowInner { opacity:');
  });

  test('floating chrome obeys explicit border style and radius 0', () => {
    const { rules, cssVars } = compileTokensToCSS(
      {
        'window.border.style': 'double',
        'window.border.radius': 0,
      },
      { 'window.chrome': 'floating' }
    );
    const joined = rules.join('\n');
    expect(cssVars.get('--eos-window-inner-radius')).toBe('0px');
    expect(joined).toContain('border-style: double; border-width: var(--eos-window-border-width, 2px);');
  });

  test('empty string resets omit CSS variables, wallpaper blur isolates behind icons, and floating bar reserves top space', () => {
    const { cssVars, rules } = compileTokensToCSS({
      'surface.content': '',
      'scrollbar.track': '',
      'desktop.wallpaper.blur': 8,
      'bar.style': 'floating',
    });
    expect(cssVars.has('--eos-surface-content')).toBe(false);
    expect(cssVars.has('--eos-scrollbar-track')).toBe(false);
    expect(cssVars.get('--eos-bar-extra-top')).toBe('6px');
    const joined = rules.join('\n');
    expect(joined).toContain('.user-desktop { isolation: isolate; }');
    expect(joined).toContain('position: absolute; inset: 0; pointer-events: none; z-index: -1;');
  });
});

describe('compileTokensToCSS — custom cursor image (security)', () => {
  test('a first-party cursor asset emits a cursor rule', () => {
    const { rules } = compileTokensToCSS({ 'cursor.image.default': '/api/cursors/arrow.png' });
    const joined = rules.join('\n');
    expect(joined).toMatch(/cursor:\s*url\('[^']*\/api\/cursors\/arrow\.png'\)/);
  });

  test('cursor hotspots parsed from the url|x|y format CursorEditor stores', () => {
    // CursorEditor/CursorCreator persist 'url|hotspotX|hotspotY' into the
    // designTokens blob; the compiler must split it back out into the CSS
    // hotspot position with the named fallback retained.
    const { rules } = compileTokensToCSS({
      'cursor.image.default': '/api/cursors/arrow.png|3|2',
    });
    const joined = rules.join('\n');
    expect(joined).toMatch(/cursor:\s*url\('[^']*\/api\/cursors\/arrow\.png'\) 3 2, default !important/);
  });

  test('a cross-origin cursor URL is rejected (no tracking-pixel fetch)', () => {
    const { rules } = compileTokensToCSS({
      'cursor.image.default': 'https://evil.example/pixel.png',
    });
    expect(rules.join('\n')).not.toContain('evil.example');
  });

  test('a path-traversal cursor URL is rejected', () => {
    const { rules } = compileTokensToCSS({
      'cursor.image.default': '/api/cursors/../../secret.png',
    });
    expect(rules.join('\n')).not.toContain('cursor: url(');
  });

  test('a cursor URL with quote/paren breakout chars is rejected', () => {
    const { rules } = compileTokensToCSS({
      'cursor.image.default': "/api/cursors/x.png'); body{display:none}",
    });
    expect(rules.join('\n')).not.toContain('display:none');
  });
});

describe('isFirstPartyAssetUrl — origin-aware allowlist', () => {
  const ORIGIN = 'https://api.test';

  test('accepts relative first-party asset paths', () => {
    expect(isFirstPartyAssetUrl('/api/cursors/arrow.png', ORIGIN)).toBe(true);
    expect(isFirstPartyAssetUrl('/api/bazaar/assets/pack1/sky.png', ORIGIN)).toBe(true);
  });

  test('accepts absolute URLs on the API origin (CursorEditor stores those)', () => {
    expect(isFirstPartyAssetUrl('https://api.test/api/cursors/arrow.png', ORIGIN)).toBe(true);
    expect(isFirstPartyAssetUrl('https://api.test:443/api/cursors/arrow.png', ORIGIN)).toBe(true);
  });

  test('rejects cross-origin URLs even with allowlisted-looking paths', () => {
    // The old check compared only the parsed pathname, so this passed.
    expect(isFirstPartyAssetUrl('https://evil.example/api/cursors/beacon.png', ORIGIN)).toBe(false);
    expect(isFirstPartyAssetUrl('https://api.test.evil.example/api/cursors/beacon.png', ORIGIN)).toBe(false);
  });

  test('rejects protocol-relative and backslash variants', () => {
    expect(isFirstPartyAssetUrl('//evil.example/api/cursors/beacon.png', ORIGIN)).toBe(false);
    expect(isFirstPartyAssetUrl('/\\api/cursors/beacon.png', ORIGIN)).toBe(false);
    expect(isFirstPartyAssetUrl('https:\\\\evil.example\\api\\cursors\\beacon.png', ORIGIN)).toBe(false);
  });

  test('rejects userinfo URLs', () => {
    // https://api@evil has origin https://evil — not the API origin.
    expect(isFirstPartyAssetUrl('https://api.test@evil.example/api/cursors/beacon.png', ORIGIN)).toBe(false);
    // Credentials in front of the real API host are never legitimate either.
    expect(isFirstPartyAssetUrl('https://user@api.test/api/cursors/beacon.png', ORIGIN)).toBe(false);
  });

  test('rejects raw and percent-encoded traversal', () => {
    expect(isFirstPartyAssetUrl('/api/cursors/../../secret.png', ORIGIN)).toBe(false);
    expect(isFirstPartyAssetUrl('/api/cursors/%2e%2e/%2e%2e/secret.png', ORIGIN)).toBe(false);
    expect(isFirstPartyAssetUrl('https://api.test/api/cursors/%2e%2e/%2e%2e/secret.png', ORIGIN)).toBe(false);
    // Encoded slashes must not decode into a protocol-relative authority.
    expect(isFirstPartyAssetUrl('%2F%2Fevil.example/api/cursors/beacon.png', ORIGIN)).toBe(false);
  });

  test('rejects data:, javascript:, and other non-http(s) schemes', () => {
    expect(isFirstPartyAssetUrl('data:image/png;base64,AAAA', ORIGIN)).toBe(false);
    expect(isFirstPartyAssetUrl('javascript:alert(1)', ORIGIN)).toBe(false);
    expect(isFirstPartyAssetUrl('file:///etc/passwd', ORIGIN)).toBe(false);
  });

  test('rejects first-party routes outside the asset allowlist', () => {
    expect(isFirstPartyAssetUrl('/api/files/x/y.png', ORIGIN)).toBe(false);
    expect(isFirstPartyAssetUrl('https://api.test/api/files/x/y.png', ORIGIN)).toBe(false);
  });

  test('fails closed without a known API origin (relative paths only)', () => {
    expect(isFirstPartyAssetUrl('https://api.test/api/cursors/arrow.png', null)).toBe(false);
    expect(isFirstPartyAssetUrl('/api/cursors/arrow.png', null)).toBe(true);
  });

  test('rejects empty and whitespace-only values', () => {
    expect(isFirstPartyAssetUrl('', ORIGIN)).toBe(false);
    expect(isFirstPartyAssetUrl('   ', ORIGIN)).toBe(false);
  });
});

describe('compileTokensToCSS — cursor URL origin allowlist (VITE_API_URL)', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', 'https://api.test');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // Fresh import so the module picks up the stubbed VITE_API_URL (read at
  // module top level). Same pattern as services/api.test.ts.
  async function loadCompiler() {
    vi.resetModules();
    return await import('./tokenCompiler');
  }

  test('an absolute cursor URL on the configured API origin compiles (CursorEditor format)', async () => {
    const { compileTokensToCSS } = await loadCompiler();
    const { rules } = compileTokensToCSS({
      'cursor.image.default': 'https://api.test/api/cursors/arrow.png|4|2',
    });
    expect(rules.join('\n')).toMatch(
      /cursor:\s*url\('https:\/\/api\.test\/api\/cursors\/arrow\.png'\) 4 2/
    );
  });

  test('a cross-origin cursor URL with an allowlisted-looking path is rejected', async () => {
    // Regression: the old pathname-only check compiled this into a cursor
    // rule, so every visitor's browser fetched the attacker's URL.
    const { compileTokensToCSS } = await loadCompiler();
    const { rules } = compileTokensToCSS({
      'cursor.image.default': 'https://evil.example/api/cursors/beacon.png|0|0',
    });
    expect(rules.join('\n')).not.toContain('evil.example');
  });

  test('protocol-relative, backslash, userinfo, encoded, and data: cursor URLs are rejected', async () => {
    const { compileTokensToCSS } = await loadCompiler();
    const hostile = [
      '//evil.example/api/cursors/beacon.png',
      'https:\\evil.example\\api\\cursors\\beacon.png',
      'https://api.test@evil.example/api/cursors/beacon.png',
      'https://user@api.test/api/cursors/beacon.png',
      '/api/cursors/%2e%2e/%2e%2e/beacon.png',
      'data:image/png;base64,AAAA',
    ];
    for (const value of hostile) {
      const { rules } = compileTokensToCSS({ 'cursor.image.default': value });
      expect(rules.join('\n'), `expected rejection for ${value}`).not.toContain('cursor: url(');
    }
  });

  test('without VITE_API_URL, absolute URLs are rejected and relative paths still compile', async () => {
    // Unstubbed module: no configured origin → fail closed for absolute URLs.
    vi.unstubAllEnvs();
    const { compileTokensToCSS } = await loadCompiler();
    const bad = compileTokensToCSS({ 'cursor.image.default': 'https://api.test/api/cursors/arrow.png' });
    expect(bad.rules.join('\n')).not.toContain('cursor: url(');
    const good = compileTokensToCSS({ 'cursor.image.default': '/api/cursors/arrow.png' });
    expect(good.rules.join('\n')).toMatch(/cursor:\s*url\('/);
  });
});

describe('compileTokensToCSS — conditional (variant-scoped) tokens', () => {
  // Sprite/texture/gradient tokens are registered by variants (the skin
  // system), not by TOKEN_REGISTRY. They used to be invisible to the compiler
  // entirely — even with the token present in designTokens and the variant
  // active, no CSS var was ever emitted. They must now compile exactly like
  // registry tokens, but ONLY while their variant is active.
  //
  // tokenCompiler reads VITE_API_URL at module load and prefixes relative
  // /api/ sprite URLs with it, so a developer's .env.local would turn the
  // expected relative URLs absolute. Load a fresh copy with the variable
  // cleared (and a fresh variant registry to register into, since
  // resetModules gives the new compiler its own registry instance).
  let compileTokensToCSS: typeof import('./tokenCompiler').compileTokensToCSS;
  let resolveTokensFromAppearance: typeof import('./tokenCompiler').resolveTokensFromAppearance;

  beforeAll(async () => {
    vi.stubEnv('VITE_API_URL', '');
    vi.resetModules();
    const compiler = await import('./tokenCompiler');
    const variants = await import('../variants/registerBuiltins');
    compileTokensToCSS = compiler.compileTokensToCSS;
    resolveTokensFromAppearance = compiler.resolveTokensFromAppearance;
    variants.registerBuiltinVariants();
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  test('sprite frame tokens compile when the sprite chrome variant is active', () => {
    const compiled = compileTokensToCSS(
      {
        'chrome.sprite.url': '/api/css-assets/u1/a1/frame.png',
        'chrome.sprite.sliceTop': 12,
      },
      { 'window.chrome': 'sprite' }
    );
    // The URL is wrapped in url() for CSS consumption...
    expect(compiled.cssVars.get('--eos-chrome-sprite-url')).toBe("url('/api/css-assets/u1/a1/frame.png')");
    // ...and the 9-slice is assembled from the four edges (unset → default 20).
    expect(compiled.cssVars.get('--eos-chrome-sprite-slice')).toBe('12 20 20 20');
    expect(compiled.cssVars.get('--eos-chrome-sprite-border-width')).toBe('12px 20px 20px 20px');
  });

  test('sprite button images and dimensions compile under the sprite buttons variant', () => {
    const compiled = compileTokensToCSS(
      {
        'buttons.sprite.close': '/api/css-assets/u1/a1/close.png',
        'buttons.sprite.width': 18,
      },
      { 'window.buttons': 'sprite' }
    );
    expect(compiled.cssVars.get('--eos-sprite-btn-close')).toBe("url('/api/css-assets/u1/a1/close.png')");
    expect(compiled.cssVars.get('--eos-sprite-button-width')).toBe('18px');
  });

  test('sprite title bar texture and resize handle compile under their variants', () => {
    const titleBar = compileTokensToCSS(
      { 'titlebar.sprite.url': '/api/css-assets/u1/a1/tb.png', 'titlebar.sprite.textColor': '#FFFFFF' },
      { 'window.titleBar': 'sprite' }
    );
    expect(titleBar.cssVars.get('--eos-titlebar-sprite-url')).toBe("url('/api/css-assets/u1/a1/tb.png')");
    expect(titleBar.cssVars.get('--eos-titlebar-sprite-text-color')).toBe('#FFFFFF');

    const resize = compileTokensToCSS(
      { 'resize.sprite.url': '/api/css-assets/u1/a1/grip.png' },
      { 'window.resizeHandle': 'sprite' }
    );
    expect(resize.cssVars.get('--eos-sprite-resize-url')).toBe("url('/api/css-assets/u1/a1/grip.png')");
  });

  test('gradient title bar tokens compile under the gradient variant', () => {
    const compiled = compileTokensToCSS(
      { 'window.titleBar.gradientStart': '#4080C0', 'window.titleBar.gradientEnd': '#1A3050' },
      { 'window.titleBar': 'gradient' }
    );
    expect(compiled.cssVars.get('--eos-titlebar-gradient-start')).toBe('#4080C0');
    expect(compiled.cssVars.get('--eos-titlebar-gradient-end')).toBe('#1A3050');
  });

  test('conditional tokens are skipped when a different variant is active', () => {
    const compiled = compileTokensToCSS(
      { 'chrome.sprite.url': '/api/css-assets/u1/a1/frame.png', 'window.titleBar.gradientStart': '#4080C0' },
      { 'window.chrome': 'beveled', 'window.titleBar': 'classic' }
    );
    expect(compiled.cssVars.has('--eos-chrome-sprite-url')).toBe(false);
    expect(compiled.cssVars.has('--eos-titlebar-gradient-start')).toBe(false);
  });

  test('conditional tokens never compile when variants are unspecified', () => {
    // No variants selected → sprite/gradient designTokens must not leak into
    // the DOM; they only come alive with their variant.
    const compiled = compileTokensToCSS({ 'chrome.sprite.url': '/api/css-assets/u1/a1/frame.png' });
    expect(compiled.cssVars.has('--eos-chrome-sprite-url')).toBe(false);
    const withEmptyMap = compileTokensToCSS({ 'chrome.sprite.url': '/api/css-assets/u1/a1/frame.png' }, {});
    expect(withEmptyMap.cssVars.has('--eos-chrome-sprite-url')).toBe(false);
  });

  test('conditional tokens reach the compiler through resolveTokensFromAppearance', () => {
    // Full pipeline: appearance (as persisted on the profile) → tokens → CSS.
    const compiled = compileTokensToCSS(
      resolveTokensFromAppearance({
        designTokens: { 'chrome.sprite.url': '/api/css-assets/u1/a1/frame.png' },
        variants: { 'window.chrome': 'sprite' },
      }),
      { 'window.chrome': 'sprite' }
    );
    expect(compiled.cssVars.get('--eos-chrome-sprite-url')).toBe("url('/api/css-assets/u1/a1/frame.png')");
  });
});
