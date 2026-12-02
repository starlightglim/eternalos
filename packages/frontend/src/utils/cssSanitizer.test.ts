import { expect, test, describe } from 'vitest';
import {
  isAllowedCSSUrl,
  sanitizeCSSUrls,
  scopeCSSToUserDesktop,
  sanitizeCustomCSS,
  validateCustomCSS,
  inspectCustomCSSRules,
  formatCustomCSS,
  ALLOWED_CSS_URL_PREFIXES,
} from './cssSanitizer';
import { normalizeCSSSelectorAliases } from './cssSelectorAliases';

describe('isAllowedCSSUrl', () => {
  test('accepts every first-party asset prefix', () => {
    for (const prefix of ALLOWED_CSS_URL_PREFIXES) {
      expect(isAllowedCSSUrl(`${prefix}abc.png`)).toBe(true);
    }
  });

  test('rejects dangerous schemes regardless of case or quoting', () => {
    expect(isAllowedCSSUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedCSSUrl('JavaScript:alert(1)')).toBe(false);
    expect(isAllowedCSSUrl('"data:text/html,<script>"')).toBe(false);
    expect(isAllowedCSSUrl('VBScript:msgbox')).toBe(false);
    expect(isAllowedCSSUrl('file:///etc/passwd')).toBe(false);
  });

  test('rejects remote and protocol-relative URLs', () => {
    expect(isAllowedCSSUrl('https://evil.example/x.png')).toBe(false);
    expect(isAllowedCSSUrl('http://evil.example/x.png')).toBe(false);
    expect(isAllowedCSSUrl('//evil.example/x.png')).toBe(false);
  });

  test('rejects first-party-looking paths outside the allowlist', () => {
    expect(isAllowedCSSUrl('/api/profile')).toBe(false);
    expect(isAllowedCSSUrl('/etc/passwd')).toBe(false);
    expect(isAllowedCSSUrl('/apiXcss-assets/x')).toBe(false);
  });
});

describe('sanitizeCSSUrls', () => {
  test('keeps an allowed asset url, normalized to single quotes', () => {
    expect(sanitizeCSSUrls('background: url(/api/wallpaper/sky.png)')).toBe(
      "background: url('/api/wallpaper/sky.png')"
    );
    expect(sanitizeCSSUrls('background: url("/api/icon/a.png")')).toBe(
      "background: url('/api/icon/a.png')"
    );
  });

  test('replaces a disallowed url with about:blank', () => {
    expect(sanitizeCSSUrls('background: url(https://evil.example/x.png)')).toBe(
      'background: url(about:blank)'
    );
    // When the url value itself contains a ")" (e.g. `alert(1)`) the match ends
    // early, but the dangerous scheme is still neutralized to about:blank — the
    // only contract that matters. (Trailing `)` is invalid CSS the browser drops.)
    const jsOut = sanitizeCSSUrls("background: url('javascript:alert(1)')");
    expect(jsOut).toContain('url(about:blank)');
    expect(jsOut).not.toContain('javascript:');
  });

  test('strips newlines/tabs that try to smuggle a scheme past the check', () => {
    // A scheme broken across lines must not slip through as "allowed".
    const out = sanitizeCSSUrls('background: url("java\nscript:alert(1)")');
    expect(out).toContain('url(about:blank)');
    expect(out).not.toContain('javascript:');
    expect(out).not.toContain('script:');
  });

  test('rewrites every url in a multi-url declaration', () => {
    const out = sanitizeCSSUrls(
      'a { background: url(/api/wallpaper/ok.png), url(https://evil.example/x.png); }'
    );
    expect(out).toContain("url('/api/wallpaper/ok.png')");
    expect(out).toContain('url(about:blank)');
    expect(out).not.toContain('evil.example');
  });
});

