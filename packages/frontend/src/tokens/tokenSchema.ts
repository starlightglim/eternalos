/**
 * Design Token Schema for EternalOS
 *
 * Single source of truth for every customizable visual property.
 * Adding a new property = adding ONE entry to TOKEN_REGISTRY.
 *
 * Each token defines:
 *   - Where it lives on UserProfile (profileKey for legacy, null for designTokens blob)
 *   - How it renders in the Appearance Panel (tab, group, valueType)
 *   - How it compiles to CSS (cssVars, cssRule, derivedVars)
 */

// Variant-registered conditional tokens (the sprite/skin system) join the
// token pipeline through this import. `variants/registry` has no runtime
// dependency on this module (its `variants/types` import is type-only and
// erased), so this edge cannot become a cycle.
import { variantRegistry } from '../variants/registry';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Token value type — determines validation, UI control, and CSS output.
 *
 * - color:    Hex only (#RRGGBB). Rendered with native color picker.
 * - cssColor: Hex, rgb(), hsl(), gradients, images. Rendered with RichColorField.
 * - font:     Font catalog ID. Rendered with FontField.
 * - number:   Bounded numeric. Rendered with SliderField.
 * - boolean:  Toggle. Rendered with checkbox.
 * - cssText:  Free-form CSS (e.g. customCSS). Not rendered in panel.
 * - text:     Plain text or CSS value. Rendered with a text field.
 * - select:   Enumerated value. Rendered with a select field.
 */
export type TokenValueType = 'color' | 'cssColor' | 'font' | 'number' | 'boolean' | 'cssText' | 'text' | 'select';

export interface NumberConstraints {
  min: number;
  max: number;
  unit: 'px' | '%' | '';
  step?: number;
}

/**
 * Transform applied to a token's value to derive a secondary CSS variable.
 */
export type DerivedTransform =
  | 'contrastText'    // isDarkColor → #FFF / #000
  | 'secondaryText'   // isDarkColor → #CCC / #666
  | 'darken18'        // adjustColor(hex, -18)
  | 'selectionText'   // isDarkColor → #FFF / #000  (alias, same logic)
  | 'gradientImage';  // the value itself when it is a CSS gradient (for background-image)

export interface DerivedVar {
  cssVar: string;
  transform: DerivedTransform;
}

export interface CSSRuleTemplate {
  selector: string;   // e.g. '.user-desktop [eos-part="titlebar"]'
  property: string;   // e.g. 'background'
  important?: boolean;
}

export interface TokenDefinition {
  /** Dot-path identifier, e.g. 'window.titleBar.background' */
  path: string;

  /**
   * Flat key on UserProfile for legacy fields (e.g. 'accentColor').
   * Set to null for tokens stored in the designTokens blob.
   */
  profileKey: string | null;

  // UI metadata
  label: string;
  hint: string;
  tab: 'themes' | 'palette' | 'icons' | 'windows' | 'controls' | 'typography' | 'preview';
  group?: string;

  // Value
  valueType: TokenValueType;
  defaultValue: string | number | boolean;
  options?: Array<{ value: string; label: string }>;
  numberConstraints?: NumberConstraints;

  // CSS output
  /** CSS custom properties to set on :root */
  cssVars?: string[];
  /** Structured CSS rule to inject */
  cssRule?: CSSRuleTemplate;
  /** Derived CSS variables computed from this token's value */
  derivedVars?: DerivedVar[];

  /**
   * When true, the structured CSS rule is excluded from
   * [data-theme-immune] panels (e.g. Appearance Panel).
   */
  excludeFromImmune?: boolean;

  /**
   * Conditional token: only rendered in Appearance Panel and compiled to CSS
   * when the specified variant is active for the given slot.
   */
  condition?: {
    slotId: string;
    variantId: string;
  };
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

export const TOKEN_REGISTRY: TokenDefinition[] = [
  // =========================================================================
  // PALETTE TAB — Core colors
  // =========================================================================
  {
    path: 'color.accent',
    profileKey: 'accentColor',
    label: 'Accent',
    hint: 'Selections, active states, highlights',
    tab: 'palette',
    valueType: 'cssColor',
    defaultValue: '#000080',
    cssVars: ['--selection', '--accent'],
    derivedVars: [
      { cssVar: '--selection-text', transform: 'selectionText' },
    ],
  },
  {
    path: 'color.desktop',
    profileKey: 'desktopColor',
    label: 'Desktop',
    hint: 'Main desktop fill under wallpaper and icons',
    tab: 'palette',
    valueType: 'cssColor',
    defaultValue: '#C0C0C0',
    cssVars: ['--custom-desktop-color'],
    derivedVars: [
      { cssVar: '--desktop-text-color', transform: 'contrastText' },
      // background-color cannot hold a gradient (the value is dropped and
      // the desktop turns transparent); the plain wallpaper paints this as
      // its background-image instead. See styles/wallpapers.css.
      { cssVar: '--custom-desktop-image', transform: 'gradientImage' },
    ],
  },
  {
    path: 'color.windowBg',
    profileKey: 'windowBgColor',
    label: 'Window Surface',
    hint: 'Window content backgrounds',
    tab: 'palette',
    valueType: 'cssColor',
    defaultValue: '#FFFFFF',
    cssVars: ['--window-bg'],
    derivedVars: [
      { cssVar: '--window-text-color', transform: 'contrastText' },
      { cssVar: '--window-text-secondary', transform: 'secondaryText' },
      { cssVar: '--text-color', transform: 'contrastText' },
      { cssVar: '--text-color-secondary', transform: 'secondaryText' },
    ],
  },
  {
    path: 'color.label',
    profileKey: 'labelColor',
    label: 'Labels',
    hint: 'Desktop item labels and similar metadata text',
    tab: 'palette',
    valueType: 'cssColor',
    defaultValue: '#000000',
    cssVars: ['--appearance-label-color'],
    cssRule: { selector: '.user-desktop [eos-part="label"]', property: 'color' },
  },

  // =========================================================================
  // WINDOWS TAB — Title bar, border, shadow
  // =========================================================================
  {
    path: 'window.titleBar.background',
    profileKey: 'titleBarBgColor',
    label: 'Title Bar',
    hint: 'Window title strip color or gradient',
    tab: 'windows',
    group: 'Title Bar',
    valueType: 'cssColor',
    defaultValue: '#C0C0C0',
    cssVars: ['--title-bar-active'],
    derivedVars: [
      { cssVar: '--title-bar-inactive', transform: 'darken18' },
    ],
    cssRule: { selector: '.user-desktop [eos-part="titlebar"]', property: 'background' },
  },
  {
    path: 'window.titleBar.textColor',
    profileKey: 'titleBarTextColor',
    label: 'Title Text',
    hint: 'Window title text color',
    tab: 'windows',
    group: 'Title Bar',
    valueType: 'cssColor',
    defaultValue: '#000000',
    cssVars: ['--appearance-title-text'],
    cssRule: { selector: '.user-desktop [eos-part="title"]', property: 'color' },
  },
  {
    path: 'window.border.color',
    profileKey: 'windowBorderColor',
    label: 'Window Border',
    hint: 'Window outline and frame color',
    tab: 'windows',
    group: 'Border & Shape',
    valueType: 'cssColor',
    defaultValue: '#000000',
    cssVars: ['--border'],
  },
  {
    path: 'window.border.radius',
    profileKey: 'windowBorderRadius',
    label: 'Window Radius',
    hint: 'Outer rounding of windows',
    tab: 'windows',
    group: 'Border & Shape',
    valueType: 'number',
    defaultValue: 0,
    numberConstraints: { min: 0, max: 24, unit: 'px' },
    // Compiled via special handling in the compiler (needs inner radius + overflow)
  },
  {
    path: 'window.shadow',
    profileKey: 'windowShadow',
    label: 'Window Shadow',
    hint: 'Depth and shadow softness',
    tab: 'windows',
    group: 'Border & Shape',
    valueType: 'number',
    defaultValue: 2,
    numberConstraints: { min: 0, max: 32, unit: 'px' },
    // Compiled via special handling (formula-based shadow)
  },
  {
    path: 'window.opacity',
    profileKey: 'windowOpacity',
    label: 'Window Opacity',
    hint: 'Transparency of window content (hover restores full)',
    tab: 'windows',
    group: 'Border & Shape',
    valueType: 'number',
    defaultValue: 100,
    numberConstraints: { min: 30, max: 100, unit: '%' },
    // Compiled via special handling (opacity + hover rule)
  },
  {
    path: 'window.backdropBlur',
    profileKey: null,
    label: 'Frosted Glass Blur',
    hint: 'Turn any theme into translucent frosted glass behind windows',
    tab: 'windows',
    group: 'Border & Shape',
    valueType: 'number',
    defaultValue: 0,
    numberConstraints: { min: 0, max: 32, unit: 'px' },
    cssVars: ['--eos-window-blur'],
  },
  {
    path: 'desktop.wallpaper.blur',
    profileKey: null,
    label: 'Wallpaper Blur',
    hint: 'Softly blur busy photo wallpapers so icons pop',
    tab: 'palette',
    group: 'Wallpaper Atmosphere',
    valueType: 'number',
    defaultValue: 0,
    numberConstraints: { min: 0, max: 24, unit: 'px' },
    cssVars: ['--eos-wallpaper-blur'],
  },
  {
    path: 'desktop.wallpaper.dim',
    profileKey: null,
    label: 'Wallpaper Dim',
    hint: 'Darken bright wallpapers for sharper desktop icon contrast',
    tab: 'palette',
    group: 'Wallpaper Atmosphere',
    valueType: 'number',
    defaultValue: 0,
    numberConstraints: { min: 0, max: 70, unit: '%' },
    cssVars: ['--eos-wallpaper-dim'],
  },
  {
    path: 'desktop.motion',
    profileKey: null,
    label: 'Transition Feel',
    hint: 'How smoothly theme colors and hover states transition',
    tab: 'controls',
    group: 'Motion & Feel',
    valueType: 'select',
    defaultValue: 'smooth',
    options: [
      { value: 'smooth', label: 'Smooth (180ms)' },
      { value: 'snappy', label: 'Snappy (90ms)' },
      { value: 'instant', label: 'Instant (0ms)' },
    ],
    cssVars: ['--eos-motion-ms'],
  },

  // =========================================================================
  // CONTROLS TAB — Buttons, inputs
  // =========================================================================
  {
    path: 'controls.button.background',
    profileKey: 'buttonBgColor',
    label: 'Button Fill',
    hint: 'Buttons, inputs, selects, and controls',
    tab: 'controls',
    valueType: 'cssColor',
    defaultValue: '#C0C0C0',
    cssVars: ['--appearance-button-bg'],
    excludeFromImmune: true,
  },
  {
    path: 'controls.button.textColor',
    profileKey: 'buttonTextColor',
    label: 'Button Text',
    hint: 'Button and control label color',
    tab: 'controls',
    valueType: 'cssColor',
    defaultValue: '#000000',
    cssVars: ['--appearance-button-text'],
    excludeFromImmune: true,
  },
  {
    path: 'controls.button.borderColor',
    profileKey: 'buttonBorderColor',
    label: 'Button Border',
    hint: 'Button and control stroke color',
    tab: 'controls',
    valueType: 'cssColor',
    defaultValue: '#000000',
    cssVars: ['--appearance-button-border'],
    excludeFromImmune: true,
  },
  {
    path: 'controls.borderRadius',
    profileKey: 'controlBorderRadius',
    label: 'Control Radius',
    hint: 'Buttons, fields, and window controls',
    tab: 'controls',
    valueType: 'number',
    defaultValue: 3,
    numberConstraints: { min: 0, max: 24, unit: 'px' },
    excludeFromImmune: true,
  },

  // =========================================================================
  // CONTROLS TAB — Viewer surfaces
  // =========================================================================
  {
    path: 'surface.content',
    profileKey: null,
    label: 'Viewer Content',
    hint: 'Document, form, and viewer content backgrounds',
    tab: 'controls',
    group: 'Viewer Surfaces',
    valueType: 'cssColor',
    defaultValue: '',
    cssVars: ['--eos-surface-content'],
  },
  {
    path: 'surface.toolbar',
    profileKey: null,
    label: 'Viewer Toolbar',
    hint: 'Toolbars, status bars, and utility chrome',
    tab: 'controls',
    group: 'Viewer Surfaces',
    valueType: 'cssColor',
    defaultValue: '',
    cssVars: ['--eos-surface-toolbar'],
  },
  {
    path: 'surface.preview',
    profileKey: null,
    label: 'Preview Surface',
    hint: 'Media, game, and code preview backgrounds',
    tab: 'controls',
    group: 'Viewer Surfaces',
    valueType: 'cssColor',
    defaultValue: '',
    cssVars: ['--eos-surface-preview'],
  },
  {
    path: 'surface.textColor',
    profileKey: null,
    label: 'Window Text',
    hint: 'Primary text color inside windows (useful for frosted glass or tinted surfaces)',
    tab: 'controls',
    group: 'Viewer Surfaces',
    valueType: 'cssColor',
    defaultValue: '',
    cssVars: ['--eos-surface-text'],
  },
  {
    path: 'color.status.success',
    profileKey: null,
    label: 'Success Color',
    hint: 'Completed states, healthy status, and positive actions',
    tab: 'controls',
    group: 'Status Colors',
    valueType: 'cssColor',
    defaultValue: '#006600',
    cssVars: ['--success'],
  },
  {
    path: 'color.status.danger',
    profileKey: null,
    label: 'Danger Color',
    hint: 'Errors, destructive actions, and warning states',
    tab: 'controls',
    group: 'Status Colors',
    valueType: 'cssColor',
    defaultValue: '#990000',
    cssVars: ['--danger'],
  },

  // =========================================================================
  // TYPOGRAPHY TAB — Fonts, smoothing
  // =========================================================================
  {
    path: 'typography.systemFont',
    profileKey: 'systemFont',
    label: 'System Font',
    hint: 'Titles, menus, and window chrome',
    tab: 'typography',
    valueType: 'font',
    defaultValue: 'chicago',
    cssVars: ['--font-chicago'],
  },
  {
    path: 'typography.bodyFont',
    profileKey: 'bodyFont',
    label: 'Body Font',
    hint: 'Labels, content, and descriptive text',
    tab: 'typography',
    valueType: 'font',
    defaultValue: 'geneva',
    cssVars: ['--font-geneva'],
  },
  {
    path: 'typography.monoFont',
    profileKey: 'monoFont',
    label: 'Mono Font',
    hint: 'Code, hex values, and fixed-width text',
    tab: 'typography',
    valueType: 'font',
    defaultValue: 'monaco',
    cssVars: ['--font-monaco'],
  },
  {
    path: 'typography.fontSmoothing',
    profileKey: 'fontSmoothing',
    label: 'Font Smoothing',
    hint: 'Crisper retro edges or softer text rendering',
    tab: 'typography',
    valueType: 'boolean',
    defaultValue: false,
    // Special handling in compiler (sets body style, not CSS var)
  },

  // =========================================================================
  // NEW TOKENS — Window chrome (stored in designTokens blob)
  // =========================================================================
  {
    path: 'window.titleBar.height',
    profileKey: null,
    label: 'Title Bar Height',
    hint: 'Height of the window title strip',
    tab: 'windows',
    group: 'Title Bar',
    valueType: 'number',
    defaultValue: 20,
    numberConstraints: { min: 16, max: 40, unit: 'px' },
    cssVars: ['--eos-titlebar-height'],
  },
  {
    path: 'window.titleBar.textShadow',
    profileKey: null,
    label: 'Title Text Shadow',
    hint: 'Shadow behind title text (e.g. 1px 1px 2px rgba(0,0,0,0.5))',
    tab: 'windows',
    group: 'Title Bar',
    valueType: 'text',
    defaultValue: '',
    cssRule: { selector: '.user-desktop [eos-part="title"]', property: 'text-shadow' },
  },
  {
    path: 'window.border.width',
    profileKey: null,
    label: 'Border Width',
    hint: 'Window frame thickness',
    tab: 'windows',
    group: 'Border & Shape',
    valueType: 'number',
    defaultValue: 2,
    numberConstraints: { min: 1, max: 6, unit: 'px' },
    cssVars: ['--eos-window-border-width'],
  },
  {
    path: 'window.closeButton.size',
    profileKey: null,
    label: 'Button Size',
    hint: 'Width and height of window control buttons',
    tab: 'windows',
    group: 'Window Buttons',
    valueType: 'number',
    defaultValue: 11,
    numberConstraints: { min: 8, max: 24, unit: 'px' },
    cssVars: ['--eos-window-button-size'],
  },

  // =========================================================================
  // NEW TOKENS — Menu bar
  // =========================================================================
  {
    path: 'menuBar.background',
    profileKey: null,
    label: 'Menu Background',
    hint: 'Menu bar background color or gradient',
    tab: 'controls',
    group: 'Menu Bar',
    valueType: 'cssColor',
    defaultValue: '',
    cssVars: ['--eos-menubar-bg'],
  },
  {
    path: 'menuBar.textColor',
    profileKey: null,
    label: 'Menu Text',
    hint: 'Menu bar text color',
    tab: 'controls',
    group: 'Menu Bar',
    valueType: 'cssColor',
    defaultValue: '',
    cssVars: ['--eos-menubar-text'],
  },
  {
    path: 'menuBar.borderColor',
    profileKey: null,
    label: 'Menu Border',
    hint: 'Menu bar bottom hairline color',
    tab: 'controls',
    group: 'Menu Bar',
    valueType: 'cssColor',
    defaultValue: '',
    cssVars: ['--eos-menubar-border'],
  },
  {
    path: 'menuBar.height',
    profileKey: null,
    label: 'Menu Height',
    hint: 'Menu bar height',
    tab: 'controls',
    group: 'Menu Bar',
    valueType: 'number',
    defaultValue: 20,
    numberConstraints: { min: 16, max: 40, unit: 'px' },
    cssVars: ['--menu-bar-height'],
  },
  {
    path: 'dock.style',
    profileKey: null,
    label: 'Bottom Dock',
    hint: 'Classic minimized strip, Floating Glass Dock, or Hidden',
    tab: 'controls',
    group: 'Menu Bar',
    valueType: 'select',
    defaultValue: 'classic',
    options: [
      { value: 'classic', label: 'Classic Strip' },
      { value: 'floating', label: 'Floating Glass Dock' },
      { value: 'hidden', label: 'Hidden' },
    ],
  },
  {
    path: 'room.soundtrackItemId',
    profileKey: null,
    label: 'Room Soundtrack',
    hint: 'Optional uploaded audio track shown as a Now Playing pill in the menu bar',
    tab: 'controls',
    group: 'Menu Bar',
    valueType: 'text',
    defaultValue: '',
  },

  // =========================================================================
  // NEW TOKENS — Scrollbar
  // =========================================================================
  {
    path: 'scrollbar.track',
    profileKey: null,
    label: 'Track Color',
    hint: 'Scrollbar track background',
    tab: 'controls',
    group: 'Scrollbar',
    valueType: 'cssColor',
    defaultValue: '',
    cssVars: ['--eos-scrollbar-track'],
  },
  {
    path: 'scrollbar.thumb',
    profileKey: null,
    label: 'Thumb Color',
    hint: 'Scrollbar thumb background',
    tab: 'controls',
    group: 'Scrollbar',
    valueType: 'cssColor',
    defaultValue: '',
    cssVars: ['--eos-scrollbar-thumb'],
  },
  {
    path: 'scrollbar.width',
    profileKey: null,
    label: 'Scrollbar Width',
    hint: 'Scrollbar width',
    tab: 'controls',
    group: 'Scrollbar',
    valueType: 'number',
    defaultValue: 16,
    numberConstraints: { min: 8, max: 24, unit: 'px' },
    cssVars: ['--eos-scrollbar-width'],
  },

  // =========================================================================
  // NEW TOKENS — Icons
  // =========================================================================
  {
    path: 'icon.pack',
    profileKey: null,
    label: 'Icon Pack',
    hint: 'Visual style for all desktop & folder icons',
    tab: 'icons',
    group: 'Icons',
    valueType: 'select',
    defaultValue: 'tinted',
    options: [
      { value: 'tinted', label: 'Tinted Duo' },
      { value: 'line', label: 'Studio Line' },
      { value: 'pixel', label: 'Crisp Pixel' },
      { value: 'glass', label: 'Frosted Glass' },
    ],
  },
  {
    path: 'icon.tint',
    profileKey: null,
    label: 'Icon Tint',
    hint: 'Custom icon accent color (blank = auto-match theme accent)',
    tab: 'icons',
    group: 'Icons',
    valueType: 'cssColor',
    defaultValue: '',
    cssVars: ['--eos-icon-tint'],
  },
  {
    path: 'icon.size',
    profileKey: null,
    label: 'Icon Size',
    hint: 'Desktop icon dimensions',
    tab: 'icons',
    group: 'Icons',
    valueType: 'number',
    defaultValue: 40,
    numberConstraints: { min: 24, max: 64, unit: 'px' },
    cssVars: ['--icon-size'],
  },
  {
    path: 'icon.labelSize',
    profileKey: null,
    label: 'Label Size',
    hint: 'Font size for icon labels',
    tab: 'icons',
    group: 'Icons',
    valueType: 'number',
    defaultValue: 11,
    numberConstraints: { min: 9, max: 14, unit: 'px' },
    cssVars: ['--eos-icon-label-size'],
  },
  {
    path: 'icon.labelShadow',
    profileKey: null,
    label: 'Label Shadow',
    hint: 'Text shadow on icon labels (e.g. 1px 1px 2px rgba(0,0,0,0.8))',
    tab: 'icons',
    group: 'Icons',
    valueType: 'cssColor',
    defaultValue: '',
    cssVars: ['--eos-icon-label-shadow'],
  },
  {
    path: 'icon.labelBg',
    profileKey: null,
    label: 'Label Pill Fill',
    hint: 'Optional subtle pill background behind desktop icon labels',
    tab: 'icons',
    group: 'Icons',
    valueType: 'cssColor',
    defaultValue: '',
    cssVars: ['--eos-icon-label-bg'],
  },
  {
    path: 'icon.default.folder',
    profileKey: null,
    label: 'Default Folder Icon',
    hint: 'Custom default icon for all folders (URL or lib:<id>)',
    tab: 'icons',
    group: 'Default Icons by Type',
    valueType: 'text',
    defaultValue: '',
  },
  {
    path: 'icon.default.text',
    profileKey: null,
    label: 'Default Text Icon',
    hint: 'Custom default icon for notes & text files',
    tab: 'icons',
    group: 'Default Icons by Type',
    valueType: 'text',
    defaultValue: '',
  },
  {
    path: 'icon.default.image',
    profileKey: null,
    label: 'Default Image Icon',
    hint: 'Custom default icon for images',
    tab: 'icons',
    group: 'Default Icons by Type',
    valueType: 'text',
    defaultValue: '',
  },
  {
    path: 'icon.default.audio',
    profileKey: null,
    label: 'Default Audio Icon',
    hint: 'Custom default icon for audio files',
    tab: 'icons',
    group: 'Default Icons by Type',
    valueType: 'text',
    defaultValue: '',
  },
  {
    path: 'icon.default.video',
    profileKey: null,
    label: 'Default Video Icon',
    hint: 'Custom default icon for videos',
    tab: 'icons',
    group: 'Default Icons by Type',
    valueType: 'text',
    defaultValue: '',
  },
  {
    path: 'icon.default.pdf',
    profileKey: null,
    label: 'Default PDF Icon',
    hint: 'Custom default icon for PDF documents',
    tab: 'icons',
    group: 'Default Icons by Type',
    valueType: 'text',
    defaultValue: '',
  },
  {
    path: 'icon.default.link',
    profileKey: null,
    label: 'Default Link Icon',
    hint: 'Custom default icon for web links',
    tab: 'icons',
    group: 'Default Icons by Type',
    valueType: 'text',
    defaultValue: '',
  },
  {
    path: 'icon.default.widget',
    profileKey: null,
    label: 'Default Widget Icon',
    hint: 'Custom default icon for widgets',
    tab: 'icons',
    group: 'Default Icons by Type',
    valueType: 'text',
    defaultValue: '',
  },
  {
    path: 'icon.default.app',
    profileKey: null,
    label: 'Default App Icon',
    hint: 'Custom default icon for apps',
    tab: 'icons',
    group: 'Default Icons by Type',
    valueType: 'text',
    defaultValue: '',
  },

  // =========================================================================
  // STRUCTURAL TOKENS — toggles, enums, and layout modifiers
  // =========================================================================
  {
    path: 'window.titleBar.stripes',
    profileKey: null,
    label: 'Title Bar Stripes',
    hint: 'Show classic Mac horizontal lines in the title bar',
    tab: 'windows',
    group: 'Title Bar',
    valueType: 'boolean',
    defaultValue: true,
    // Compiled via special handling (hides .titleBarStripes)
  },
  {
    path: 'window.innerBevel',
    profileKey: null,
    label: 'Inner Bevel',
    hint: 'Classic Mac 3D highlight/shadow inside windows',
    tab: 'windows',
    group: 'Border & Shape',
    valueType: 'boolean',
    defaultValue: true,
    // Compiled via special handling (removes inner border)
  },
  {
    path: 'window.border.style',
    profileKey: null,
    label: 'Border Style',
    hint: 'solid, double, ridge, groove, inset, outset, or none',
    tab: 'windows',
    group: 'Border & Shape',
    valueType: 'select',
    defaultValue: 'solid',
    options: [
      { value: 'solid', label: 'Solid' },
      { value: 'double', label: 'Double' },
      { value: 'ridge', label: 'Ridge' },
      { value: 'groove', label: 'Groove' },
      { value: 'inset', label: 'Inset' },
      { value: 'outset', label: 'Outset' },
      { value: 'none', label: 'None' },
    ],
    cssVars: ['--eos-window-border-style'],
  },
  {
    path: 'window.border.topRadius',
    profileKey: null,
    label: 'Top Radius',
    hint: 'Top corner rounding (overrides Window Radius for top)',
    tab: 'windows',
    group: 'Border & Shape',
    valueType: 'number',
    defaultValue: -1,
    numberConstraints: { min: -1, max: 24, unit: 'px' },
    // -1 means "use window.border.radius". Compiled via special handling.
  },
  {
    path: 'window.border.bottomRadius',
    profileKey: null,
    label: 'Bottom Radius',
    hint: 'Bottom corner rounding (overrides Window Radius for bottom)',
    tab: 'windows',
    group: 'Border & Shape',
    valueType: 'number',
    defaultValue: -1,
    numberConstraints: { min: -1, max: 24, unit: 'px' },
    // -1 means "use window.border.radius". Compiled via special handling.
  },
  {
    path: 'window.closeButton.shape',
    profileKey: null,
    label: 'Button Shape',
    hint: 'square, circle, or rounded',
    tab: 'windows',
    group: 'Window Buttons',
    valueType: 'select',
    defaultValue: 'square',
    options: [
      { value: 'square', label: 'Square' },
      { value: 'circle', label: 'Circle' },
      { value: 'rounded', label: 'Rounded' },
    ],
    // Compiled via special handling (border-radius on close/zoom/collapse)
  },
  {
    path: 'icon.selectedStyle',
    profileKey: null,
    label: 'Selected Style',
    hint: 'How selected icons highlight: subtle, label, outline, glow, or none',
    tab: 'icons',
    group: 'Icons',
    valueType: 'select',
    defaultValue: 'subtle',
    options: [
      { value: 'subtle', label: 'Subtle Tint' },
      { value: 'label', label: 'Label Only' },
      { value: 'outline', label: 'Crisp Outline' },
      { value: 'glow', label: 'Soft Glow' },
      { value: 'none', label: 'None' },
    ],
    // Compiled via special handling
  },
  {
    path: 'cursor.style',
    profileKey: null,
    label: 'Cursor',
    hint: 'default, pointer, crosshair, or a custom CSS cursor value',
    tab: 'palette',
    group: 'Cursor',
    valueType: 'text',
    defaultValue: '',
    cssVars: ['--eos-cursor'],
  },

  // =========================================================================
  // CURSOR IMAGE TOKENS — Custom cursor images per state (Skin system)
  // These are cssText tokens storing URL paths. Compiled via special cursor
  // handling in tokenCompiler.ts to emit cursor: url(...) CSS rules.
  // =========================================================================
  {
    path: 'cursor.image.default',
    profileKey: null,
    label: 'Default Cursor',
    hint: 'Custom cursor image for default/arrow state',
    tab: 'controls',
    group: 'Custom Cursors',
    valueType: 'cssText',
    defaultValue: '',
  },
  {
    path: 'cursor.image.pointer',
    profileKey: null,
    label: 'Pointer Cursor',
    hint: 'Custom cursor for links and buttons',
    tab: 'controls',
    group: 'Custom Cursors',
    valueType: 'cssText',
    defaultValue: '',
  },
  {
    path: 'cursor.image.grab',
    profileKey: null,
    label: 'Grab Cursor',
    hint: 'Custom cursor for draggable elements (title bars)',
    tab: 'controls',
    group: 'Custom Cursors',
    valueType: 'cssText',
    defaultValue: '',
  },
  {
    path: 'cursor.image.grabbing',
    profileKey: null,
    label: 'Grabbing Cursor',
    hint: 'Custom cursor while actively dragging',
    tab: 'controls',
    group: 'Custom Cursors',
    valueType: 'cssText',
    defaultValue: '',
  },
  {
    path: 'cursor.image.text',
    profileKey: null,
    label: 'Text Cursor',
    hint: 'Custom cursor for text input areas',
    tab: 'controls',
    group: 'Custom Cursors',
    valueType: 'cssText',
    defaultValue: '',
  },

  // =========================================================================
  // DECORATIVE COLLAGE & SCRAPBOOK TOKENS (Window Frames, Stickers, Menu Bar, Trash)
  // =========================================================================
  {
    path: 'window.frame.pattern',
    profileKey: null,
    label: 'Decorative Frame',
    hint: 'Repeating decorative motif border around every window',
    tab: 'windows',
    group: 'Decorative Frame',
    valueType: 'select',
    defaultValue: 'none',
    options: [
      { value: 'none', label: 'None' },
      { value: 'hearts', label: 'Pixel Hearts' },
      { value: 'bows', label: 'Ribbons & Bows' },
      { value: 'stars', label: 'Stars' },
      { value: 'lace', label: 'Scallop Lace' },
      { value: 'checker', label: 'Checkerboard' },
      { value: 'sparkles', label: 'Sparkles' },
    ],
  },
  {
    path: 'window.frame.width',
    profileKey: null,
    label: 'Frame Thickness',
    hint: 'Border width for decorative window frames',
    tab: 'windows',
    group: 'Decorative Frame',
    valueType: 'number',
    defaultValue: 13,
    numberConstraints: { min: 8, max: 22, unit: 'px' },
    cssVars: ['--eos-window-frame-width'],
  },
  {
    path: 'window.titleBar.motif',
    profileKey: null,
    label: 'Title Bar Motif',
    hint: 'Repeating decorative pattern inside the window title bar',
    tab: 'windows',
    group: 'Decorative Frame',
    valueType: 'select',
    defaultValue: 'none',
    options: [
      { value: 'none', label: 'None' },
      { value: 'hearts', label: 'Hearts' },
      { value: 'bows', label: 'Bows' },
      { value: 'stars', label: 'Stars' },
      { value: 'sparkles', label: 'Sparkles' },
      { value: 'lace', label: 'Lace Dots' },
    ],
  },
  {
    path: 'window.sticker',
    profileKey: null,
    label: 'Corner Sticker',
    hint: 'Built-in charm or uploaded PNG perched on window corners',
    tab: 'windows',
    group: 'Decorative Frame',
    valueType: 'cssText',
    defaultValue: '',
  },
  {
    path: 'window.sticker.position',
    profileKey: null,
    label: 'Sticker Corner',
    hint: 'Which corner of each window displays the sticker',
    tab: 'windows',
    group: 'Decorative Frame',
    valueType: 'select',
    defaultValue: 'bottom-right',
    options: [
      { value: 'bottom-right', label: 'Bottom Right' },
      { value: 'bottom-left', label: 'Bottom Left' },
      { value: 'top-right', label: 'Top Right' },
      { value: 'top-left', label: 'Top Left' },
    ],
  },
  {
    path: 'window.sticker.size',
    profileKey: null,
    label: 'Sticker Size',
    hint: 'Corner sticker dimensions',
    tab: 'windows',
    group: 'Decorative Frame',
    valueType: 'number',
    defaultValue: 38,
    numberConstraints: { min: 22, max: 72, unit: 'px' },
    cssVars: ['--eos-window-sticker-size'],
  },
  {
    path: 'window.buttons.closeChar',
    profileKey: null,
    label: 'Close Symbol',
    hint: 'Custom symbol for Text window buttons (e.g. ♡, ×, ✕, ★)',
    tab: 'windows',
    group: 'Window Controls',
    valueType: 'text',
    defaultValue: '×',
  },
  {
    path: 'window.buttons.zoomChar',
    profileKey: null,
    label: 'Zoom Symbol',
    hint: 'Custom symbol for Text zoom button (e.g. ♡, □, ✦)',
    tab: 'windows',
    group: 'Window Controls',
    valueType: 'text',
    defaultValue: '□',
  },
  {
    path: 'window.buttons.collapseChar',
    profileKey: null,
    label: 'Collapse Symbol',
    hint: 'Custom symbol for Text collapse button (e.g. −, ·, ✿)',
    tab: 'windows',
    group: 'Window Controls',
    valueType: 'text',
    defaultValue: '−',
  },
  {
    path: 'menuBar.centerText',
    profileKey: null,
    label: 'Menu Bar Banner',
    hint: 'Centered title/banner in the top menu bar (e.g. ✦ my digital room ✦)',
    tab: 'controls',
    group: 'Menu Bar',
    valueType: 'text',
    defaultValue: '',
  },
  {
    path: 'menuBar.brandIcon',
    profileKey: null,
    label: 'Menu Bar Brand Icon',
    hint: 'Custom symbol or uploaded PNG for the top-left menu bar icon',
    tab: 'controls',
    group: 'Menu Bar',
    valueType: 'cssText',
    defaultValue: '',
  },
  {
    path: 'menuBar.rightIcon',
    profileKey: null,
    label: 'Menu Bar Right Charm',
    hint: 'Optional symbol or uploaded PNG shown on the far right of the menu bar',
    tab: 'controls',
    group: 'Menu Bar',
    valueType: 'cssText',
    defaultValue: '',
  },
  {
    path: 'icon.trashEmpty',
    profileKey: null,
    label: 'Custom Trash Icon (Empty)',
    hint: 'Built-in style or uploaded PNG for empty Trash',
    tab: 'icons',
    group: 'Icons',
    valueType: 'cssText',
    defaultValue: '',
  },
  {
    path: 'icon.trashFull',
    profileKey: null,
    label: 'Custom Trash Icon (Full)',
    hint: 'Optional uploaded PNG when Trash has items',
    tab: 'icons',
    group: 'Icons',
    valueType: 'cssText',
    defaultValue: '',
  },
  {
    path: 'desktop.wallpaper.tileSize',
    profileKey: null,
    label: 'Wallpaper Tile Scale',
    hint: 'Tile size in pixels when custom wallpaper is set to Tile mode (0 = original size)',
    tab: 'palette',
    group: 'Wallpaper',
    valueType: 'number',
    defaultValue: 0,
    numberConstraints: { min: 0, max: 600, unit: 'px', step: 16 },
  },
  {
    path: 'desktop.backgroundSize',
    profileKey: null,
    label: 'Background Pattern Size',
    hint: 'CSS background-size for multi-layer gradient wallpapers',
    tab: 'palette',
    group: 'Wallpaper',
    valueType: 'text',
    defaultValue: '',
    cssVars: ['--custom-desktop-size'],
  },
  {
    path: 'cursor.image.wait',
    profileKey: null,
    label: 'Wait Cursor',
    hint: 'Custom cursor for loading states',
    tab: 'controls',
    group: 'Custom Cursors',
    valueType: 'cssText',
    defaultValue: '',
  },
  {
    path: 'cursor.image.move',
    profileKey: null,
    label: 'Move Cursor',
    hint: 'Custom cursor for moving items',
    tab: 'controls',
    group: 'Custom Cursors',
    valueType: 'cssText',
    defaultValue: '',
  },
  {
    path: 'cursor.image.nwse-resize',
    profileKey: null,
    label: 'Resize Cursor',
    hint: 'Custom cursor for resize handles',
    tab: 'controls',
    group: 'Custom Cursors',
    valueType: 'cssText',
    defaultValue: '',
  },

  // =========================================================================
  // DESKTOP EFFECTS (Skin system — visual overlays)
  // Simple ON/OFF toggles. Effect color is the only parameter.
  // =========================================================================
  { path: 'effects.scanlines.enabled', profileKey: null, label: 'Scanlines', hint: 'Horizontal lines (retro CRT look)', tab: 'controls', group: 'Desktop Effects', valueType: 'boolean', defaultValue: false },
  { path: 'effects.crt.enabled', profileKey: null, label: 'CRT Curvature', hint: 'Darkened edges like a curved monitor', tab: 'controls', group: 'Desktop Effects', valueType: 'boolean', defaultValue: false },
  { path: 'effects.rain.enabled', profileKey: null, label: 'Rain', hint: 'Falling raindrops', tab: 'controls', group: 'Desktop Effects', valueType: 'boolean', defaultValue: false },
  { path: 'effects.snow.enabled', profileKey: null, label: 'Snow', hint: 'Drifting snowflakes', tab: 'controls', group: 'Desktop Effects', valueType: 'boolean', defaultValue: false },
  { path: 'effects.matrix.enabled', profileKey: null, label: 'Matrix Rain', hint: 'Falling green characters', tab: 'controls', group: 'Desktop Effects', valueType: 'boolean', defaultValue: false },
  { path: 'effects.stars.enabled', profileKey: null, label: 'Stars', hint: 'Twinkling stars', tab: 'controls', group: 'Desktop Effects', valueType: 'boolean', defaultValue: false },
  { path: 'effects.fireflies.enabled', profileKey: null, label: 'Fireflies', hint: 'Slow-moving glowing dots', tab: 'controls', group: 'Desktop Effects', valueType: 'boolean', defaultValue: false },
  { path: 'effects.dust.enabled', profileKey: null, label: 'Dust Motes', hint: 'Tiny floating particles', tab: 'controls', group: 'Desktop Effects', valueType: 'boolean', defaultValue: false },
  { path: 'effects.sparkleTrail.enabled', profileKey: null, label: 'Sparkle Trail', hint: 'Golden sparkles following cursor', tab: 'controls', group: 'Cursor Trails', valueType: 'boolean', defaultValue: false },
  { path: 'effects.rainbowTrail.enabled', profileKey: null, label: 'Rainbow Trail', hint: 'Color-cycling cursor trail', tab: 'controls', group: 'Cursor Trails', valueType: 'boolean', defaultValue: false },
  { path: 'effects.ghostTrail.enabled', profileKey: null, label: 'Ghost Trail', hint: 'Fading cursor echoes', tab: 'controls', group: 'Cursor Trails', valueType: 'boolean', defaultValue: false },
  { path: 'effects.color', profileKey: null, label: 'Effect Color', hint: 'Tint color for effects', tab: 'controls', group: 'Desktop Effects', valueType: 'color', defaultValue: '#FFFFFF' },

  // =========================================================================
  // Custom CSS (not rendered in panel, handled by CSSEditor)
  // =========================================================================
  {
    path: 'customCSS',
    profileKey: 'customCSS',
    label: 'Custom CSS',
    hint: 'User-defined CSS, max 50KB',
    tab: 'preview', // not rendered
    valueType: 'cssText',
    defaultValue: '',
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Conditional tokens registered by variants (the sprite/skin system).
 * They are NOT in TOKEN_REGISTRY — the panel renders them through the
 * variant registry — but every pipeline consumer (token routing in the
 * appearance store, the compiler, var clearance) must see them, or writes
 * from the SpriteEditor silently no-op.
 */
export function getConditionalTokens(): TokenDefinition[] {
  return variantRegistry.getConditionalTokens() as TokenDefinition[];
}

/**
 * Look up a token by dot-path across the static registry AND the
 * variant-registered conditional tokens. Unknown paths return undefined —
 * callers (buildTokenUpdate) rely on that to no-op safely.
 */
export function findTokenDefinition(path: string): TokenDefinition | undefined {
  const direct = TOKEN_REGISTRY.find((t) => t.path === path);
  if (direct) return direct;
  return getConditionalTokens().find((t) => t.path === path);
}

/** Look up a token by its dot-path */
export function getTokenByPath(path: string): TokenDefinition | undefined {
  return findTokenDefinition(path);
}

/** All tokens for a given Appearance Panel tab, filtered by active variants */
export function getTokensByTab(
  tab: TokenDefinition['tab'],
  activeVariants?: Record<string, string>
): TokenDefinition[] {
  return TOKEN_REGISTRY.filter((t) => {
    if (t.valueType === 'cssText') return false;
    if (t.tab !== tab) return false;
    // If token has a condition, check if the variant is active
    if (t.condition && activeVariants) {
      const active = activeVariants[t.condition.slotId];
      if (active !== t.condition.variantId) return false;
    }
    return true;
  });
}

/** Group an array of tokens by their `group` field */
export function groupTokensByGroup(tokens: TokenDefinition[]): Map<string, TokenDefinition[]> {
  const map = new Map<string, TokenDefinition[]>();
  for (const token of tokens) {
    const key = token.group ?? '_default';
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(token);
  }
  return map;
}

/** All profile keys for tokens that have a legacy flat field */
export function getLegacyProfileKeys(): string[] {
  return TOKEN_REGISTRY
    .filter((t) => t.profileKey !== null)
    .map((t) => t.profileKey!);
}

/** All CSS variables that the token system may set (for clearance) */
export function getAllCSSVars(): string[] {
  const vars = new Set<string>();
  // Conditional tokens define vars too (--eos-chrome-sprite-url, gradient
  // stops, sprite button images). They must be tracked so switching a variant
  // off — or resetting the appearance — actually clears them from the DOM.
  for (const token of [...TOKEN_REGISTRY, ...getConditionalTokens()]) {
    if (token.cssVars) {
      for (const v of token.cssVars) vars.add(v);
    }
    if (token.derivedVars) {
      for (const dv of token.derivedVars) vars.add(dv.cssVar);
    }
  }
  return [...vars];
}

/** Set of all valid token paths (for worker validation) */
export const ALL_TOKEN_PATHS = new Set(TOKEN_REGISTRY.map((t) => t.path));
