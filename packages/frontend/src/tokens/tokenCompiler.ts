/**
 * Token Compiler for EternalOS
 *
 * Compiles a resolved token map into CSS output (variables + structured rules).
 * The compiler is PURE — no DOM access. applyCompiledTokens handles DOM mutation.
 */

import { adjustColor, getContrastingTextColor, getLuminance, getSecondaryTextColor } from '../utils/colorUtils';
import {
  buildTitleBarMotifImage,
  buildWindowFrameBorderImage,
  type TitleBarMotif,
  type WindowFramePattern,
} from '../utils/decorativeFrames';
import { resolveFontFamily } from '../utils/fontCatalog';
import { TOKEN_REGISTRY, getAllCSSVars, getConditionalTokens, type DerivedTransform, type TokenDefinition } from './tokenSchema';

/** Resolve a relative /api/ path to a full URL using the configured API base */
const API_BASE = import.meta.env.VITE_API_URL || '';
/**
 * The configured API's own origin (from VITE_API_URL), or null when unset —
 * a same-origin deployment. Used to decide which absolute URLs count as
 * first-party; null means "unknown", so only relative /api/... paths pass.
 */
const API_ORIGIN: string | null = (() => {
  if (!API_BASE) return null;
  try {
    return new URL(API_BASE).origin;
  } catch {
    return null;
  }
})();
function resolveAssetUrl(url: string): string {
  if (!API_BASE || url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/api/')) return `${API_BASE}${url}`;
  return url;
}

/**
 * First-party asset path allowlist for designToken URL values (cursor images,
 * sprite URLs, etc.). Must mirror the server-side `FIRST_PARTY_ASSET_PREFIXES`
 * check in `UserDesktop.updateProfile` / utils/sanitize.ts.
 *
 * SECURITY: returning `false` prevents the caller from emitting a CSS rule
 * that would cause the browser to fetch an attacker-controlled cross-origin
 * resource (tracking pixel / visitor beacon). This is a defense-in-depth
 * layer; the authoritative check is server-side in the profile validator.
 */
const TOKEN_ASSET_PATH_PREFIXES = [
  '/api/css-assets/',
  '/api/sticker-book/',
  '/api/wallpaper/',
  '/api/icon/',
  '/api/sounds/',
  '/api/cursors/',
  '/api/bazaar/assets/',
];

/** decodeURIComponent that keeps the input on malformed percent-encoding. */
function decodeLoosely(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * True only for a first-party asset URL: a relative site-absolute
 * `/api/...` path, or an absolute http(s) URL whose origin equals the
 * configured API origin (CursorEditor legitimately stores those).
 *
 * SECURITY: the old check compared only `new URL(x, 'http://localhost')`'s
 * *pathname* against the allowlist, so a cross-origin URL with an
 * allowlisted-looking path (https://evil.example/api/cursors/beacon.png)
 * passed — and a stored `cursor.image.*` would be fetched in every
 * visitor's browser. Origin equality is now authoritative, and
 * protocol-relative (`//evil`), backslash, userinfo (`https://api@evil`),
 * percent-encoded, path-traversal, and `data:`/`javascript:` variants are
 * all rejected.
 *
 * Exported for direct unit testing; the compiler path calls it with the
 * module's configured API origin.
 */
export function isFirstPartyAssetUrl(rawUrl: string, apiOrigin: string | null = API_ORIGIN): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const raw = rawUrl.trim();
  if (!raw) return false;

  // Backslashes and control characters are never legitimate in a stored
  // asset URL. Browsers treat "\" as "/" inside special URLs
  // (https:\evil.example parses as the host evil.example) and strip
  // TAB/LF/CR before parsing, so both can smuggle a different URL past
  // string checks — reject instead of trying to out-parse them. \p{Cc}
  // covers C0 controls (U+0000–U+001F) and DEL/C1 (U+007F–U+009F).
  if (raw.includes('\\') || /\p{Cc}/u.test(raw)) return false;

  // Protocol-relative URLs resolve against the page's scheme with a
  // cross-origin authority; they are never first-party.
  if (raw.startsWith('//')) return false;

  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw);

  if (hasScheme) {
    // Absolute URL: scheme, origin, and path must all check out.
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      return false;
    }
    // data:, javascript:, vbscript:, file:, and every other non-http(s)
    // scheme is rejected here.
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    // No userinfo: "https://api@evil.example" has origin https://evil.example
    // (caught by the origin check), but "https://user@api.example/…" would
    // pass it — and no stored asset URL ever needs credentials.
    if (parsed.username !== '' || parsed.password !== '') return false;
    // The URL must point at the API's own origin; without a configured
    // origin, or with an unparseable one, absolute URLs are rejected (fail
    // closed).
    if (!apiOrigin) return false;
    let expectedOrigin: string;
    try {
      expectedOrigin = new URL(apiOrigin).origin;
    } catch {
      return false;
    }
    if (parsed.origin !== expectedOrigin) return false;
    // Still an allowlisted first-party route…
    if (!TOKEN_ASSET_PATH_PREFIXES.some((prefix) => parsed.pathname.startsWith(prefix))) {
      return false;
    }
    // …and the decoded path must not smuggle traversal.
    return !decodeLoosely(parsed.pathname).includes('..');
  }

  // Relative reference: must be a site-absolute path (leading "/") onto an
  // allowlisted route. Checked on the RAW value so percent-decoding cannot
  // change the shape afterwards ("%2F%2Fevil.example/…" stays a path).
  if (!TOKEN_ASSET_PATH_PREFIXES.some((prefix) => raw.startsWith(prefix))) return false;

  // Decode (falling back to the raw value when it isn't valid percent-
  // encoding, e.g. a literal "%" in a filename) and re-verify the normalized
  // form: no traversal, and the parsed path stays on an allowlisted route.
  const decoded = decodeLoosely(raw);
  if (decoded.includes('..')) return false;
  let normalized: URL;
  try {
    normalized = new URL(decoded, 'http://internal.invalid');
  } catch {
    return false;
  }
  if (normalized.host !== 'internal.invalid') return false;
  return TOKEN_ASSET_PATH_PREFIXES.some((prefix) => normalized.pathname.startsWith(prefix));
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ResolvedTokens = Record<string, string | number | boolean | undefined>;

export interface CompiledCSS {
  /** CSS custom properties to set on :root */
  cssVars: Map<string, string>;
  /** Structured CSS rules to inject via <style> */
  rules: string[];
  /** Styles to set directly on document.body (font smoothing) */
  bodyStyles: Map<string, string>;
}

// ---------------------------------------------------------------------------
// Derived value transforms
// ---------------------------------------------------------------------------

function applyDerivedTransform(transform: DerivedTransform, value: string): string | null {
  if (transform === 'gradientImage') return /\bgradient\(/i.test(value) ? value : null;
  // The other derived transforms only work on hex colors
  if (!/^#[0-9A-Fa-f]{6}$/.test(value)) return null;

  switch (transform) {
    case 'contrastText':
      return getContrastingTextColor(value);
    case 'selectionText':
      // Pick dark ink vs crisp white using WCAG luminance midpoint (0.179) so bright
      // accents like Tokyo Night's #7AA2F7 stay high-contrast on selected pills.
      return getLuminance(value) > 0.24 ? '#0F172A' : '#FFFFFF';
    case 'secondaryText':
      return getSecondaryTextColor(value);
    case 'darken18':
      return adjustColor(value, -18);
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Compiler (pure — no DOM)
// ---------------------------------------------------------------------------

export function compileTokensToCSS(
  tokens: ResolvedTokens,
  activeVariants?: Record<string, string>
): CompiledCSS {
  const cssVars = new Map<string, string>();
  const rules: string[] = [];
  const bodyStyles = new Map<string, string>();

  // Collect control override declarations (grouped for combined selector)
  const controlDeclarations: string[] = [];
  let controlRadius: number | undefined;
  let hasControlOverrides = false;

  // Collect window declarations (grouped)
  const windowDeclarations: string[] = [];
  let windowRadius = 0;
  let windowShadow = 2;
  let hasWindowOverrides = false;

  // Track title bar stripes
  let hasTitleBarBgOverride = false;
  const backdropBlurPx = Math.max(0, Math.min(32, Math.round(Number(tokens['window.backdropBlur'] ?? 0) || 0)));
  const opacityPct = tokens['window.opacity'] !== undefined ? Number(tokens['window.opacity']) : 100;

  // Conditional tokens (registered by variants — the sprite/skin system) join
  // the static registry here so they flow through the same pipeline. A token
  // with a condition compiles ONLY when its variant is explicitly active —
  // never on an unspecified variants map.
  const pipelineTokens: TokenDefinition[] = [...TOKEN_REGISTRY, ...getConditionalTokens()];

  for (const token of pipelineTokens) {
    if (token.condition) {
      const activeForSlot = activeVariants?.[token.condition.slotId];
      if (activeForSlot !== token.condition.variantId) continue;
    }

    const value = tokens[token.path];
    if (value === undefined || (typeof value === 'string' && value.trim() === '')) continue;

    const strValue = String(value);

    // --- CSS Variables ---
    if (token.cssVars) {
      for (const cssVar of token.cssVars) {
        if (token.valueType === 'font') {
          // Font tokens need to resolve the catalog ID to a CSS font-family
          cssVars.set(cssVar, resolveFontFamily(strValue, String(token.defaultValue)));
        } else if (token.valueType === 'number' && token.numberConstraints?.unit) {
          const unit = token.numberConstraints.unit;
          cssVars.set(cssVar, strValue.endsWith(unit) ? strValue : `${strValue}${unit}`);
        } else {
          cssVars.set(cssVar, strValue);
        }
      }
    }

    // --- Derived Variables ---
    if (token.derivedVars) {
      for (const dv of token.derivedVars) {
        const derived = applyDerivedTransform(dv.transform, strValue);
        if (derived) {
          cssVars.set(dv.cssVar, derived);
        }
      }
    }

    // --- Font Smoothing (body style, not CSS var) ---
    if (token.path === 'typography.fontSmoothing') {
      if (value === true) {
        bodyStyles.set('-webkit-font-smoothing', 'antialiased');
        bodyStyles.set('-moz-osx-font-smoothing', 'grayscale');
      } else {
        bodyStyles.set('-webkit-font-smoothing', 'none');
        bodyStyles.set('-moz-osx-font-smoothing', 'unset');
      }
      continue;
    }

    // --- Window shape tokens (special grouped handling) ---
    if (token.path === 'window.border.color') {
      windowDeclarations.push(`border-color: ${strValue};`);
      hasWindowOverrides = true;
    }
    if (token.path === 'window.border.radius') {
      windowRadius = Math.max(0, Math.min(Number(value), 24));
      windowDeclarations.push(`border-radius: ${windowRadius}px;`);
      hasWindowOverrides = true;
    }
    if (token.path === 'window.shadow') {
      windowShadow = Math.max(0, Math.min(Number(value), 32));
      const shadowAlpha = Math.min(0.45, 0.14 + windowShadow / 64);
      windowDeclarations.push(`box-shadow: 0 ${Math.max(2, windowShadow / 2)}px ${Math.max(2, windowShadow)}px rgba(0, 0, 0, ${shadowAlpha});`);
      hasWindowOverrides = true;
    }

    // --- Window opacity (when glass blur is off; with glass blur, opacity modulates glass alpha below) ---
    if (token.path === 'window.opacity' && Number(value) < 100 && backdropBlurPx === 0) {
      const opacity = Math.max(0.3, Math.min(1, Number(value) / 100));
      rules.push(`.user-desktop .window { background: transparent; }`);
      rules.push(`.user-desktop .windowInner { opacity: ${opacity}; }`);
      rules.push(`.user-desktop .window:hover .windowInner, .user-desktop .window:focus-within .windowInner { opacity: 1; }`);
    }

    // --- Frosted Glass Blur (composes cleanly with opacity & custom viewer surfaces) ---
    if (token.path === 'window.backdropBlur' && backdropBlurPx > 0) {
      const rawWinBg =
        (typeof tokens['surface.content'] === 'string' && tokens['surface.content'].trim()) ||
        (typeof tokens['color.windowBg'] === 'string' && tokens['color.windowBg'].trim()) ||
        '#FFFFFF';
      const rawChromeBg =
        (typeof tokens['surface.toolbar'] === 'string' && tokens['surface.toolbar'].trim()) ||
        (typeof tokens['window.titleBar.background'] === 'string' && tokens['window.titleBar.background'].trim()) ||
        '#D9D9D9';
      const clampedOpacity = Math.max(30, Math.min(100, opacityPct));
      const glassAlphaPct = clampedOpacity < 100 ? Math.max(18, Math.round((clampedOpacity / 100) * 64)) : 64;
      const chromeAlphaPct = Math.min(82, glassAlphaPct + 10);
      const glassSurface = /gradient\(|rgba?\(/i.test(rawWinBg)
        ? rawWinBg
        : `color-mix(in srgb, ${rawWinBg} ${glassAlphaPct}%, transparent)`;
      const glassChrome = /gradient\(|rgba?\(/i.test(rawChromeBg)
        ? rawChromeBg
        : `color-mix(in srgb, ${rawChromeBg} ${chromeAlphaPct}%, transparent)`;
      const rawBorder = String(tokens['window.border.color'] ?? '');
      const glassInset = /rgba\(\s*255\s*,\s*255\s*,\s*255/i.test(rawBorder)
        ? ' box-shadow: 0 14px 36px rgba(10, 74, 110, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.92);'
        : '';
      cssVars.set('--eos-window-blur', `${backdropBlurPx}px`);
      rules.push(
        `.user-desktop .window { backdrop-filter: blur(${backdropBlurPx}px) saturate(165%); -webkit-backdrop-filter: blur(${backdropBlurPx}px) saturate(165%); background: ${glassSurface};${glassInset} --surface: transparent; --surface-raised: ${glassSurface}; --window-bg: transparent; --surface-chrome: ${glassChrome}; --platinum: ${glassChrome}; }`
      );
      rules.push(`.user-desktop .windowInner, .user-desktop .windowContent { background: transparent; }`);
    }

    // --- Desktop Motion speed ---
    if (token.path === 'desktop.motion') {
      const ms = value === 'instant' ? '0ms' : value === 'snappy' ? '90ms' : '180ms';
      cssVars.set('--eos-motion-ms', ms);
    }

    // --- Title bar (track for stripes opacity) ---
    if (token.path === 'window.titleBar.background') {
      hasTitleBarBgOverride = true;
    }

    // --- Generic CSS rules (for new tokens with cssRule that aren't special-cased) ---
    if (token.cssRule && !token.excludeFromImmune && token.profileKey === null) {
      // New tokens: emit their cssRule directly (not grouped)
      rules.push(`${token.cssRule.selector} { ${token.cssRule.property}: ${strValue}; }`);
    }

    // --- Control overrides (grouped) ---
    if (token.path === 'controls.button.background') {
      controlDeclarations.push(`background: ${strValue};`);
      hasControlOverrides = true;
    }
    if (token.path === 'controls.button.textColor') {
      controlDeclarations.push(`color: ${strValue};`);
      hasControlOverrides = true;
    }
    if (token.path === 'controls.button.borderColor') {
      controlDeclarations.push(`border-color: ${strValue};`);
      hasControlOverrides = true;
    }
    if (token.path === 'controls.borderRadius') {
      controlRadius = Math.max(0, Math.min(Number(value), 24));
      controlDeclarations.push(`border-radius: ${controlRadius}px;`);
      hasControlOverrides = true;
    }
  }

  // --- Emit grouped window rules ---
  if (hasWindowOverrides) {
    rules.push(`.user-desktop .window { ${windowDeclarations.join(' ')} }`);
  }
  if (tokens['window.border.radius'] !== undefined) {
    const r = Math.max(0, windowRadius - 1);
    cssVars.set('--eos-window-inner-radius', `${r}px`);
    rules.push(`.user-desktop .windowInner { border-radius: ${r}px; overflow: hidden; }`);
    rules.push(`.user-desktop .titleBar { border-top-left-radius: ${r}px; border-top-right-radius: ${r}px; }`);
  }

  // --- Emit title bar rules ---
  const activeTitleBarVariant = activeVariants?.['window.titleBar'] ?? 'classic';
  const rawTitleBg =
    typeof tokens['window.titleBar.background'] === 'string' ? tokens['window.titleBar.background'].trim() : '';
  const titleBgIsGradient = /gradient\(/i.test(rawTitleBg);
  const titleBarDecls: string[] = [];
  if (
    rawTitleBg &&
    activeTitleBarVariant !== 'gradient' &&
    activeTitleBarVariant !== 'sprite'
  ) {
    titleBarDecls.push(`background: ${rawTitleBg};`);
    // Gradient/rgba title bars skip darken18; reuse the theme's own titlebar
    // fill for inactive windows instead of falling back to #888888 flat gray.
    if ((titleBgIsGradient || /rgba?\(/i.test(rawTitleBg)) && !cssVars.has('--title-bar-inactive')) {
      cssVars.set('--title-bar-inactive', rawTitleBg);
    }
  }
  if (tokens['window.titleBar.textColor'] !== undefined && String(tokens['window.titleBar.textColor']).trim()) {
    titleBarDecls.push(`color: ${tokens['window.titleBar.textColor']};`);
  }
  if (titleBarDecls.length > 0) {
    rules.push(`.user-desktop [eos-part="titlebar"] { ${titleBarDecls.join(' ')} }`);
  }
  if (tokens['window.titleBar.textColor'] !== undefined && String(tokens['window.titleBar.textColor']).trim()) {
    rules.push(`.user-desktop [eos-part="title"] { color: ${tokens['window.titleBar.textColor']}; }`);
  }
  if (typeof tokens['window.titleBar.textShadow'] === 'string' && tokens['window.titleBar.textShadow'].trim()) {
    rules.push(`.user-desktop [eos-part="title"] { text-shadow: ${tokens['window.titleBar.textShadow'].trim()}; }`);
  }
  // Title bar stripes: hide if explicitly disabled, keep visible when enabled.
  // Avoid painting a rectangular solid/gradient box over gradient title bars.
  if (tokens['window.titleBar.stripes'] === false) {
    rules.push(`.user-desktop .titleBarStripes { display: none; }`);
    rules.push(`.user-desktop .titleText { background: transparent; }`);
  } else if (tokens['window.titleBar.stripes'] === true) {
    rules.push(`.user-desktop .titleBarStripes { display: block; opacity: 0.45; }`);
    if (titleBgIsGradient || activeTitleBarVariant === 'gradient' || activeTitleBarVariant === 'sprite') {
      rules.push(`.user-desktop .titleText { background: transparent; }`);
    }
  } else if (hasTitleBarBgOverride) {
    rules.push(`.user-desktop .titleBarStripes { opacity: 0.35; }`);
    if (titleBgIsGradient) {
      rules.push(`.user-desktop .titleText { background: transparent; }`);
    }
  }

  // --- Decorative Window Frame (9-slice SVG border-image) ---
  const framePattern = String(tokens['window.frame.pattern'] ?? 'none') as WindowFramePattern;
  if (framePattern && framePattern !== 'none' && activeVariants?.['window.chrome'] !== 'sprite') {
    const borderImg = buildWindowFrameBorderImage(framePattern, {
      accent: tokens['color.accent'],
      border: tokens['window.border.color'],
      bg: tokens['window.titleBar.background'] ?? tokens['color.windowBg'],
    });
    if (borderImg) {
      const frameWidth = Math.max(8, Math.min(22, Number(tokens['window.frame.width'] ?? 13) || 13));
      const stickerOffset = -(13 + Math.round(frameWidth * 0.72));
      rules.push(
        `.user-desktop .window:not([data-frameless]) { border-style: solid !important; border-width: ${frameWidth}px !important; border-image-source: ${borderImg} !important; border-image-slice: 16 !important; border-image-repeat: round !important; border-radius: 0 !important; overflow: visible !important; --eos-sticker-offset: ${stickerOffset}px; }`
      );
      rules.push(
        `.user-desktop .window:not([data-frameless]) .windowInner, .user-desktop .window:not([data-frameless]) .titleBar { border-radius: 0 !important; }`
      );
    }
  }

  // --- Decorative Title Bar Motif (layered via ::before so gradients, glass & sprites stay intact!) ---
  const titleBarMotif = String(tokens['window.titleBar.motif'] ?? 'none') as TitleBarMotif;
  if (titleBarMotif && titleBarMotif !== 'none') {
    const motifImg = buildTitleBarMotifImage(titleBarMotif, {
      accent: tokens['color.accent'],
      border: tokens['window.border.color'],
    });
    if (motifImg) {
      rules.push(
        `.user-desktop [eos-part="titlebar"]::before { content: ''; position: absolute; inset: 0; background-image: ${motifImg}; background-repeat: repeat-x; background-position: center; pointer-events: none; z-index: 0; }`
      );
      const gradStart =
        typeof tokens['window.titleBar.gradientStart'] === 'string' && tokens['window.titleBar.gradientStart'].trim()
          ? tokens['window.titleBar.gradientStart'].trim()
          : '';
      const pillBg =
        activeTitleBarVariant === 'gradient' && gradStart
          ? `color-mix(in srgb, ${gradStart} 76%, transparent)`
          : rawTitleBg && !titleBgIsGradient && activeTitleBarVariant !== 'sprite'
            ? `color-mix(in srgb, ${rawTitleBg} 88%, transparent)`
            : `color-mix(in srgb, var(--window-bg, #ffffff) 36%, transparent); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px)`;
      rules.push(
        `.user-desktop [eos-part="title"] { background: ${pillBg}; padding: 1px 8px; border-radius: 999px; }`
      );
    }
  }

  // --- Emit label rule & ensure gradient desktops still expose readable --desktop-text-color ---
  if (tokens['color.label'] !== undefined && String(tokens['color.label']).trim()) {
    const labelCol = String(tokens['color.label']).trim();
    rules.push(`.user-desktop [eos-part="label"]:not([data-selected="true"]) { color: ${labelCol}; }`);
    if (!cssVars.has('--desktop-text-color')) {
      cssVars.set('--desktop-text-color', labelCol);
    }
  }

  // --- Explicit window ink override (e.g. frosted glass / CRT phosphor / berry ink) ---
  if (typeof tokens['surface.textColor'] === 'string' && tokens['surface.textColor'].trim()) {
    const ink = tokens['surface.textColor'].trim();
    cssVars.set('--window-text-color', ink);
    cssVars.set('--text-color', ink);
  }

  // --- Emit grouped control rules ---
  const buttonShape = tokens['window.closeButton.shape'];
  if (hasControlOverrides) {
    const notImmune = ':not([data-theme-immune] *)';
    const joined = controlDeclarations.join(' ');
    rules.push(`.user-desktop button${notImmune}, .user-desktop input${notImmune}, .user-desktop select${notImmune}, .user-desktop textarea${notImmune} { ${joined} }`);
    // Window control buttons: only apply border/radius when no explicit button shape is set
    const windowButtonDecls = controlDeclarations.filter((d) => {
      if (d.startsWith('background:') || d.startsWith('color:')) return false;
      if (buttonShape && d.startsWith('border-radius:')) return false;
      return true;
    });
    if (windowButtonDecls.length > 0) {
      rules.push(`.user-desktop [eos-part="close"], .user-desktop [eos-part="zoom"], .user-desktop [eos-part="collapse"] { ${windowButtonDecls.join(' ')} }`);
    }
  }

  // --- Structural: inner bevel ---
  if (tokens['window.innerBevel'] === false) {
    rules.push(`.user-desktop .windowInner { border-color: transparent; }`);
  }

  // --- Structural: border style (works on Classic, Minimal AND Floating windows) ---
  const borderStyleVal = typeof tokens['window.border.style'] === 'string' ? tokens['window.border.style'].trim() : '';
  if (borderStyleVal === 'none') {
    rules.push(`.user-desktop .window { border-style: none; border-width: 0; }`);
  } else if (borderStyleVal && (borderStyleVal !== 'solid' || activeVariants?.['window.chrome'] === 'floating')) {
    rules.push(
      `.user-desktop .window { border-style: ${borderStyleVal}; border-width: var(--eos-window-border-width, 2px); border-color: var(--border, var(--black)); }`
    );
  }

  // --- Structural: per-corner radius (clip on .windowInner so corner stickers never clip) ---
  const topRadius = tokens['window.border.topRadius'];
  const bottomRadius = tokens['window.border.bottomRadius'];
  if (typeof topRadius === 'number' && topRadius >= 0 && typeof bottomRadius === 'number' && bottomRadius >= 0) {
    const innerTop = Math.max(0, topRadius - 1);
    const innerBottom = Math.max(0, bottomRadius - 1);
    cssVars.set('--eos-window-inner-radius', `${innerTop}px ${innerTop}px ${innerBottom}px ${innerBottom}px`);
    rules.push(`.user-desktop .window { border-radius: ${topRadius}px ${topRadius}px ${bottomRadius}px ${bottomRadius}px; }`);
    rules.push(`.user-desktop .windowInner { border-radius: ${innerTop}px ${innerTop}px ${innerBottom}px ${innerBottom}px; overflow: hidden; }`);
    rules.push(`.user-desktop .titleBar { border-top-left-radius: ${innerTop}px; border-top-right-radius: ${innerTop}px; }`);
  } else if (typeof topRadius === 'number' && topRadius >= 0) {
    const innerTop = Math.max(0, topRadius - 1);
    const innerBottom = Math.max(0, windowRadius - 1);
    cssVars.set('--eos-window-inner-radius', `${innerTop}px ${innerTop}px ${innerBottom}px ${innerBottom}px`);
    rules.push(`.user-desktop .window { border-radius: ${topRadius}px ${topRadius}px ${windowRadius}px ${windowRadius}px; }`);
    rules.push(`.user-desktop .windowInner { border-radius: ${innerTop}px ${innerTop}px ${innerBottom}px ${innerBottom}px; overflow: hidden; }`);
    rules.push(`.user-desktop .titleBar { border-top-left-radius: ${innerTop}px; border-top-right-radius: ${innerTop}px; }`);
  } else if (typeof bottomRadius === 'number' && bottomRadius >= 0) {
    const innerTop = Math.max(0, windowRadius - 1);
    const innerBottom = Math.max(0, bottomRadius - 1);
    cssVars.set('--eos-window-inner-radius', `${innerTop}px ${innerTop}px ${innerBottom}px ${innerBottom}px`);
    rules.push(`.user-desktop .window { border-radius: ${windowRadius}px ${windowRadius}px ${bottomRadius}px ${bottomRadius}px; }`);
    rules.push(`.user-desktop .windowInner { border-radius: ${innerTop}px ${innerTop}px ${innerBottom}px ${innerBottom}px; overflow: hidden; }`);
  }

  // Always let floating corner stickers overhang rounded/bordered frames cleanly
  if (typeof tokens['window.sticker'] === 'string' && tokens['window.sticker'].trim()) {
    rules.push(`.user-desktop .window[data-has-sticker="true"] { overflow: visible !important; }`);
  }

  // --- Structural: close button shape (always respected, never clobbered by controlBorderRadius) ---
  if (buttonShape === 'circle') {
    rules.push(`.user-desktop [eos-part="close"], .user-desktop [eos-part="zoom"], .user-desktop [eos-part="collapse"] { border-radius: 50% !important; }`);
  } else if (buttonShape === 'rounded') {
    rules.push(`.user-desktop [eos-part="close"], .user-desktop [eos-part="zoom"], .user-desktop [eos-part="collapse"] { border-radius: 3px !important; }`);
  } else if (buttonShape === 'square') {
    rules.push(`.user-desktop [eos-part="close"], .user-desktop [eos-part="zoom"], .user-desktop [eos-part="collapse"] { border-radius: 0 !important; }`);
  }

  // --- Structural: selected icon style ---
  const selectedStyle = tokens['icon.selectedStyle'];
  if (selectedStyle === 'label') {
    rules.push(`.user-desktop .desktopIcon[data-selected="true"] [eos-part="icon"] { background-color: transparent !important; box-shadow: none !important; outline: none !important; }`);
  } else if (selectedStyle === 'outline') {
    rules.push(`.user-desktop .desktopIcon[data-selected="true"] [eos-part="icon"] { background-color: transparent !important; box-shadow: inset 0 0 0 1.25px color-mix(in srgb, var(--eos-icon-tint, var(--accent, var(--selection))) 75%, transparent) !important; }`);
  } else if (selectedStyle === 'glow') {
    rules.push(`.user-desktop .desktopIcon[data-selected="true"] [eos-part="icon"] { background-color: transparent !important; box-shadow: none !important; }`);
    rules.push(`.user-desktop .desktopIcon[data-selected="true"] [eos-part="icon"] > svg { filter: drop-shadow(0 0 8px color-mix(in srgb, var(--eos-icon-tint, var(--accent, var(--selection))) 70%, transparent)) !important; }`);
  } else if (selectedStyle === 'none') {
    rules.push(`.user-desktop .desktopIcon[data-selected="true"] [eos-part="icon"] { background-color: transparent !important; box-shadow: none !important; }`);
    rules.push(`.user-desktop .desktopIcon[data-selected="true"] [eos-part="label"] > span { background-color: transparent !important; color: inherit !important; }`);
  }

  // --- Structural: theme-adaptive icon colors ---
  const iconTint = typeof tokens['icon.tint'] === 'string' ? tokens['icon.tint'].trim() : '';
  if (iconTint) {
    cssVars.set('--eos-icon-tint', iconTint);
  } else {
    cssVars.delete('--eos-icon-tint');
  }

  // --- Structural: cursor ---
  if (tokens['cursor.style'] && String(tokens['cursor.style']).trim()) {
    rules.push(`.user-desktop { cursor: ${tokens['cursor.style']}; }`);
  }

  // --- Custom cursor images (Skin system) ---
  // Each cursor.image.* token maps to CSS cursor rules on appropriate selectors
  const cursorImageMap: Record<string, { selectors: string[]; fallback: string }> = {
    'cursor.image.default': {
      selectors: ['.user-desktop'],
      fallback: 'default',
    },
    'cursor.image.pointer': {
      selectors: [
        '.user-desktop a',
        '.user-desktop button',
        '.user-desktop [role="button"]',
        '.user-desktop .cursor-pointer',
      ],
      fallback: 'pointer',
    },
    'cursor.image.grab': {
      selectors: ['.user-desktop .titleBar', '.user-desktop [style*="cursor: grab"]'],
      fallback: 'grab',
    },
    'cursor.image.grabbing': {
      selectors: ['.user-desktop .dragging', '.user-desktop [style*="cursor: grabbing"]'],
      fallback: 'grabbing',
    },
    'cursor.image.text': {
      selectors: [
        '.user-desktop input[type="text"]',
        '.user-desktop textarea',
        '.user-desktop [contenteditable]',
      ],
      fallback: 'text',
    },
    'cursor.image.wait': {
      selectors: ['.user-desktop .loading', '.user-desktop [aria-busy="true"]'],
      fallback: 'wait',
    },
    'cursor.image.move': {
      selectors: ['.user-desktop .cursor-move'],
      fallback: 'move',
    },
    'cursor.image.nwse-resize': {
      selectors: ['.user-desktop .resizeHandle', '.user-desktop [style*="cursor: nwse-resize"]'],
      fallback: 'nwse-resize',
    },
  };

  for (const [tokenPath, config] of Object.entries(cursorImageMap)) {
    const cursorUrl = tokens[tokenPath];
    if (cursorUrl && typeof cursorUrl === 'string' && cursorUrl.trim()) {
      // Parse hotspot from the URL or token (stored as JSON: "url|hotspotX|hotspotY")
      let url = cursorUrl;
      let hotX = 0;
      let hotY = 0;
      if (cursorUrl.includes('|')) {
        const parts = cursorUrl.split('|');
        url = parts[0];
        hotX = parseInt(parts[1], 10) || 0;
        hotY = parseInt(parts[2], 10) || 0;
      }
      // SECURITY: reject cross-origin or non-allowlisted paths. Without this,
      // a malicious profile could set the value to an attacker-owned URL and
      // every visitor's browser would fetch it (tracking pixel / data leak).
      if (!isFirstPartyAssetUrl(url)) continue;
      // Defense-in-depth: strip characters that could break out of url('...')
      // context. Legitimate values only contain path chars [A-Za-z0-9._/-].
      if (/['"\\\n\r<>]/.test(url)) continue;
      const resolvedUrl = resolveAssetUrl(url);
      const selector = config.selectors.join(', ');
      rules.push(`${selector} { cursor: url('${resolvedUrl}') ${hotX} ${hotY}, ${config.fallback} !important; }`);
    }
  }

  // --- Sprite chrome (Skin system) ---
  // 1. Assemble border-image-slice from individual slice tokens
  const sTop = Number(tokens['chrome.sprite.sliceTop'] ?? 20);
  const sRight = Number(tokens['chrome.sprite.sliceRight'] ?? 20);
  const sBottom = Number(tokens['chrome.sprite.sliceBottom'] ?? 20);
  const sLeft = Number(tokens['chrome.sprite.sliceLeft'] ?? 20);

  if (tokens['chrome.sprite.sliceTop'] !== undefined || tokens['chrome.sprite.sliceRight'] !== undefined ||
      tokens['chrome.sprite.sliceBottom'] !== undefined || tokens['chrome.sprite.sliceLeft'] !== undefined) {
    cssVars.set('--eos-chrome-sprite-slice', `${sTop} ${sRight} ${sBottom} ${sLeft}`);
    cssVars.set('--eos-chrome-sprite-border-width', `${sTop}px ${sRight}px ${sBottom}px ${sLeft}px`);
  }

  // 2. Wrap all sprite URL values in url() for CSS consumption
  //    The main loop sets raw URL strings; CSS needs url('...')
  for (const [varName, varValue] of cssVars) {
    if (varName.includes('sprite') && typeof varValue === 'string' &&
        varValue.startsWith('/api/') && !varValue.startsWith('url(')) {
      cssVars.set(varName, `url('${resolveAssetUrl(varValue)}')`);
    }
  }

  // 3. Add px units to sprite button dimensions
  if (tokens['buttons.sprite.width'] !== undefined) {
    cssVars.set('--eos-sprite-button-width', `${tokens['buttons.sprite.width']}px`);
  }
  if (tokens['buttons.sprite.height'] !== undefined) {
    cssVars.set('--eos-sprite-button-height', `${tokens['buttons.sprite.height']}px`);
  }

  // --- Re-skin legacy chrome palette vars inside .user-desktop when theme colors are set ---
  // Viewers/toolbars that still reference --platinum / --highlight / --shadow
  // automatically follow dark and custom themes without bright #C0C0C0 bars.
  const winBgToken = typeof tokens['color.windowBg'] === 'string' ? tokens['color.windowBg'] : undefined;
  const titleBgToken = typeof tokens['window.titleBar.background'] === 'string' ? tokens['window.titleBar.background'] : undefined;
  if (winBgToken || titleBgToken) {
    const chromeRef = titleBgToken && !/gradient\(/i.test(titleBgToken)
      ? titleBgToken
      : winBgToken && !/gradient\(/i.test(winBgToken)
        ? winBgToken
        : null;
    if (chromeRef) {
      const highlightRef = `color-mix(in srgb, ${chromeRef} 82%, var(--window-text-color, #ffffff))`;
      const shadowRef = `color-mix(in srgb, ${chromeRef} 72%, #000000)`;
      rules.push(
        `.user-desktop { --platinum: ${chromeRef}; --highlight: ${highlightRef}; --shadow: ${shadowRef}; }`
      );
    }
  }

  // --- Floating menu bar top clearance so icons & tiled windows never tuck behind it ---
  if (tokens['bar.style'] === 'floating') {
    cssVars.set('--eos-bar-extra-top', '6px');
  }

  // --- Wallpaper Atmosphere overlay (blur + dim strictly behind icons, Trash & windows) ---
  const wpBlur = Math.max(0, Math.min(24, Number(tokens['desktop.wallpaper.blur'] ?? 0) || 0));
  const wpDim = Math.max(0, Math.min(70, Number(tokens['desktop.wallpaper.dim'] ?? 0) || 0));
  if (wpBlur > 0 || wpDim > 0) {
    const blurPart = wpBlur > 0 ? `backdrop-filter: blur(${wpBlur}px); -webkit-backdrop-filter: blur(${wpBlur}px);` : '';
    const dimPart = wpDim > 0 ? `background: rgba(0, 0, 0, ${(wpDim / 100).toFixed(2)});` : '';
    rules.push(`.user-desktop { isolation: isolate; }`);
    rules.push(`.user-desktop::before { content: ''; position: absolute; inset: 0; pointer-events: none; z-index: -1; ${blurPart} ${dimPart} }`);
  }

  return { cssVars, rules, bodyStyles };
}

// ---------------------------------------------------------------------------
// DOM application (diffed & in-place for zero-flicker live customization)
// ---------------------------------------------------------------------------

const STYLE_ID = 'eternalos-appearance-overrides';
let lastAppliedVarValues = new Map<string, string>();
let lastStyleText: string | null = null;

/** Apply compiled CSS to the DOM without tearing down unchanged vars or styles */
export function applyCompiledTokens(compiled: CompiledCSS): void {
  // No-op outside a DOM (SSR / tests / worker contexts). The compile step above
  // is pure; only this apply touches the document.
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  // Remove only vars that were previously set and are no longer present
  const trackedVars = new Set([...getAllCSSVars(), ...lastAppliedVarValues.keys()]);
  for (const cssVar of trackedVars) {
    if (!compiled.cssVars.has(cssVar)) {
      root.style.removeProperty(cssVar);
      lastAppliedVarValues.delete(cssVar);
    }
  }

  // Set only CSS variables whose value changed
  for (const [prop, value] of compiled.cssVars) {
    if (lastAppliedVarValues.get(prop) !== value) {
      root.style.setProperty(prop, value);
      lastAppliedVarValues.set(prop, value);
    }
  }

  // Set body styles (font smoothing)
  for (const [prop, value] of compiled.bodyStyles) {
    document.body.style.setProperty(prop, value);
  }

  // Update <style> in place to avoid forcing full stylesheet teardown/rebuild
  const nextStyleText = compiled.rules.join('\n');
  let styleEl = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (nextStyleText.length > 0) {
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = STYLE_ID;
      document.head.appendChild(styleEl);
    }
    if (lastStyleText !== nextStyleText || styleEl.textContent !== nextStyleText) {
      styleEl.textContent = nextStyleText;
      lastStyleText = nextStyleText;
    }
  } else {
    styleEl?.remove();
    lastStyleText = null;
  }
}

/** Clear all CSS set by the token system */
export function clearCompiledTokens(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  // Clear all tracked CSS variables
  for (const cssVar of new Set([...getAllCSSVars(), ...lastAppliedVarValues.keys()])) {
    root.style.removeProperty(cssVar);
  }
  lastAppliedVarValues = new Map();
  lastStyleText = null;

  // Clear font smoothing
  document.body.style.removeProperty('-webkit-font-smoothing');
  document.body.style.removeProperty('-moz-osx-font-smoothing');

  // Remove injected style elements
  document.getElementById(STYLE_ID)?.remove();
  document.getElementById('eternalos-custom-css')?.remove();
}

// ---------------------------------------------------------------------------
// Token resolution from CustomAppearance (backward compat bridge)
// ---------------------------------------------------------------------------

/**
 * Convert a CustomAppearance object (flat fields) to a ResolvedTokens map.
 * This bridges the old interface to the new compiler.
 */
export function resolveTokensFromAppearance(
  appearance: Record<string, unknown>
): ResolvedTokens {
  const tokens: ResolvedTokens = {};

  for (const token of TOKEN_REGISTRY) {
    if (token.profileKey) {
      const value = appearance[token.profileKey];
      if (value !== undefined) {
        tokens[token.path] = value as string | number | boolean;
      }
    }
  }

  // Also merge designTokens blob if present
  const designTokens = appearance['designTokens'];
  if (designTokens && typeof designTokens === 'object') {
    for (const [path, value] of Object.entries(designTokens as Record<string, unknown>)) {
      if (value !== undefined) {
        tokens[path] = value as string | number | boolean;
      }
    }
  }

  return tokens;
}
