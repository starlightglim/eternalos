/**
 * Kebab-case selector aliases normalized to EternalOS's plain DOM hook classes.
 *
 * Replacements only run outside quoted strings, comments, and `url(...)` values
 * so string content (e.g. `content: ".title-bar"`) and asset filenames are never
 * mutated.
 */

const SELECTOR_ALIASES: Array<[RegExp, string]> = [
  [/(?<![A-Za-z0-9_-])\.icon-label\b/g, '.iconLabel'],
  [/(?<![A-Za-z0-9_-])\.window-content\b/g, '.windowContent'],
  [/(?<![A-Za-z0-9_-])\.title-bar-stripes\b/g, '.titleBarStripes'],
  [/(?<![A-Za-z0-9_-])\.title-bar\b/g, '.titleBar'],
  [/(?<![A-Za-z0-9_-])\.title-text\b/g, '.titleText'],
  [/(?<![A-Za-z0-9_-])\.desktop-icon\b/g, '.desktopIcon'],
  [/(?<![A-Za-z0-9_-])\.desktop-dock\b/g, '.desktopDock'],
  [/(?<![A-Za-z0-9_-])\.menu-bar\b/g, '.menuBar'],
  [/(?<![A-Za-z0-9_-])\.close-box\b/g, '.closeBox'],
  [/(?<![A-Za-z0-9_-])\.zoom-box\b/g, '.zoomBox'],
  [/(?<![A-Za-z0-9_-])\.collapse-box\b/g, '.collapseBox'],
  [/(?<![A-Za-z0-9_-])\.resize-handle\b/g, '.resizeHandle'],
  [/(?<![A-Za-z0-9_-])\.selection-rect\b/g, '.selectionRect'],
];

// Matches CSS comments, quoted strings, and url(...) tokens to leave untouched.
const PROTECTED_CSS_TOKEN = /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\s*\([^)]*\)/gi;

function replaceAliasesInSegment(segment: string): string {
  return SELECTOR_ALIASES.reduce(
    (nextCSS, [pattern, replacement]) => nextCSS.replace(pattern, replacement),
    segment
  );
}

export function normalizeCSSSelectorAliases(css: string): string {
  let out = '';
  let lastIndex = 0;
  PROTECTED_CSS_TOKEN.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = PROTECTED_CSS_TOKEN.exec(css)) !== null) {
    if (match.index > lastIndex) {
      out += replaceAliasesInSegment(css.slice(lastIndex, match.index));
    }
    out += match[0];
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < css.length) {
    out += replaceAliasesInSegment(css.slice(lastIndex));
  }

  return out;
}
