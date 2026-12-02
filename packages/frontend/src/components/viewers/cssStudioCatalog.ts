/**
 * Catalog of verified selectors, theme variables, and curated recipes
 * for the EternalOS Custom CSS Studio.
 *
 * Every selector here maps to real DOM hooks in EternalOS (verified against
 * `cssSanitizer.ts` and `cssSelectorAliases.ts`).
 */

export type SnippetCategory = 'all' | 'windows' | 'bars' | 'icons' | 'effects' | 'vibes';

export interface CSSSnippet {
  id: string;
  name: string;
  category: Exclude<SnippetCategory, 'all'>;
  description: string;
  css: string;
}

export interface CSSSelectorEntry {
  selector: string;
  group: 'Surface & Bars' | 'Windows' | 'Icons & Dock' | 'Specific Targets';
  description: string;
  template?: string;
}

export interface ThemeVarDefinition {
  name: string;
  label: string;
  category: 'Core' | 'Chrome' | 'Bars & Icons';
  isColor?: boolean;
}

export const CSS_SELECTOR_CATALOG: CSSSelectorEntry[] = [
  // Surface & Bars
  { selector: '.user-desktop', group: 'Surface & Bars', description: 'Desktop canvas background & pseudo overlays' },
  { selector: '.menu-bar', group: 'Surface & Bars', description: 'Top menu bar (owner & visitor views)' },
  { selector: '.desktop-dock', group: 'Surface & Bars', description: 'Bottom classic strip or floating glass dock' },
  { selector: '[eos-part="conky"]', group: 'Surface & Bars', description: 'Conky-style desktop info overlay' },
  { selector: '.selection-rect', group: 'Surface & Bars', description: 'Drag marquee selection box' },

  // Windows
  { selector: '.window', group: 'Windows', description: 'All open window containers' },
  { selector: '[eos-part="titlebar"]', group: 'Windows', description: 'Window title bars (works on every theme)' },
  { selector: '[eos-part="title"]', group: 'Windows', description: 'Window title text' },
  { selector: '[eos-part="content"]', group: 'Windows', description: 'Window inner body area' },
  { selector: '[eos-part="close"]', group: 'Windows', description: 'Window close button (all button styles)' },
  { selector: '[eos-part="zoom"]', group: 'Windows', description: 'Window zoom / maximize button' },
  { selector: '[eos-part="collapse"]', group: 'Windows', description: 'Window collapse / shade button' },
  { selector: '.title-bar-stripes', group: 'Windows', description: 'Classic pinstripe title bar texture' },
  { selector: '.resize-handle', group: 'Windows', description: 'Bottom-right window resize grip' },
  { selector: '.folder-view', group: 'Windows', description: 'Folder window contents grid' },

  // Icons & Dock
  { selector: '.desktop-icon', group: 'Icons & Dock', description: 'All desktop icons (including Trash)' },
  { selector: '[eos-part="icon"]', group: 'Icons & Dock', description: 'Icon artwork container' },
  { selector: '.icon-label', group: 'Icons & Dock', description: 'Desktop icon filename labels' },
  { selector: '.sticker', group: 'Icons & Dock', description: 'Desktop collage stickers' },
  { selector: '[eos-name="trash"]', group: 'Icons & Dock', description: 'The Trash icon specifically' },

  // Specific Targets
  { selector: '[eos-name="my-item"]', group: 'Specific Targets', description: 'Target one item/window by slug (use Pick!)' },
  { selector: '.window[data-content-type="folder"]', group: 'Specific Targets', description: 'Only folder windows' },
  { selector: '.window[data-content-type="text"]', group: 'Specific Targets', description: 'Only text & note windows' },
  { selector: '.window[data-content-type="image"]', group: 'Specific Targets', description: 'Only image viewer windows' },
  { selector: '.window[data-content-type="code"]', group: 'Specific Targets', description: 'Only code viewer windows' },
  { selector: '[eos-type="folder"]', group: 'Specific Targets', description: 'All folders (icons & windows)' },
  { selector: '[eos-type="image"]', group: 'Specific Targets', description: 'All images (icons & windows)' },
  { selector: '[eos-extension="gif"]', group: 'Specific Targets', description: 'Files with a specific extension' },
];

