/**
 * Custom-CSS sanitization, validation, formatting, and scoping.
 *
 * Users can ship arbitrary CSS (presets, the Custom CSS Studio, imported
 * themes, or `.css` files on their desktop). That CSS is a security surface:
 * a hostile `url()` can exfiltrate or load remote content, and an unscoped
 * rule can repaint chrome outside the desktop.
 *
 * This module is the SINGLE source of truth shared by live preview, saved
 * appearance injection (`appearanceStore.applyCustomCSS`), and the Custom CSS
 * Studio editor (`CSSEditor.tsx`):
 *
 *   1. `url()` values are restricted to first-party `/api/...` asset prefixes;
 *      anything else (javascript:, data:, remote, protocol-relative) becomes
 *      `url(about:blank)`.
 *   2. `@font-face`, `@import`, `@charset`, and `@namespace` are dropped.
 *   3. Every selector is scoped to `.user-desktop` — except explicit menu bar
 *      targets (`.menuBar` / `.menu-bar` / `[eos-name="menubar"]` /
 *      `[eos-part="menubar"]`), which are anchored to `.menuBar[eos-name="menubar"]`
 *      because the desktop/visitor MenuBar renders as a sibling above
 *      `.user-desktop`.
 *   4. `:root`, `body`, and `html` (including pseudo-elements like
 *      `body::after` or descendants like `body .window`) map cleanly onto
 *      `.user-desktop`.
 */

import { normalizeCSSSelectorAliases } from './cssSelectorAliases';

/** Maximum Custom CSS size enforced by both client and server (50KB). */
export const MAX_CUSTOM_CSS_BYTES = 50 * 1024;

/** First-party asset routes a user `url()` is allowed to reference. */
export const ALLOWED_CSS_URL_PREFIXES = [
  '/api/css-assets/',
  '/api/wallpaper/',
  '/api/icon/',
  '/api/sounds/',
  '/api/cursors/',
  '/api/bazaar/assets/',
];

export interface CSSDiagnostic {
  severity: 'error' | 'warning';
  message: string;
  line?: number;
}

export interface CSSValidationResult {
  valid: boolean;
  error?: string;
  diagnostics: CSSDiagnostic[];
  ruleCount: number;
}

/**
 * True only for a same-origin, first-party asset path. Rejects dangerous
 * schemes explicitly, rejects anything with a scheme or protocol-relative
 * authority, and otherwise requires one of the allowed `/api/...` prefixes.
 */
