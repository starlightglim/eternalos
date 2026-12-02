/**
 * Context-aware CSS autocomplete engine for EternalOS Custom CSS Studio.
 *
 * Detects selector classes (`.`), attribute selectors (`[eos-...]`), and theme
 * custom properties (`--...`) right at the textarea caret, including live
 * `[eos-name="..."]` suggestions derived from the user's actual desktop items.
 */

import { CSS_SELECTOR_CATALOG } from './cssStudioCatalog';

export type AutocompleteMode = 'class' | 'attr' | 'var';

export interface AutocompleteContext {
  mode: AutocompleteMode;
  tokenStart: number;
  prefix: string;
  /** True when inside a declaration value (after `:`) rather than a property name */
  inValue: boolean;
}

export interface AutocompleteItem {
  id: string;
  label: string;
  insertText: string;
  detail: string;
  kind: AutocompleteMode;
  swatch?: string;
}

export interface DesktopItemSlugHint {
  slug: string;
  name: string;
  type: string;
}

export interface ThemeVarHint {
  name: string;
  label: string;
  value: string;
  isColor: boolean;
}

const CLASS_SUGGESTIONS: Array<{ selector: string; description: string }> = [
  { selector: '.user-desktop', description: 'Desktop canvas root' },
  { selector: '.menu-bar', description: 'Top menu bar (owner & visitor)' },
  { selector: '.desktop-dock', description: 'Bottom classic or floating dock' },
  { selector: '.window', description: 'All open windows' },
  { selector: '.title-bar', description: 'Window title bars' },
  { selector: '.title-text', description: 'Window title text' },
  { selector: '.title-bar-stripes', description: 'Classic title bar pinstripes' },
  { selector: '.window-content', description: 'Window body area' },
  { selector: '.close-box', description: 'Window close button' },
  { selector: '.zoom-box', description: 'Window zoom button' },
  { selector: '.collapse-box', description: 'Window collapse button' },
  { selector: '.resize-handle', description: 'Bottom-right resize grip' },
  { selector: '.desktop-icon', description: 'Desktop icons (incl. Trash)' },
  { selector: '.icon-label', description: 'Icon filename labels' },
  { selector: '.sticker', description: 'Desktop collage stickers' },
  { selector: '.folder-view', description: 'Folder window contents' },
  { selector: '.selection-rect', description: 'Drag marquee box' },
];

/**
 * Inspect text before the caret on the current line to detect an active
 * autocomplete token (`.class`, `[attr`, or `--var`).
 */
export function getCSSAutocompleteContext(
  text: string,
  cursorPos: number,
  forceOpen = false
): AutocompleteContext | null {
  const lineStart = text.lastIndexOf('\n', cursorPos - 1) + 1;
  const lineBefore = text.slice(lineStart, cursorPos);

  // Check CSS custom property (`--...`)
  const varMatch = /(?:var\(\s*)?(--[a-zA-Z0-9-]*)$/.exec(lineBefore);
  if (varMatch) {
    const rawToken = varMatch[1];
    const tokenStart = cursorPos - rawToken.length;
    const beforeVar = lineBefore.slice(0, lineBefore.length - varMatch[0].length);
    const alreadyInVarFn = /var\(\s*$/.test(lineBefore.slice(0, lineBefore.length - rawToken.length));
    const inValue = !alreadyInVarFn && beforeVar.includes(':') && !beforeVar.trimEnd().endsWith(';');
    return { mode: 'var', tokenStart, prefix: rawToken, inValue };
  }

  // Check attribute selector (`[...`)
  const attrMatch = /(\[[^\]]*)$/.exec(lineBefore);
  if (attrMatch) {
    const rawToken = attrMatch[1];
    return {
      mode: 'attr',
      tokenStart: cursorPos - rawToken.length,
      prefix: rawToken,
      inValue: false,
    };
  }

  // Check class selector (`.` not preceded by a digit like `0.5` or word char)
  const classMatch = /(?:^|[\s,>+~(])(\.[a-zA-Z_-][a-zA-Z0-9_-]*|\.)$/.exec(lineBefore);
  if (classMatch) {
    const rawToken = classMatch[1];
    // Don't trigger inside a declaration value like `opacity: .5`
    const beforeClass = lineBefore.slice(0, lineBefore.length - rawToken.length);
    if (!beforeClass.includes(':')) {
      return {
        mode: 'class',
        tokenStart: cursorPos - rawToken.length,
        prefix: rawToken,
        inValue: false,
      };
    }
  }

  if (forceOpen) {
    // Ctrl+Space at empty/selector position suggests classes
    return {
      mode: lineBefore.includes(':') ? 'var' : 'class',
      tokenStart: cursorPos,
      prefix: '',
      inValue: lineBefore.includes(':'),
    };
  }

  return null;
}

/**
 * Produce up to 10 ranked autocomplete suggestions for the current context.
 */
export function getCSSAutocompleteSuggestions(
  ctx: AutocompleteContext,
  desktopItems: DesktopItemSlugHint[],
  themeVars: ThemeVarHint[]
): AutocompleteItem[] {
  const q = ctx.prefix.toLowerCase();

  if (ctx.mode === 'class') {
    return CLASS_SUGGESTIONS.filter(
      (item) =>
        !q ||
        item.selector.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
    )
      .slice(0, 10)
      .map((item) => ({
        id: `cls:${item.selector}`,
        label: item.selector,
        insertText: item.selector,
        detail: item.description,
        kind: 'class',
      }));
  }

  if (ctx.mode === 'attr') {
    const attrCatalog: AutocompleteItem[] = CSS_SELECTOR_CATALOG.filter((entry) =>
      entry.selector.startsWith('[')
    ).map((entry) => ({
      id: `attr:${entry.selector}`,
      label: entry.selector,
      insertText: entry.selector,
      detail: entry.description,
      kind: 'attr',
    }));

    const itemSuggestions: AutocompleteItem[] = desktopItems.map((item) => {
      const sel = `[eos-name="${item.slug}"]`;
      return {
        id: `item:${item.slug}`,
        label: sel,
        insertText: sel,
        detail: `${item.type} · ${item.name}`,
        kind: 'attr',
      };
    });

    const combined = [...itemSuggestions, ...attrCatalog];
    const seen = new Set<string>();
    return combined
      .filter((item) => {
        if (seen.has(item.label)) return false;
        seen.add(item.label);
        return (
          !q ||
          item.label.toLowerCase().includes(q) ||
          item.detail.toLowerCase().includes(q)
        );
      })
      .slice(0, 10);
  }

  // CSS variable suggestions
  return themeVars
    .filter(
      (v) =>
        !q ||
        v.name.toLowerCase().includes(q) ||
        v.label.toLowerCase().includes(q)
    )
    .slice(0, 10)
    .map((v) => ({
      id: `var:${v.name}`,
      label: v.name,
      insertText: ctx.inValue ? `var(${v.name})` : v.name,
      detail: `${v.label}${v.value !== 'unset' ? ` · ${v.value}` : ''}`,
      kind: 'var',
      swatch: v.isColor ? v.value : undefined,
    }));
}