export const THEME_VAR_DEFINITIONS: ThemeVarDefinition[] = [
  { name: '--accent', label: 'Accent color', category: 'Core', isColor: true },
  { name: '--window-bg', label: 'Window surface', category: 'Core', isColor: true },
  { name: '--window-text-color', label: 'Window text', category: 'Core', isColor: true },
  { name: '--window-text-secondary', label: 'Muted text', category: 'Core', isColor: true },
  { name: '--selection', label: 'Selection fill', category: 'Core', isColor: true },
  { name: '--selection-text', label: 'Selection text', category: 'Core', isColor: true },

  { name: '--platinum', label: 'Chrome base', category: 'Chrome', isColor: true },
  { name: '--highlight', label: 'Bevel highlight', category: 'Chrome', isColor: true },
  { name: '--shadow', label: 'Bevel shadow', category: 'Chrome', isColor: true },
  { name: '--appearance-button-bg', label: 'Button background', category: 'Chrome', isColor: true },
  { name: '--appearance-button-text', label: 'Button text', category: 'Chrome', isColor: true },

  { name: '--eos-menubar-bg', label: 'Menu bar fill', category: 'Bars & Icons', isColor: true },
  { name: '--eos-menubar-text', label: 'Menu bar text', category: 'Bars & Icons', isColor: true },
  { name: '--eos-menubar-border', label: 'Menu bar border', category: 'Bars & Icons', isColor: true },
  { name: '--appearance-title-text', label: 'Title bar text', category: 'Bars & Icons', isColor: true },
  { name: '--appearance-label-color', label: 'Icon label text', category: 'Bars & Icons', isColor: true },
];