export function isAllowedCSSUrl(urlValue: string): boolean {
  const normalized = urlValue.trim().replace(/^['"]|['"]$/g, '');
  const lowerUrl = normalized.toLowerCase();
  if (
    lowerUrl.startsWith('javascript:') ||
    lowerUrl.startsWith('data:') ||
    lowerUrl.startsWith('vbscript:') ||
    lowerUrl.startsWith('file:')
  ) {
    return false;
  }
  if (normalized.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(normalized)) {
    return false;
  }
  return ALLOWED_CSS_URL_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

/**
 * Rewrite every `url(...)` to a first-party asset URL, or to `url(about:blank)`
 * when it is not allowed. Newlines/tabs inside the URL are stripped first so
 * they cannot be used to smuggle a disallowed scheme past the check.
 */
export function sanitizeCSSUrls(css: string): string {
  return css.replace(
    /url\s*\(\s*(['"]?)([^)]*?)\1\s*\)/gi,
    (_match, _quote, urlValue) => {
      const cleanedUrl = urlValue.replace(/[\r\n\t]/g, '').trim();
      if (isAllowedCSSUrl(cleanedUrl)) {
        return `url('${cleanedUrl}')`;
      }
      return 'url(about:blank)';
    }
  );
}

/**
 * Strip CSS block comments while preserving quoted strings (`content: "/*"`).
 */
function stripCSSComments(css: string): string {
  let out = '';
  let quote: '"' | "'" | null = null;
  let i = 0;

  while (i < css.length) {
    const ch = css[i];
    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < css.length) {
        out += css[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }

    if (ch === '/' && css[i + 1] === '*') {
      const close = css.indexOf('*/', i + 2);
      if (close === -1) break;
      i = close + 2;
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

/**
 * Split CSS into top-level `{ selector, body }` rules, tracking brace depth and
 * quoted strings so nested blocks (`@media`, `@supports`, `@container`) and
 * strings like `content: "{ }"` are captured accurately. Semicolon-terminated
 * top-level at-rules (`@import ...;`, `@charset ...;`) are discarded cleanly.
 * Unbalanced closing braces are ignored rather than throwing.
 */
export function parseTopLevelRules(css: string): Array<{ selector: string; body: string }> {
  const rules: Array<{ selector: string; body: string }> = [];
  let depth = 0;
  let current = '';
  let selectorEnd = -1;
  let quote: '"' | "'" | null = null;
  const stripped = stripCSSComments(css);

  for (let i = 0; i < stripped.length; i++) {
    const ch = stripped[i];

    if (quote) {
      current += ch;
      if (ch === '\\' && i + 1 < stripped.length) {
        current += stripped[i + 1];
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }

    if (ch === ';' && depth === 0) {
      // Discard semicolon-terminated top-level statements (e.g. @import, @charset)
      current = '';
      selectorEnd = -1;
      continue;
    }

    if (ch === '{') {
      if (depth === 0) selectorEnd = current.length;
      depth++;
      current += ch;
    } else if (ch === '}') {
      if (depth <= 0) {
        depth = 0;
        current = '';
        selectorEnd = -1;
        continue;
      }
      depth--;
      current += ch;
      if (depth === 0) {
        const selector = current.slice(0, selectorEnd).trim();
        const body = current.slice(selectorEnd + 1, current.length - 1).trim();
        if (selector) rules.push({ selector, body });
        current = '';
        selectorEnd = -1;
      }
    } else {
      current += ch;
    }
  }
  return rules;
}

/**
 * Split a comma-separated selector list without splitting inside parentheses
 * (`:is(.a, .b)`, `:not(.a, .b)`) or quoted attribute values (`[title="a,b"]`).
 */
function splitSelectorList(selector: string): string[] {
  const parts: string[] = [];
  let current = '';
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i];
    if (quote) {
      current += ch;
      if (ch === '\\' && i + 1 < selector.length) {
        current += selector[i + 1];
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(') parenDepth++;
    else if (ch === ')' && parenDepth > 0) parenDepth--;
    else if (ch === '[') bracketDepth++;
    else if (ch === ']' && bracketDepth > 0) bracketDepth--;
    else if (ch === ',' && parenDepth === 0 && bracketDepth === 0) {
      const trimmed = current.trim();
      if (trimmed) parts.push(trimmed);
      current = '';
      continue;
    }
    current += ch;
  }

  const trimmed = current.trim();
  if (trimmed) parts.push(trimmed);
  return parts;
}

const MENUBAR_LEGACY_PREFIX =
  /^\.user-desktop\s+(?:\.menuBar(?=$|[\s>+~.:[#])|\[eos-(?:name|part)=(['"]?)menubar\1\])/i;
const MENUBAR_CLASS_PREFIX = /^\.menuBar(?=$|[\s>+~.:[#])/;
const MENUBAR_ATTR_PREFIX = /^\[eos-(?:name|part)=(['"]?)menubar\1\]/i;
const ROOT_ELEMENT_PREFIX = /^(?::root|body|html)(?=$|[\s>+~.:[#])/i;
const USER_DESKTOP_PREFIX = /^\.user-desktop(?=$|[\s>+~.:[#])/;

function scopeSingleSelector(raw: string): string {
  const s = raw.trim();
  if (!s) return '';

  // MenuBar renders as a sibling above `.user-desktop` with class `menuBar`
  // and `eos-name="menubar" eos-part="menubar"`. Anchor menu bar rules to
  // `.menuBar[eos-name="menubar"]` so they style the desktop/visitor menu bar
  // cleanly while staying impossible to match on landing/auth pages.
  if (MENUBAR_LEGACY_PREFIX.test(s)) {
    return s.replace(MENUBAR_LEGACY_PREFIX, '.menuBar[eos-name="menubar"]');
  }
  if (MENUBAR_CLASS_PREFIX.test(s)) {
    return s.replace(MENUBAR_CLASS_PREFIX, '.menuBar[eos-name="menubar"]');
  }
  if (MENUBAR_ATTR_PREFIX.test(s)) {
    return s.replace(MENUBAR_ATTR_PREFIX, '.menuBar[eos-name="menubar"]');
  }

  if (USER_DESKTOP_PREFIX.test(s)) {
    return s;
  }
  if (ROOT_ELEMENT_PREFIX.test(s)) {
    return s.replace(ROOT_ELEMENT_PREFIX, '.user-desktop');
  }
  return `.user-desktop ${s}`;
}

/**
 * Scope every top-level rule under `.user-desktop` (or `.menuBar[eos-name="menubar"]`
 * for menu bar selectors). At-rules are handled safely: `@keyframes` passes
 * through untouched, `@media`/`@supports`/`@container`/`@layer` have their
 * inner rules scoped recursively, and `@font-face` / unknown at-rules are dropped.
 */
export function scopeCSSToUserDesktop(css: string): string {
  if (!css.trim()) return '';
  const rules = parseTopLevelRules(css);
  const scopedRules: string[] = [];

  for (const { selector, body } of rules) {
    const lowerSelector = selector.toLowerCase();

    if (
      lowerSelector.startsWith('@keyframes') ||
      lowerSelector.startsWith('@-webkit-keyframes')
    ) {
      scopedRules.push(`${selector} { ${body} }`);
      continue;
    }

    if (
      lowerSelector.startsWith('@media') ||
      lowerSelector.startsWith('@supports') ||
      lowerSelector.startsWith('@container') ||
      lowerSelector.startsWith('@layer')
    ) {
      const inner = scopeCSSToUserDesktop(body);
      if (inner) {
        scopedRules.push(`${selector} { ${inner} }`);
      }
      continue;
    }

    if (lowerSelector.startsWith('@')) continue;

    const rawSelectors = splitSelectorList(selector);
    const scopedSelectors = rawSelectors
      .map(scopeSingleSelector)
      .filter(Boolean)
      .join(', ');

    if (!scopedSelectors) continue;
    scopedRules.push(`${scopedSelectors} { ${body} }`);

    // If a root-level rule sets `--eos-menubar-*` or `--menu-bar-*` variables,
    // mirror those variable declarations onto `.menuBar[eos-name="menubar"]`
    // (which renders as a sibling above `.user-desktop`) so `:root` overrides
    // reach the menu bar seamlessly.
    const targetsDesktopRoot = rawSelectors.some((s) => {
      const trimmed = s.trim();
      return (
        trimmed === ':root' ||
        trimmed === 'body' ||
        trimmed === 'html' ||
        trimmed === '.user-desktop'
      );
    });
    if (targetsDesktopRoot && /--(?:eos-menubar|menu-bar)-/i.test(body)) {
      const menuBarVarDecls = body
        .split(';')
        .map((d) => d.trim())
        .filter((d) => /^--(?:eos-menubar|menu-bar)-[a-z0-9-]+\s*:/i.test(d));
      if (menuBarVarDecls.length > 0) {
        scopedRules.push(
          `.menuBar[eos-name="menubar"] { ${menuBarVarDecls.join('; ')}; }`
        );
      }
    }
  }

  return scopedRules.join('\n');
}

/**
 * The full, DOM-free sanitization pipeline applied to user CSS before it is
 * injected: normalize kebab-case selector aliases, restrict `url()` values to
 * first-party assets, then scope everything safely to the desktop. Returns the
 * safe CSS string (empty for empty/blank input).
 */
export function sanitizeCustomCSS(css: string | undefined): string {
  if (!css || !css.trim()) return '';
  const normalizedCSS = normalizeCSSSelectorAliases(css);
  const sanitizedCSS = sanitizeCSSUrls(normalizedCSS);
  return scopeCSSToUserDesktop(sanitizedCSS);
}

// ---------------------------------------------------------------------------
// Unified Validation (used by CSSEditor — aligned 1:1 with server UserDesktop)
// ---------------------------------------------------------------------------

function lineNumberAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

const DISALLOWED_PATTERNS: Array<{ regex: RegExp; message: string }> = [
  { regex: /@import\b/i, message: '@import is not allowed for security.' },
  { regex: /expression\s*\(/i, message: 'expression() is not allowed.' },
  { regex: /javascript\s*:/i, message: 'javascript: URLs are not allowed.' },
  { regex: /vbscript\s*:/i, message: 'vbscript: URLs are not allowed.' },
  {
    regex: /data\s*:/i,
    message: 'data: URLs are not allowed. Upload images via the Assets tab instead.',
  },
  { regex: /behavior\s*:/i, message: 'behavior: is not allowed.' },
  { regex: /-moz-binding\b/i, message: '-moz-binding is not allowed.' },
  { regex: /<\/?script\b/i, message: '<script> tags are not allowed in CSS.' },
];

/**
 * Validate custom CSS for security rules (matching server-side UserDesktop),
 * first-party `url()` allowlisting, balanced braces, and helpful warnings.
 */
export function validateCustomCSS(css: string): CSSValidationResult {
  const diagnostics: CSSDiagnostic[] = [];

  if (css.length > MAX_CUSTOM_CSS_BYTES) {
    diagnostics.push({
      severity: 'error',
      message: `CSS exceeds maximum size of ${MAX_CUSTOM_CSS_BYTES / 1024}KB (${(css.length / 1024).toFixed(1)}KB).`,
    });
  }

  // Match server-side raw pattern checks so client never approves a payload the server rejects
  for (const { regex, message } of DISALLOWED_PATTERNS) {
    const match = regex.exec(css);
    if (match) {
      diagnostics.push({
        severity: 'error',
        message,
        line: lineNumberAt(css, match.index),
      });
    }
  }

  // Validate url() references against the unified first-party allowlist
  const urlPattern = /url\s*\(\s*(['"]?)([^'")\s]+)\1\s*\)/gi;
  let urlMatch: RegExpExecArray | null;
  while ((urlMatch = urlPattern.exec(css)) !== null) {
    const urlValue = urlMatch[2];
    if (!isAllowedCSSUrl(urlValue)) {
      diagnostics.push({
        severity: 'error',
        message: `External url() not allowed: "${urlValue.slice(0, 48)}". Upload images via Assets instead.`,
        line: lineNumberAt(css, urlMatch.index),
      });
    }
  }

  // Check brace balance & unclosed comments while respecting strings
  const openBraceLines: number[] = [];
  let quote: '"' | "'" | null = null;
  let inComment = false;
  let commentStartLine = 1;
  let line = 1;

  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '\n') {
      line++;
      continue;
    }

    if (inComment) {
      if (ch === '*' && css[i + 1] === '/') {
        inComment = false;
        i++;
      }
      continue;
    }

    if (quote) {
      if (ch === '\\' && i + 1 < css.length) {
        if (css[i + 1] === '\n') line++;
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }

    if (ch === '/' && css[i + 1] === '*') {
      inComment = true;
      commentStartLine = line;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '{') {
      openBraceLines.push(line);
    } else if (ch === '}') {
      if (openBraceLines.length === 0) {
        diagnostics.push({
          severity: 'error',
          message: 'Unexpected closing "}" without a matching "{".',
          line,
        });
      } else {
        openBraceLines.pop();
      }
    }
  }

  if (inComment) {
    diagnostics.push({
      severity: 'warning',
      message: 'Unclosed /* comment block.',
      line: commentStartLine,
    });
  }

  if (openBraceLines.length > 0) {
    const firstUnclosed = openBraceLines[openBraceLines.length - 1];
    diagnostics.push({
      severity: 'error',
      message: `Unclosed "{" — missing closing "}".`,
      line: firstUnclosed,
    });
  }

  // Non-blocking warning for @font-face (stripped by sanitizer)
  const fontFaceMatch = /@font-face\b/i.exec(stripCSSComments(css));
  if (fontFaceMatch) {
    const rawIdx = css.search(/@font-face\b/i);
    diagnostics.push({
      severity: 'warning',
      message: '@font-face is stripped for security — use system or EternalOS theme fonts.',
      line: rawIdx >= 0 ? lineNumberAt(css, rawIdx) : undefined,
    });
  }

  const firstError = diagnostics.find((d) => d.severity === 'error');
  const ruleCount = parseTopLevelRules(css).length;

  return {
    valid: !firstError,
    error: firstError
      ? firstError.line
        ? `Line ${firstError.line}: ${firstError.message}`
        : firstError.message
      : undefined,
    diagnostics,
    ruleCount,
  };
}

export interface InspectedCSSRule {
  /** Author-written selector */
  selector: string;
  /** Final scoped selector injected into the DOM */
  scopedSelector: string;
  /** Safe DOM probe selector (pseudo-elements & dynamic pseudo-classes stripped) */
  probeSelector: string;
}

function toProbeSelector(scopedSelector: string): string {
  return splitSelectorList(scopedSelector)
    .map((part) =>
      part
        .replace(/::[a-z-]+(?:\([^)]*\))?/gi, '')
        .replace(/:(?:hover|active|focus|focus-visible|focus-within|visited|target)\b/gi, '')
        .trim()
    )
    .filter(Boolean)
    .join(', ');
}

/**
 * Inspect top-level (and @media/@supports-nested) style rules so the Studio
 * can display live DOM match counts and warn on 0-match selector typos.
 */
export function inspectCustomCSSRules(css: string): InspectedCSSRule[] {
  if (!css.trim()) return [];
  const normalized = normalizeCSSSelectorAliases(css);
  const out: InspectedCSSRule[] = [];

  const collect = (source: string) => {
    for (const { selector, body } of parseTopLevelRules(source)) {
      const lower = selector.toLowerCase();
      if (lower.startsWith('@keyframes') || lower.startsWith('@-webkit-keyframes')) {
        continue;
      }
      if (
        lower.startsWith('@media') ||
        lower.startsWith('@supports') ||
        lower.startsWith('@container') ||
        lower.startsWith('@layer')
      ) {
        collect(body);
        continue;
      }
      if (lower.startsWith('@')) continue;

      const scopedSelector = splitSelectorList(selector)
        .map(scopeSingleSelector)
        .filter(Boolean)
        .join(', ');
      if (!scopedSelector) continue;

      out.push({
        selector,
        scopedSelector,
        probeSelector: toProbeSelector(scopedSelector),
      });
    }
  };

  collect(normalized);
  return out;
}

/**
 * Lightweight, comment-preserving CSS formatter for the Studio toolbar.
 * Normalizes indentation to 2 spaces and tidies spacing around blocks.
 */
export function formatCustomCSS(css: string): string {
  const trimmed = css.trim();
  if (!trimmed) return '';

  const lines = trimmed.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let indent = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (out.length > 0 && out[out.length - 1] !== '') {
        out.push('');
      }
      continue;
    }

    // Count leading closing braces to dedent before printing this line
    let leadingCloses = 0;
    while (leadingCloses < line.length && line[leadingCloses] === '}') {
      leadingCloses++;
    }
    const lineIndent = Math.max(0, indent - leadingCloses);
    out.push(`${'  '.repeat(lineIndent)}${line}`);

    // Update indent from braces outside strings & inline comments
    let quote: '"' | "'" | null = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quote) {
        if (ch === '\\') {
          i++;
          continue;
        }
        if (ch === quote) quote = null;
        continue;
      }
      if (ch === '/' && line[i + 1] === '*') {
        const end = line.indexOf('*/', i + 2);
        if (end === -1) break;
        i = end + 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        continue;
      }
      if (ch === '{') indent++;
      else if (ch === '}') indent = Math.max(0, indent - 1);
    }
  }

  return out.join('\n').trim();
}