describe('scopeCSSToUserDesktop', () => {
  test('prefixes a plain selector with .user-desktop', () => {
    expect(scopeCSSToUserDesktop('.window { color: red; }')).toBe(
      '.user-desktop .window { color: red; }'
    );
  });

  test('collapses :root / body / html to the desktop root element', () => {
    expect(scopeCSSToUserDesktop(':root { --accent: blue; }')).toBe(
      '.user-desktop { --accent: blue; }'
    );
    expect(scopeCSSToUserDesktop('body { margin: 0; }')).toBe('.user-desktop { margin: 0; }');
    expect(scopeCSSToUserDesktop('html { font-size: 14px; }')).toBe(
      '.user-desktop { font-size: 14px; }'
    );
  });

  test('does not double-scope selectors already under .user-desktop', () => {
    expect(scopeCSSToUserDesktop('.user-desktop .title-bar { color: red; }')).toBe(
      '.user-desktop .title-bar { color: red; }'
    );
  });

  test('scopes each selector in a comma group independently', () => {
    expect(scopeCSSToUserDesktop('.a, .b { color: red; }')).toBe(
      '.user-desktop .a, .user-desktop .b { color: red; }'
    );
  });

  test('drops @font-face entirely (no remote font loading)', () => {
    const out = scopeCSSToUserDesktop(
      "@font-face { font-family: X; src: url(/api/css-assets/x.woff2); } .a { color: red; }"
    );
    expect(out).not.toContain('@font-face');
    expect(out).toContain('.user-desktop .a { color: red; }');
  });

  test('passes @keyframes through untouched', () => {
    const out = scopeCSSToUserDesktop('@keyframes spin { from { opacity: 0; } to { opacity: 1; } }');
    expect(out).toContain('@keyframes spin');
    expect(out).not.toContain('.user-desktop @keyframes');
  });

  test('scopes the inner rules of a @media block', () => {
    const out = scopeCSSToUserDesktop('@media (max-width: 600px) { .a { color: red; } }');
    expect(out).toBe('@media (max-width: 600px) { .user-desktop .a { color: red; } }');
  });

  test('strips comments before scoping', () => {
    expect(scopeCSSToUserDesktop('/* hi */ .a { color: red; }')).toBe(
      '.user-desktop .a { color: red; }'
    );
  });

  test('ignores an unbalanced closing brace without throwing', () => {
    expect(() => scopeCSSToUserDesktop('} .a { color: red; }')).not.toThrow();
    expect(scopeCSSToUserDesktop('} .a { color: red; }')).toBe('.user-desktop .a { color: red; }');
  });
});

describe('sanitizeCustomCSS (full pipeline)', () => {
  test('returns empty string for blank input', () => {
    expect(sanitizeCustomCSS(undefined)).toBe('');
    expect(sanitizeCustomCSS('')).toBe('');
    expect(sanitizeCustomCSS('   \n\t ')).toBe('');
  });

  test('sanitizes urls AND scopes selectors in one pass', () => {
    const out = sanitizeCustomCSS('body { background: url(https://evil.example/x.png); }');
    expect(out).toContain('.user-desktop');
    expect(out).toContain('url(about:blank)');
    expect(out).not.toContain('evil.example');
  });

  test('a hostile theme cannot escape the desktop or load remote assets', () => {
    const hostile = [
      '@font-face { font-family: evil; src: url(https://evil.example/f.woff2); }',
      'html { background: url("javascript:alert(1)"); }',
      '.window { background-image: url(//evil.example/x.png); }',
    ].join('\n');
    const out = sanitizeCustomCSS(hostile);
    expect(out).not.toContain('@font-face');
    expect(out).not.toContain('evil.example');
    expect(out).not.toContain('javascript:');
    // Every surviving rule is scoped under the desktop root.
    for (const rule of out.split('\n').filter(Boolean)) {
      expect(rule.startsWith('.user-desktop')).toBe(true);
    }
  });

  test('a legitimate preset survives intact', () => {
    const out = sanitizeCustomCSS(
      '.user-desktop { background: url(/api/wallpaper/sky.png); } .title-bar { color: #fff; }'
    );
    expect(out).toContain("url('/api/wallpaper/sky.png')");
    // `.title-bar` is a kebab alias normalized to the plain hook class name.
    expect(out).toContain('.user-desktop .titleBar { color: #fff; }');
  });

  test('menu bar selectors anchor cleanly to .menuBar[eos-name="menubar"]', () => {
    expect(sanitizeCustomCSS('.menu-bar { background: #111; }')).toBe(
      '.menuBar[eos-name="menubar"] { background: #111; }'
    );
    expect(sanitizeCustomCSS('.menuBar:hover { opacity: 0.9; }')).toBe(
      '.menuBar[eos-name="menubar"]:hover { opacity: 0.9; }'
    );
    expect(sanitizeCustomCSS('[eos-part="menubar"] { border: none; }')).toBe(
      '.menuBar[eos-name="menubar"] { border: none; }'
    );
    expect(sanitizeCustomCSS('.user-desktop .menuBar { color: pink; }')).toBe(
      '.menuBar[eos-name="menubar"] { color: pink; }'
    );
  });

  test('maps pseudo-elements and descendants on :root/body/html onto .user-desktop', () => {
    expect(sanitizeCustomCSS('body::after { content: ""; }')).toBe(
      '.user-desktop::after { content: ""; }'
    );
    expect(sanitizeCustomCSS('html .window { opacity: 0.95; }')).toBe(
      '.user-desktop .window { opacity: 0.95; }'
    );
  });

  test('preserves braces inside quoted strings and strips stray @import statements', () => {
    const out = sanitizeCustomCSS(
      '@import url(https://evil.example/a.css); .window::before { content: "{ }"; }'
    );
    expect(out).toBe('.user-desktop .window::before { content: "{ }"; }');
  });

  test('handles :is() / :not() comma lists and @container / @supports blocks', () => {
    expect(sanitizeCustomCSS('.window:is(.a, .b) { color: red; }')).toBe(
      '.user-desktop .window:is(.a, .b) { color: red; }'
    );
    expect(
      sanitizeCustomCSS('@container (min-width: 400px) { .desktop-dock { gap: 8px; } }')
    ).toBe('@container (min-width: 400px) { .user-desktop .desktopDock { gap: 8px; } }');
  });
});