export const CSS_SNIPPETS: CSSSnippet[] = [
  {
    id: 'frosted-windows',
    name: 'Frosted Glass Windows',
    category: 'windows',
    description: 'Translucent blur, crisp inner specular edge, and soft ambient shadow.',
    css: `/* Frosted Glass Windows */
.window {
  border-radius: 12px;
  overflow: hidden;
  backdrop-filter: blur(18px) saturate(160%);
  -webkit-backdrop-filter: blur(18px) saturate(160%);
  box-shadow:
    0 18px 42px rgba(0, 0, 0, 0.24),
    inset 0 1px 0 rgba(255, 255, 255, 0.45);
}

[eos-part="titlebar"] {
  background: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.72),
    rgba(235, 245, 255, 0.45)
  );
  border-bottom: 1px solid rgba(255, 255, 255, 0.35);
}

[eos-part="content"] {
  background: rgba(255, 255, 255, 0.78);
}`,
  },
  {
    id: 'custom-menubar',
    name: 'Midnight Glass Menu Bar',
    category: 'bars',
    description: 'Restyles the top menu bar with deep translucent ink and glowing accent border.',
    css: `/* Midnight Glass Menu Bar */
.menu-bar {
  background: linear-gradient(
    90deg,
    rgba(16, 20, 34, 0.88),
    rgba(30, 22, 54, 0.88)
  );
  color: #f4f7ff;
  border-bottom: 1px solid rgba(139, 178, 255, 0.35);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.28);
}`,
  },
  {
    id: 'gradient-titlebars',
    name: 'Sunset Gradient Title Bars',
    category: 'windows',
    description: 'Warm coral-to-violet gradient headers with crisp readable titles.',
    css: `/* Sunset Gradient Title Bars */
[eos-part="titlebar"] {
  background: linear-gradient(90deg, #ff7e5f 0%, #c850c0 55%, #4158d0 100%);
}

[eos-part="title"] {
  color: #ffffff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}`,
  },
  {
    id: 'floating-icons',
    name: 'Hover Lift Icons + Pill Labels',
    category: 'icons',
    description: 'Smooth icon lift on hover with clean glass pill badges behind labels.',
    css: `/* Hover Lift Icons + Pill Labels */
.desktop-icon {
  transition: transform 160ms ease, filter 160ms ease;
}

.desktop-icon:hover {
  transform: translateY(-4px) scale(1.04);
  filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.28));
}

.icon-label {
  border-radius: 999px;
  padding: 2px 8px;
  background: rgba(18, 22, 34, 0.68);
  color: #ffffff;
  backdrop-filter: blur(8px);
}`,
  },
  {
    id: 'per-type-windows',
    name: 'Color-Coded Window Types',
    category: 'windows',
    description: 'Distinct accent title bars for Folder, Text, Image, and Code windows.',
    css: `/* Color-Coded Window Types */
.window[data-content-type="folder"] [eos-part="titlebar"] {
  background: linear-gradient(180deg, #ff9ec4, #f05a94);
}
.window[data-content-type="text"] [eos-part="titlebar"] {
  background: linear-gradient(180deg, #7ee8a9, #2fa36b);
}
.window[data-content-type="image"] [eos-part="titlebar"] {
  background: linear-gradient(180deg, #b6a6ff, #6b52d6);
}
.window[data-content-type="code"] [eos-part="titlebar"] {
  background: linear-gradient(180deg, #4b5568, #1f2430);
}
.window[data-content-type="folder"] [eos-part="title"],
.window[data-content-type="text"] [eos-part="title"],
.window[data-content-type="image"] [eos-part="title"],
.window[data-content-type="code"] [eos-part="title"] {
  color: #ffffff;
  text-shadow: 0 1px 1px rgba(0, 0, 0, 0.35);
}`,
  },
  {
    id: 'neon-dock',
    name: 'Cyber Glow Floating Dock',
    category: 'bars',
    description: 'Turns the floating dock into a sleek neon-rimmed glass capsule.',
    css: `/* Cyber Glow Floating Dock (enable Floating Dock in Appearance → Bar) */
.desktop-dock {
  background: rgba(15, 18, 30, 0.78);
  border: 1px solid rgba(114, 241, 184, 0.5);
  box-shadow:
    0 12px 32px rgba(0, 0, 0, 0.42),
    0 0 18px rgba(114, 241, 184, 0.22);
}`,
  },
  {
    id: 'crt-scanlines',
    name: 'CRT Scanlines & Soft Vignette',
    category: 'effects',
    description: 'Subtle retro CRT scanline overlay across the entire desktop.',
    css: `/* CRT Scanlines & Vignette */
.user-desktop::after {
  content: '';
  position: fixed;
  inset: 0;
  background:
    repeating-linear-gradient(
      0deg,
      transparent,
      transparent 2px,
      rgba(0, 0, 0, 0.08) 2px,
      rgba(0, 0, 0, 0.08) 4px
    ),
    radial-gradient(circle at center, transparent 58%, rgba(0, 0, 0, 0.25) 100%);
  pointer-events: none;
  z-index: 99990;
}`,
  },
  {
    id: 'y2k-kawaii',
    name: '✿ Y2K Kawaii Complete',
    category: 'vibes',
    description: 'Pastel menu bar, rainbow window headers, sparkle hover icons, and soft marquee.',
    css: `/* ✿ Y2K Kawaii Desktop ✿ */
.menu-bar {
  background: linear-gradient(90deg, #ffd1e8 0%, #e4d5ff 50%, #cdeeff 100%);
  color: #5b1846;
  border-bottom: 1px solid #f095c2;
}

.window {
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 8px 24px rgba(255, 105, 180, 0.22);
}

.window[data-content-type="folder"] [eos-part="titlebar"] {
  background: linear-gradient(180deg, #ffb6d9 0%, #ff69b4 100%);
}
.window[data-content-type="text"] [eos-part="titlebar"] {
  background: linear-gradient(180deg, #a6f7c2 0%, #3cb371 100%);
}
.window[data-content-type="image"] [eos-part="titlebar"] {
  background: linear-gradient(180deg, #e0d4ff 0%, #9370db 100%);
}
.window [eos-part="title"] {
  color: #ffffff;
  text-shadow: 0 1px 1px rgba(105, 0, 60, 0.45);
}

.desktop-icon {
  transition: transform 150ms ease, filter 150ms ease;
}
.desktop-icon:hover {
  filter: drop-shadow(0 0 8px #ff69b4);
  transform: translateY(-2px) scale(1.06);
}

.selection-rect {
  border: 2px solid #ff69b4 !important;
  background: rgba(255, 105, 180, 0.14) !important;
  border-radius: 6px;
}`,
  },
];