describe('normalizeCSSSelectorAliases', () => {
  test('normalizes selector aliases without mutating quoted strings or urls', () => {
    const css = `.title-bar::after { content: ".title-bar"; background: url(/api/css-assets/my.title-bar.png); } .desktop-dock { gap: 4px; }`;
    const out = normalizeCSSSelectorAliases(css);
    expect(out).toBe(
      `.titleBar::after { content: ".title-bar"; background: url(/api/css-assets/my.title-bar.png); } .desktopDock { gap: 4px; }`
    );
  });
});

describe('validateCustomCSS', () => {
  test('accepts valid CSS with allowed first-party asset URLs and counts rules', () => {
    const res = validateCustomCSS(`
      .menu-bar { background: #111; }
      .window { background-image: url(/api/css-assets/u1/a1/bg.png); }
    `);
    expect(res.valid).toBe(true);
    expect(res.ruleCount).toBe(2);
    expect(res.diagnostics).toHaveLength(0);
  });

  test('reports exact line numbers for unbalanced braces and blocked urls', () => {
    const missingClose = validateCustomCSS('.window {\n  color: red;\n');
    expect(missingClose.valid).toBe(false);
    expect(missingClose.error).toContain('Line 1');

    const badUrl = validateCustomCSS('.window {\n  background: url(https://evil.example/x.png);\n}');
    expect(badUrl.valid).toBe(false);
    expect(badUrl.error).toContain('Line 2');
  });

  test('warns (without blocking) on @font-face', () => {
    const res = validateCustomCSS('@font-face { font-family: X; }\n.window { color: red; }');
    expect(res.valid).toBe(true);
    expect(res.diagnostics).toHaveLength(1);
    expect(res.diagnostics[0].severity).toBe('warning');
    expect(res.diagnostics[0].line).toBe(1);
  });
});

describe('formatCustomCSS', () => {
  test('indents nested blocks consistently with 2 spaces', () => {
    const formatted = formatCustomCSS('.window {\ncolor: red;\n  border: 1px solid #000;\n}');
    expect(formatted).toBe('.window {\n  color: red;\n  border: 1px solid #000;\n}');
  });
});

describe('menubar variable cascade & live rule inspection', () => {
  test('mirrors --eos-menubar-* variables from :root onto .menuBar[eos-name="menubar"]', () => {
    const out = sanitizeCustomCSS(
      ':root { --accent: #ff00aa; --eos-menubar-bg: #111; --eos-menubar-text: #fff; }'
    );
    expect(out).toContain('.user-desktop { --accent: #ff00aa; --eos-menubar-bg: #111; --eos-menubar-text: #fff; }');
    expect(out).toContain('.menuBar[eos-name="menubar"] { --eos-menubar-bg: #111; --eos-menubar-text: #fff; }');
  });

  test('inspectCustomCSSRules strips pseudo-elements and :hover for safe live DOM probing', () => {
    const rules = inspectCustomCSSRules(`
      .menu-bar { background: #000; }
      .desktop-icon:hover::after { content: ""; }
    `);
    expect(rules).toHaveLength(2);
    expect(rules[0].scopedSelector).toBe('.menuBar[eos-name="menubar"]');
    expect(rules[0].probeSelector).toBe('.menuBar[eos-name="menubar"]');
    expect(rules[1].scopedSelector).toBe('.user-desktop .desktopIcon:hover::after');
    expect(rules[1].probeSelector).toBe('.user-desktop .desktopIcon');
  });
});
