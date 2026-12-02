import { useCallback, useEffect, useRef, useState } from 'react';
import { useAlertStore } from '../../stores/alertStore';
import { addUnloadGuard, setContentTypeCloseGuard } from '../../hooks/useUnsavedGuard';
import {
  useAppearanceStore,
  type CustomAppearance,
  APPEARANCE_PROFILE_KEYS,
  buildTokenUpdate,
} from '../../stores/appearanceStore';
import { useAuthStore } from '../../stores/authStore';
import { useWindowStore } from '../../stores/windowStore';
import { APPEARANCE_SECTION_EVENT, APPEARANCE_SECTION_KEY } from '../../utils/openAppearance';
import { FONT_CATALOG, resolveFontFamily, type FontEntry } from '../../utils/fontCatalog';
import { THEME_PRESETS } from '../../utils/onboardingPresets';
import { WALLPAPER_OPTIONS, type WallpaperId } from '../desktop/Desktop';
import {
  uploadWallpaper,
  isApiConfigured,
  getWallpaperUrl,
  listCursors,
  type CursorAsset,
} from '../../services/api';
import CursorEditor from '../appearance/CursorEditor';
import { WallpaperRice } from '../appearance/WallpaperRice';
import { TilingSettings } from '../appearance/TilingSettings';
import { BarWidgetsSettings } from '../appearance/BarWidgetsSettings';
import { IconsSettings } from '../appearance/IconsSettings';
import { WindowDecorSettings } from '../appearance/WindowDecorSettings';
import { EffectsSettings } from '../appearance/EffectsSettings';
import { SavedLooksSection } from '../appearance/SavedLooksSection';
import { BUILTIN_STICKERS, getBuiltinStickerDataUrl } from '../../utils/decorativeFrames';
import { useDesktopStore } from '../../stores/desktopStore';
import { getMenuBarHeight } from '../../utils/layout';
import { DEFAULT_CONKY_TEXT, RICE_PLACEHOLDERS, conkyFromTokens } from '../../utils/riceInfo';
import { exportCurrentTheme } from '../../utils/exportTheme';
import { useEsthemePreviewStore } from '../../estheme/themePreviewStore';
import {
  generateHarmonizedAppearance,
  generateSurpriseAppearance,
  type HarmonyMood,
} from '../../utils/colorHarmony';
import type { UserProfile } from '../../types';
import styles from './AppearancePanel.module.css';

type TabId = 'themes' | 'wallpaper' | 'windows' | 'iconsBar' | 'effects' | 'more';
type IconsBarSub = 'icons' | 'bar';
type MoreSub = 'colors' | 'layout' | 'export';

const NAV_TABS: Array<{ id: TabId; label: string; icon: string; hint: string }> = [
  { id: 'themes', label: 'Themes', icon: '◐', hint: 'One-click presets, randomizer & wallpaper matching.' },
  { id: 'wallpaper', label: 'Wallpaper', icon: '▦', hint: 'Upload images, tile scale, patterns & desktop text.' },
  { id: 'windows', label: 'Windows', icon: '▢', hint: 'Frames, title bars, stripes, stickers, buttons & glass.' },
  { id: 'iconsBar', label: 'Icons & Bar', icon: '◈', hint: 'Icon packs, custom Trash & top menu bar branding.' },
  { id: 'effects', label: 'Effects', icon: '✦', hint: 'Scanlines, snow, stars, cursor trails & animation feel.' },
  { id: 'more', label: 'Fine-Tune', icon: '⚙', hint: 'Colors, surfaces, scrollbars, fonts, tiling, cursors & CSS.' },
];

const BUILTIN_CURSOR_STYLES = [
  { value: '', label: 'Default' },
  { value: 'pointer', label: 'Pointer' },
  { value: 'crosshair', label: 'Crosshair' },
  { value: 'cell', label: 'Cell' },
  { value: 'grab', label: 'Grab' },
  { value: 'text', label: 'Text' },
] as const;

/** Map legacy or deep-linked section IDs to our 6 clean studio tabs */
function resolveSectionTarget(raw: string): { tab: TabId; iconsBarSub?: IconsBarSub; moreSub?: MoreSub; openPywal?: boolean } {
  switch (raw) {
    case 'themes':
      return { tab: 'themes' };
    case 'wallpaper':
    case 'desktop':
      return { tab: 'wallpaper' };
    case 'from-wallpaper':
      return { tab: 'themes', openPywal: true };
    case 'windows':
      return { tab: 'windows' };
    case 'icons':
    case 'iconsBar':
      return { tab: 'iconsBar', iconsBarSub: 'icons' };
    case 'bar':
      return { tab: 'iconsBar', iconsBarSub: 'bar' };
    case 'effects':
      return { tab: 'effects' };
    case 'palette':
    case 'typography':
      return { tab: 'more', moreSub: 'colors' };
    case 'layout':
    case 'controls':
      return { tab: 'more', moreSub: 'layout' };
    case 'advanced':
    case 'more':
      return { tab: 'more', moreSub: 'export' };
    default:
      return { tab: 'themes' };
  }
}

const TAB_STORAGE_KEY = APPEARANCE_SECTION_KEY;

function initialTab(): TabId {
  try {
    const saved = localStorage.getItem(TAB_STORAGE_KEY);
    if (saved) return resolveSectionTarget(saved).tab;
  } catch {
    // Ignore storage errors
  }
  return 'themes';
}

interface ColorControlConfig {
  key: keyof Pick<
    CustomAppearance,
    | 'accentColor'
    | 'desktopColor'
    | 'windowBgColor'
    | 'titleBarBgColor'
    | 'titleBarTextColor'
    | 'windowBorderColor'
    | 'buttonBgColor'
    | 'buttonTextColor'
    | 'buttonBorderColor'
    | 'labelColor'
  >;
  label: string;
  fallback: string;
}

interface ColorPalettePreset {
  name: string;
  colors: Partial<
    Pick<
      CustomAppearance,
      | 'accentColor'
      | 'desktopColor'
      | 'windowBgColor'
      | 'titleBarBgColor'
      | 'titleBarTextColor'
      | 'windowBorderColor'
      | 'buttonBgColor'
      | 'buttonTextColor'
      | 'buttonBorderColor'
      | 'labelColor'
    >
  >;
}

const COLOR_PALETTES: ColorPalettePreset[] = [
  { name: 'Platinum', colors: { accentColor: '#000080', desktopColor: '#C0C0C0', windowBgColor: '#FFFFFF', titleBarBgColor: '#D9D9D9', titleBarTextColor: '#000000', windowBorderColor: '#000000', buttonBgColor: '#C0C0C0', buttonTextColor: '#000000', buttonBorderColor: '#000000', labelColor: '#000000' } },
  { name: 'Tokyo Night', colors: { accentColor: '#7AA2F7', desktopColor: '#1A1B26', windowBgColor: '#1F2335', titleBarBgColor: '#24283B', titleBarTextColor: '#C0CAF5', windowBorderColor: '#414868', buttonBgColor: '#292E42', buttonTextColor: '#C0CAF5', buttonBorderColor: '#414868', labelColor: '#C0CAF5' } },
  { name: 'Catppuccin', colors: { accentColor: '#CBA6F7', desktopColor: '#1E1E2E', windowBgColor: '#181825', titleBarBgColor: '#313244', titleBarTextColor: '#CDD6F4', windowBorderColor: '#45475A', buttonBgColor: '#313244', buttonTextColor: '#CDD6F4', buttonBorderColor: '#45475A', labelColor: '#CDD6F4' } },
  { name: 'Rose Pine', colors: { accentColor: '#C4A7E7', desktopColor: '#191724', windowBgColor: '#1F1D2E', titleBarBgColor: '#26233A', titleBarTextColor: '#E0DEF4', windowBorderColor: '#403D52', buttonBgColor: '#26233A', buttonTextColor: '#E0DEF4', buttonBorderColor: '#403D52', labelColor: '#E0DEF4' } },
  { name: 'Gruvbox', colors: { accentColor: '#FE8019', desktopColor: '#1D2021', windowBgColor: '#282828', titleBarBgColor: '#3C3836', titleBarTextColor: '#EBDBB2', windowBorderColor: '#665C54', buttonBgColor: '#3C3836', buttonTextColor: '#EBDBB2', buttonBorderColor: '#665C54', labelColor: '#EBDBB2' } },
  { name: 'Kanagawa', colors: { accentColor: '#7E9CD8', desktopColor: '#16161D', windowBgColor: '#1F1F28', titleBarBgColor: '#2A2A37', titleBarTextColor: '#DCD7BA', windowBorderColor: '#54546D', buttonBgColor: '#2A2A37', buttonTextColor: '#DCD7BA', buttonBorderColor: '#54546D', labelColor: '#DCD7BA' } },
  { name: 'Everforest', colors: { accentColor: '#A7C080', desktopColor: '#272E33', windowBgColor: '#2E383C', titleBarBgColor: '#374145', titleBarTextColor: '#D3C6AA', windowBorderColor: '#4F5B58', buttonBgColor: '#374145', buttonTextColor: '#D3C6AA', buttonBorderColor: '#4F5B58', labelColor: '#D3C6AA' } },
  { name: 'Candy', colors: { accentColor: '#FF6B9D', desktopColor: '#FFF0F5', windowBgColor: '#FFFFFF', titleBarBgColor: '#FFD6E8', titleBarTextColor: '#C74B7A', windowBorderColor: '#FF9CC2', buttonBgColor: '#FFE4EE', buttonTextColor: '#C74B7A', buttonBorderColor: '#FF9CC2', labelColor: '#8B3A62' } },
  { name: 'Cream', colors: { accentColor: '#8B7355', desktopColor: '#F5F0E8', windowBgColor: '#FFFDF8', titleBarBgColor: '#EDE6D8', titleBarTextColor: '#4A3F30', windowBorderColor: '#C4B59A', buttonBgColor: '#EDE6D8', buttonTextColor: '#4A3F30', buttonBorderColor: '#C4B59A', labelColor: '#4A3F30' } },
  { name: 'Synthwave', colors: { accentColor: '#FF7EDB', desktopColor: '#19132B', windowBgColor: '#241B3B', titleBarBgColor: '#34294F', titleBarTextColor: '#FDE8FF', windowBorderColor: '#72F1B8', buttonBgColor: '#34294F', buttonTextColor: '#72F1B8', buttonBorderColor: '#FF7EDB', labelColor: '#FDE8FF' } },
];

const WINDOW_COLOR_ROWS: ColorControlConfig[] = [
  { key: 'windowBgColor', label: 'Window Fill', fallback: '#FFFFFF' },
  { key: 'titleBarBgColor', label: 'Title Bar', fallback: '#D9D9D9' },
  { key: 'titleBarTextColor', label: 'Title Text', fallback: '#000000' },
  { key: 'windowBorderColor', label: 'Border', fallback: '#000000' },
];

const ALL_FINE_COLOR_ROWS: ColorControlConfig[] = [
  { key: 'accentColor', label: 'Accent', fallback: '#3B82F6' },
  { key: 'desktopColor', label: 'Desktop', fallback: '#C0C0C0' },
  { key: 'labelColor', label: 'Icon Labels', fallback: '#000000' },
  { key: 'buttonBgColor', label: 'Button Fill', fallback: '#E5E7EB' },
  { key: 'buttonTextColor', label: 'Button Text', fallback: '#111827' },
  { key: 'buttonBorderColor', label: 'Button Border', fallback: '#9CA3AF' },
];

interface FontSlotConfig {
  key: keyof Pick<CustomAppearance, 'systemFont' | 'bodyFont' | 'monoFont'>;
  label: string;
  defaultId: string;
  categories: string[];
}

const FONT_SLOTS: FontSlotConfig[] = [
  { key: 'systemFont', label: 'UI & Titles', defaultId: 'chicago', categories: ['system', 'pixel', 'modern'] },
  { key: 'bodyFont', label: 'Body & Labels', defaultId: 'geneva', categories: ['system', 'pixel', 'modern'] },
  { key: 'monoFont', label: 'Code & Mono', defaultId: 'monaco', categories: ['system', 'pixel', 'mono'] },
];

function isHexColor(value: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(value);
}

/**
 * Compact, single-row studio color control — replaces bulky 95px tall boxes.
 */
function CompactColorRow({
  control,
  appearance,
  updateAppearance,
}: {
  control: ColorControlConfig;
  appearance: CustomAppearance;
  updateAppearance: (updates: Partial<CustomAppearance>) => void;
}) {
  const value = (appearance[control.key] as string | undefined) ?? control.fallback;
  const [draft, setDraft] = useState(value);
  const isHex = isHexColor(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <div className={styles.compactColorRow}>
      {isHex ? (
        <label className={styles.colorDotWrap} title={`Pick ${control.label} color`}>
          <input
            type="color"
            className={styles.nativeColorInput}
            value={value}
            onChange={(e) => updateAppearance({ [control.key]: e.target.value })}
          />
          <span className={styles.colorDot} style={{ backgroundColor: value }} />
        </label>
      ) : (
        <span className={styles.colorDot} style={{ background: value }} title={value} />
      )}
      <span className={styles.colorRowLabel}>{control.label}</span>
      <input
        type="text"
        className={styles.colorRowInput}
        value={isHex ? draft : 'Gradient / CSS'}
        spellCheck={false}
        aria-label={`${control.label} color value`}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={() => {
          if (!isHex) setDraft(value);
        }}
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (!v) {
            updateAppearance({ [control.key]: undefined });
            setDraft(control.fallback);
          } else if (v !== 'Gradient / CSS' && (isHexColor(v) || v.length > 3)) {
            updateAppearance({ [control.key]: v });
            setDraft(v);
          } else {
            setDraft(value);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
      />
      {appearance[control.key] !== undefined && (
        <button
          type="button"
          className={styles.iconResetBtn}
          title={`Reset ${control.label}`}
          onClick={() => updateAppearance({ [control.key]: undefined })}
        >
          ↺
        </button>
      )}
    </div>
  );
}

function TokenColorRow({
  label,
  value,
  fallback,
  onChange,
  onReset,
}: {
  label: string;
  value: string | undefined;
  fallback: string;
  onChange: (next: string) => void;
  onReset: () => void;
}) {
  const effective = value && value.trim() ? value : fallback;
  const [draft, setDraft] = useState(effective);
  const isHex = isHexColor(effective);

  useEffect(() => {
    setDraft(effective);
  }, [effective]);

  return (
    <div className={styles.compactColorRow}>
      {isHex ? (
        <label className={styles.colorDotWrap} title={`Pick ${label} color`}>
          <input
            type="color"
            className={styles.nativeColorInput}
            value={effective}
            onChange={(e) => onChange(e.target.value)}
          />
          <span className={styles.colorDot} style={{ backgroundColor: effective }} />
        </label>
      ) : (
        <span className={styles.colorDot} style={{ background: effective }} title={effective} />
      )}
      <span className={styles.colorRowLabel}>{label}</span>
      <input
        type="text"
        className={styles.colorRowInput}
        value={value ? (isHex ? draft : 'CSS') : 'Auto'}
        spellCheck={false}
        aria-label={`${label} color value`}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={() => setDraft(value ?? '')}
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (!v || v === 'Auto') {
            onReset();
          } else if (v !== 'CSS') {
            onChange(v);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
      />
      {Boolean(value && value.trim()) && (
        <button
          type="button"
          className={styles.iconResetBtn}
          title={`Reset ${label}`}
          onClick={onReset}
        >
          ↺
        </button>
      )}
    </div>
  );
}

function CompactSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = 'px',
  displayValue,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  displayValue?: string;
  onChange: (next: number) => void;
}) {
  return (
    <div className={styles.sliderRow}>
      <div className={styles.sliderTop}>
        <span className={styles.sliderLabel}>{label}</span>
        <span className={styles.sliderVal}>
          {displayValue ?? `${value}${unit}`}
        </span>
      </div>
      <input
        type="range"
        className={styles.slider}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function CompactFontPicker({
  slot,
  appearance,
  updateAppearance,
}: {
  slot: FontSlotConfig;
  appearance: CustomAppearance;
  updateAppearance: (updates: Partial<CustomAppearance>) => void;
}) {
  const currentId = (appearance[slot.key] as string | undefined) ?? slot.defaultId;
  const options: Array<{ id: string; entry: FontEntry }> = [];
  for (const [id, entry] of Object.entries(FONT_CATALOG)) {
    if (slot.categories.includes(entry.category)) {
      options.push({ id, entry });
    }
  }

  return (
    <div className={styles.fontRow}>
      <span className={styles.fontRowLabel}>{slot.label}</span>
      <select
        className={styles.fontSelect}
        value={currentId}
        style={{ fontFamily: resolveFontFamily(currentId, slot.defaultId) }}
        onChange={(e) => updateAppearance({ [slot.key]: e.target.value })}
      >
        {options.map(({ id, entry }) => (
          <option key={id} value={id}>
            {entry.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function parseThemeFile(text: string): CustomAppearance | null {
  try {
    const obj = JSON.parse(text);
    if (typeof obj !== 'object' || obj === null) return null;
    const result: Record<string, unknown> = {};
    for (const key of APPEARANCE_PROFILE_KEYS) {
      if (key === 'customCSS') continue;
      if (obj[key] !== undefined) result[key] = obj[key];
    }
    if (obj.designTokens && typeof obj.designTokens === 'object') {
      result.designTokens = obj.designTokens;
    }
    if (obj.variants && typeof obj.variants === 'object') {
      result.variants = obj.variants;
    }
    return Object.keys(result).length > 0 ? (result as CustomAppearance) : null;
  } catch {
    return null;
  }
}

function appearanceMatchesPreset(appearance: CustomAppearance, preset: CustomAppearance): boolean {
  return Object.entries(preset).every(([key, value]) => {
    const currentValue = appearance[key as keyof CustomAppearance];
    return JSON.stringify(currentValue) === JSON.stringify(value);
  });
}

let appearanceGuardsInstalled = false;
/**
 * Installed once, on first open, and never removed: a collapsed window
 * unmounts this panel, but closing it or reloading must still ask.
 */
function installAppearanceGuards() {
  if (appearanceGuardsInstalled || typeof window === 'undefined') return;
  appearanceGuardsInstalled = true;
  // An .estheme preview has its own Keep/Revert banner; don't second-guess it.
  const hasUnsavedLook = () =>
    useAppearanceStore.getState().hasUnsavedChanges && useEsthemePreviewStore.getState().status !== 'active';
  addUnloadGuard(window, hasUnsavedLook);
  setContentTypeCloseGuard('appearance', (proceed) => {
    if (!hasUnsavedLook()) return false;
    useAlertStore.getState().showConfirm(
      'Your desktop is previewing changes you have not saved. Close Appearance and go back to your last saved look?',
      () => {
        useAppearanceStore.getState().discardChanges();
        proceed();
      },
      undefined,
      'Discard unsaved appearance?',
    );
    return true;
  });
}

export function AppearancePanel() {
  const {
    appearance,
    updateAppearance,
    setFontSmoothing,
    resetAppearance,
    undoAppearance,
    redoAppearance,
    canUndo,
    canRedo,
    discardChanges,
    saveAppearance,
    isLoading,
    hasUnsavedChanges,
  } = useAppearanceStore();

  // Unsaved preview: leaving the page or closing this window asks first.
  useEffect(installAppearanceGuards, []);

  const [harmonySeed, setHarmonySeed] = useState<string>(
    isHexColor(appearance.accentColor ?? '') ? (appearance.accentColor as string) : '#7AA2F7'
  );
  const [activeTab, setActiveTabState] = useState<TabId>(initialTab);
  const [iconsBarSub, setIconsBarSub] = useState<IconsBarSub>('icons');
  const [moreSub, setMoreSub] = useState<MoreSub>('colors');
  const [showWallpaperMatch, setShowWallpaperMatch] = useState(false);
  const [showDesktopText, setShowDesktopText] = useState(false);
  const [preserveFlair, setPreserveFlair] = useState(false);
  const [isDocked, setIsDocked] = useState(false);
  const preDockRectRef = useRef<{ position: { x: number; y: number }; size: { width: number; height: number } } | null>(null);

  const toggleDockedDrawer = useCallback(() => {
    const store = useWindowStore.getState();
    const win = store.windows.find((w) => w.contentType === 'appearance');
    if (!win) return;
    if (!isDocked) {
      preDockRectRef.current = { position: { ...win.position }, size: { ...win.size } };
      const drawerWidth = Math.min(372, Math.max(310, Math.round(window.innerWidth * 0.3)));
      const menuH = getMenuBarHeight();
      const drawerHeight = Math.max(420, window.innerHeight - menuH - 68);
      store.setWindowGeometries({
        [win.id]: {
          position: { x: Math.max(8, window.innerWidth - drawerWidth - 10), y: 8 },
          size: { width: drawerWidth, height: drawerHeight },
        },
      });
      setIsDocked(true);
    } else {
      const prev = preDockRectRef.current ?? {
        position: { x: 100, y: 40 },
        size: { width: 780, height: 640 },
      };
      store.setWindowGeometries({ [win.id]: prev });
      setIsDocked(false);
    }
  }, [isDocked]);

  const setActiveTab = useCallback((tab: TabId) => {
    setActiveTabState(tab);
    try {
      localStorage.setItem(TAB_STORAGE_KEY, tab);
    } catch {
      // ignore
    }
  }, []);

  const activeNav = NAV_TABS.find((t) => t.id === activeTab) ?? NAV_TABS[0];
  const openWindow = useWindowStore((state) => state.openWindow);

  // Handle deep-links (Special -> Wallpaper..., MenuBar shortcuts, etc.)
  useEffect(() => {
    const onSection = (event: Event) => {
      const raw = (event as CustomEvent<string>).detail;
      const target = resolveSectionTarget(raw);
      setActiveTabState(target.tab);
      if (target.iconsBarSub) setIconsBarSub(target.iconsBarSub);
      if (target.moreSub) setMoreSub(target.moreSub);
      if (target.openPywal) setShowWallpaperMatch(true);
    };
    window.addEventListener(APPEARANCE_SECTION_EVENT, onSection);
    return () => window.removeEventListener(APPEARANCE_SECTION_EVENT, onSection);
  }, []);

  const openCSSEditor = useCallback(() => {
    openWindow({
      id: 'css-editor',
      title: 'Custom CSS',
      position: { x: 80, y: 50 },
      size: { width: 520, height: 500 },
      minimized: false,
      maximized: false,
      contentType: 'css-editor',
    });
  }, [openWindow]);

  const openFetchCard = useCallback(() => {
    openWindow({
      id: 'about-desktop-fetch',
      title: 'About This Desktop',
      position: { x: 140, y: 90 },
      size: { width: 420, height: 290 },
      minimized: false,
      maximized: false,
      contentType: 'fetch',
    });
  }, [openWindow]);

  const selectedThemeId =
    THEME_PRESETS.find((preset) => appearanceMatchesPreset(appearance, preset.appearance))?.id ?? null;

  const importInputRef = useRef<HTMLInputElement>(null);
  const wallpaperInputRef = useRef<HTMLInputElement>(null);
  const { profile, setWallpaper, setWallpaperMode } = useAuthStore();
  const currentWallpaper = profile?.wallpaper || 'default';
  const currentWallpaperMode = profile?.wallpaperMode || 'cover';
  const isCustomWallpaper = currentWallpaper.startsWith('custom:');

  const tokens = appearance.designTokens ?? {};
  const currentTileSize = Number(tokens['desktop.wallpaper.tileSize']) || 0;
  const wallpaperBlur = Number(tokens['desktop.wallpaper.blur']) || 0;
  const wallpaperDim = Number(tokens['desktop.wallpaper.dim']) || 0;
  const backdropBlur = Number(tokens['window.backdropBlur']) || 0;
  const topRadius = typeof tokens['window.border.topRadius'] === 'number' ? tokens['window.border.topRadius'] : -1;
  const bottomRadius = typeof tokens['window.border.bottomRadius'] === 'number' ? tokens['window.border.bottomRadius'] : -1;
  const scrollbarWidth = typeof tokens['scrollbar.width'] === 'number' ? tokens['scrollbar.width'] : 16;
  const cursorStyle = typeof tokens['cursor.style'] === 'string' ? tokens['cursor.style'] : '';
  const hasBottomRightSticker =
    typeof tokens['window.sticker'] === 'string' &&
    tokens['window.sticker'].trim().length > 0 &&
    (tokens['window.sticker.position'] === undefined || tokens['window.sticker.position'] === 'bottom-right');
  const conky = conkyFromTokens(tokens);

  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const setTokenValue = useCallback(
    (path: string, value: string | number | boolean) => {
      updateAppearance(buildTokenUpdate(path, value, appearance));
    },
    [appearance, updateAppearance]
  );

  const setRawTokens = useCallback(
    (values: Record<string, string | number | boolean>) => {
      const current = useAppearanceStore.getState().appearance.designTokens ?? {};
      updateAppearance({ designTokens: { ...current, ...values } });
    },
    [updateAppearance]
  );

  const applyThemePreset = useCallback(
    (presetAppearance: CustomAppearance, presetWallpaper?: string) => {
      const clearedAppearance: Partial<CustomAppearance> = {
        designTokens: undefined,
        variants: undefined,
      };
      for (const key of APPEARANCE_PROFILE_KEYS) {
        clearedAppearance[key] = undefined;
      }
      const preservedPrefixes = [
        'layout.',
        'conky.',
        'rice.',
        'cursor.',
        ...(preserveFlair ? ['effects.', 'window.sticker', 'window.frame.', 'bar.'] : []),
      ];
      const preservedExactKeys = new Set([
        'bar.modules',
        'bar.clockFormat',
        'bar.text',
        'dock.style',
        'room.soundtrackItemId',
        'icon.size',
        'icon.labelSize',
        'icon.selectedStyle',
        ...(preserveFlair
          ? [
              'window.titleBar.motif',
              'icon.pack',
              'icon.tint',
              'icon.trashEmpty',
              'icon.trashFull',
              'menuBar.centerText',
              'menuBar.brandIcon',
              'menuBar.rightIcon',
            ]
          : []),
      ]);
      const currentTokens = useAppearanceStore.getState().appearance.designTokens || {};
      const preservedTokens: Record<string, string | number | boolean> = {};
      for (const [k, v] of Object.entries(currentTokens)) {
        if (preservedPrefixes.some((p) => k.startsWith(p)) || preservedExactKeys.has(k)) {
          preservedTokens[k] = v;
        }
      }
      const mergedTokens = {
        ...preservedTokens,
        ...(presetAppearance.designTokens || {}),
      };
      updateAppearance({
        ...clearedAppearance,
        ...presetAppearance,
        designTokens: Object.keys(mergedTokens).length > 0 ? mergedTokens : undefined,
      });
      // Switch wallpaper to the preset's signature wallpaper so gradient skies,
      // hills, CRT scanlines, and patterns match the preview immediately.
      if (presetWallpaper) {
        void setWallpaper(presetWallpaper);
      }
      setFeedback(null);
    },
    [preserveFlair, setWallpaper, updateAppearance]
  );

  const handleApplyHarmony = useCallback(
    (seed: string, mood: HarmonyMood) => {
      const generated = generateHarmonizedAppearance(seed, mood);
      applyThemePreset(generated);
      setFeedback(`Generated ${mood} look from ${seed.toUpperCase()}.`);
    },
    [applyThemePreset]
  );

  const handleSurpriseMe = useCallback(() => {
    const { appearance: next, seedHex, mood } = generateSurpriseAppearance();
    setHarmonySeed(seedHex);
    applyThemePreset(next);
    setFeedback(`Rolled a fresh ${mood} theme. Press ↶ to undo.`);
  }, [applyThemePreset]);

  // Cursors loaded lazily when opening Layout & Cursors
  const [cursorAssets, setCursorAssets] = useState<CursorAsset[]>([]);
  const loadCursorAssets = useCallback(() => {
    if (isApiConfigured) {
      listCursors().then(setCursorAssets).catch(console.error);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'more' && moreSub === 'layout') {
      loadCursorAssets();
    }
  }, [activeTab, moreSub, loadCursorAssets]);

  const SOLID_WALLPAPER_COLORS: Partial<Record<WallpaperId, string>> = {
    navy: '#336699',
    teal: '#339999',
    purple: '#996699',
    forest: '#336633',
  };

  const handleSelectWallpaper = useCallback(
    async (wallpaperId: WallpaperId) => {
      setUploadError(null);
      const solidColor = SOLID_WALLPAPER_COLORS[wallpaperId];
      if (solidColor) {
        updateAppearance({ desktopColor: solidColor });
      }
      const ok = await setWallpaper(wallpaperId);
      if (!ok) setUploadError('Could not save wallpaper.');
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setWallpaper, updateAppearance]
  );

  const handleWallpaperUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
        setUploadError('Only JPG, PNG, GIF, and WebP files are allowed.');
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        setUploadError('File must be smaller than 2MB.');
        return;
      }
      setUploadError(null);
      setUploadProgress(0);
      try {
        const response = await uploadWallpaper(file, (progress) => setUploadProgress(progress));
        setUploadProgress(null);
        const applied = await setWallpaper(response.wallpaper);
        if (!applied) {
          setUploadError('Image uploaded, but could not be applied.');
        }
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Upload failed');
        setUploadProgress(null);
      }
      if (wallpaperInputRef.current) wallpaperInputRef.current.value = '';
    },
    [setWallpaper]
  );

  const handleImport = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.name.toLowerCase().endsWith('.estheme')) {
        void useEsthemePreviewStore.getState().beginImport(file);
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const parsed = parseThemeFile(reader.result as string);
        if (parsed) {
          updateAppearance(parsed);
          setFeedback('Theme imported into preview.');
        } else {
          setFeedback('Not a valid EternalOS theme file.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    },
    [updateAppearance]
  );

  const [exporting, setExporting] = useState(false);
  const handleExportEstheme = useCallback(async () => {
    if (!profile) {
      setFeedback('Sign in to export your theme.');
      return;
    }
    setFeedback(null);
    setExporting(true);
    try {
      const effectiveProfile = { ...profile, ...appearance } as UserProfile;
      const result = await exportCurrentTheme(effectiveProfile, { autoDownload: true });
      setFeedback(
        result.warnings.length > 0
          ? `Exported with notes: ${result.warnings[0]}`
          : `Exported ${result.filename}.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  }, [appearance, profile]);

  const handleSave = useCallback(async () => {
    setFeedback(null);
    try {
      await saveAppearance();
      setFeedback('Appearance saved.');
    } catch {
      setFeedback('Could not save. Your preview is still active.');
    }
  }, [saveAppearance]);

  return (
    <div
      className={styles.panel}
      data-theme-immune
      onKeyDown={(event) => {
        const meta = event.metaKey || event.ctrlKey;
        const key = event.key.toLowerCase();
        if (meta && key === 's') {
          event.preventDefault();
          if (hasUnsavedChanges && !isLoading) void handleSave();
          return;
        }
        const target = event.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
        if (meta && key === 'z' && !event.shiftKey) {
          event.preventDefault();
          undoAppearance();
        } else if (meta && ((key === 'z' && event.shiftKey) || key === 'y')) {
          event.preventDefault();
          redoAppearance();
        }
      }}
    >
      {/* Clean top bar */}
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>{activeNav.label}</h2>
          <p className={styles.subtitle}>{activeNav.hint}</p>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={`${styles.dockToggleBtn} ${isDocked ? styles.dockToggleBtnActive : ''}`}
            onClick={toggleDockedDrawer}
            title={isDocked ? 'Restore floating Appearance window' : 'Dock Appearance to the right edge so you can see your desktop live'}
          >
            {isDocked ? '❐ Float' : '◫ Dock Right'}
          </button>
          <span className={`${styles.statusPill} ${hasUnsavedChanges ? styles.statusPillDirty : ''}`} aria-live="polite">
            {hasUnsavedChanges ? '● Previewing' : '✓ Saved'}
          </span>
        </div>
      </div>

      <div className={styles.body}>
        {/* Simple 5-tab left rail — zero clutter, zero scrolling */}
        <nav className={styles.sideNav} aria-label="Appearance sections">
          {NAV_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${styles.navItem} ${activeTab === item.id ? styles.navItemActive : ''}`}
              aria-current={activeTab === item.id ? 'page' : undefined}
              onClick={() => setActiveTab(item.id)}
            >
              <span className={styles.navIcon} aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className={styles.content}>
          {/* ================= TAB 1: THEMES ================= */}
          {activeTab === 'themes' && (
            <div className={styles.stack}>
              {/* Personal Saved Looks Wardrobe + 1-Click Room Setups */}
              <SavedLooksSection
                appearance={appearance}
                wallpaper={currentWallpaper}
                wallpaperMode={currentWallpaperMode}
                onApplyLook={(nextAppearance, nextWp, nextMode) => {
                  const cleared: Partial<CustomAppearance> = { designTokens: undefined, variants: undefined };
                  for (const key of APPEARANCE_PROFILE_KEYS) cleared[key] = undefined;
                  updateAppearance({ ...cleared, ...nextAppearance });
                  if (nextWp) void setWallpaper(nextWp);
                  if (nextMode) void setWallpaperMode(nextMode);
                }}
                onFeedback={setFeedback}
              />

              {/* Compact 1-bar generator & Surprise Me */}
              <div className={styles.studioCard}>
                <div className={styles.quickGenRow}>
                  <label className={styles.seedPicker} title="Pick any seed color">
                    <input
                      type="color"
                      value={harmonySeed}
                      onChange={(e) => setHarmonySeed(e.target.value)}
                      className={styles.nativeColorInput}
                      aria-label="Seed color"
                    />
                    <span className={styles.colorDot} style={{ backgroundColor: harmonySeed }} />
                    <span className={styles.seedLabel}>From Color</span>
                  </label>
                  <div className={styles.pillRow}>
                    {(['dark', 'light', 'glass', 'vivid'] as HarmonyMood[]).map((mood) => (
                      <button
                        key={mood}
                        type="button"
                        className={styles.pillBtn}
                        onClick={() => handleApplyHarmony(harmonySeed, mood)}
                      >
                        {mood === 'glass' ? 'Glass' : mood[0].toUpperCase() + mood.slice(1)}
                      </button>
                    ))}
                  </div>
                  <button type="button" className={styles.surpriseBtn} onClick={handleSurpriseMe}>
                    ✦ Surprise Me
                  </button>
                </div>
                <label className={styles.checkRow}>
                  <input
                    type="checkbox"
                    checked={preserveFlair}
                    onChange={(e) => setPreserveFlair(e.target.checked)}
                  />
                  <span>Keep my stickers, decorative borders, icons &amp; effects when switching presets</span>
                </label>
              </div>

              {/* Theme Preset Grid */}
              <div className={styles.themeGrid}>
                {THEME_PRESETS.map((preset) => {
                  const isActive = selectedThemeId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`${styles.themeCard} ${isActive ? styles.themeCardActive : ''}`}
                      aria-pressed={isActive}
                      onClick={() => applyThemePreset(preset.appearance, preset.wallpaper)}
                    >
                      <div className={styles.themeThumb} style={{ background: preset.preview.desktop }}>
                        <div
                          className={styles.themeThumbWin}
                          style={{
                            background: preset.preview.window,
                            borderColor: preset.preview.accent,
                          }}
                        >
                          <div className={styles.themeThumbBar} style={{ background: preset.preview.titleBar }}>
                            <span style={{ backgroundColor: preset.preview.accent }} />
                            <span style={{ backgroundColor: preset.preview.accent }} />
                          </div>
                        </div>
                        <div className={styles.themeThumbAa} style={{ color: preset.preview.label }}>
                          Aa
                        </div>
                      </div>
                      <div className={styles.themeMeta}>
                        <span className={styles.themeName}>{preset.name}</span>
                        <span className={styles.themeDesc}>{preset.description}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Collapsible Auto-Match From Wallpaper */}
              <div className={styles.studioCard}>
                <button
                  type="button"
                  className={styles.disclosureBtn}
                  aria-expanded={showWallpaperMatch}
                  onClick={() => setShowWallpaperMatch((v) => !v)}
                >
                  <span>✦ Auto-Match Colors From Current Wallpaper</span>
                  <span>{showWallpaperMatch ? '▾' : '▸'}</span>
                </button>
                {showWallpaperMatch && (
                  <div style={{ marginTop: 10 }}>
                    <WallpaperRice />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= TAB 2: WALLPAPER ================= */}
          {activeTab === 'wallpaper' && (
            <div className={styles.stack}>
              {isApiConfigured && (
                <div className={styles.studioCard}>
                  <div className={styles.cardTop}>
                    <span className={styles.cardHeading}>Custom Wallpaper</span>
                    <span className={styles.cardHint}>JPG, PNG, GIF or WebP (max 2MB)</span>
                  </div>

                  {isCustomWallpaper && (
                    <div className={styles.wallpaperThumbRow}>
                      <img
                        src={getWallpaperUrl(currentWallpaper)}
                        alt="Current wallpaper"
                        className={styles.wallpaperThumb}
                      />
                      <div className={styles.wallpaperControls}>
                        <div className={styles.pillRow}>
                          {(
                            [
                              ['cover', 'Fill'],
                              ['tile', 'Tile (Repeat)'],
                              ['center', 'Center'],
                            ] as const
                          ).map(([mode, label]) => (
                            <button
                              key={mode}
                              type="button"
                              className={`${styles.pillBtn} ${currentWallpaperMode === mode ? styles.pillBtnActive : ''}`}
                              onClick={() => void setWallpaperMode(mode)}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        {currentWallpaperMode === 'tile' && (
                          <CompactSlider
                            label="Tile Scale"
                            value={currentTileSize}
                            min={0}
                            max={600}
                            step={16}
                            unit={currentTileSize > 0 ? 'px' : ' (auto)'}
                            onChange={(v) => setTokenValue('desktop.wallpaper.tileSize', v)}
                          />
                        )}
                      </div>
                    </div>
                  )}

                  <div className={styles.actionRow}>
                    <button
                      type="button"
                      className={styles.primarySoftBtn}
                      onClick={() => wallpaperInputRef.current?.click()}
                      disabled={uploadProgress !== null}
                    >
                      {uploadProgress !== null ? `Uploading ${uploadProgress}%` : 'Upload Wallpaper…'}
                    </button>
                    <button
                      type="button"
                      className={styles.pillBtn}
                      onClick={() => {
                        setActiveTab('themes');
                        setShowWallpaperMatch(true);
                      }}
                    >
                      ✦ Match Theme to Wallpaper
                    </button>
                    <input
                      ref={wallpaperInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/gif,image/webp"
                      style={{ display: 'none' }}
                      onChange={handleWallpaperUpload}
                    />
                  </div>
                  {uploadError && <div className={styles.errorText}>{uploadError}</div>}
                </div>
              )}

              {/* Built-in Patterns & Color */}
              <div className={styles.studioCard}>
                <div className={styles.cardTop}>
                  <span className={styles.cardHeading}>Patterns &amp; Background Color</span>
                </div>
                <div className={styles.patternGrid}>
                  {WALLPAPER_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className={`${styles.patternCard} ${currentWallpaper === option.id ? styles.patternCardActive : ''}`}
                      onClick={() => void handleSelectWallpaper(option.id)}
                    >
                      <div className={`${styles.patternSwatch} wallpaper-${option.id}`} />
                      <span>{option.name}</span>
                    </button>
                  ))}
                </div>
                <CompactColorRow
                  control={{ key: 'desktopColor', label: 'Desktop Color', fallback: '#C0C0C0' }}
                  appearance={appearance}
                  updateAppearance={updateAppearance}
                />
                <div className={styles.twoCol}>
                  <CompactSlider
                    label="Wallpaper Blur"
                    value={wallpaperBlur}
                    min={0}
                    max={24}
                    onChange={(v) => setTokenValue('desktop.wallpaper.blur', v)}
                  />
                  <CompactSlider
                    label="Wallpaper Dim"
                    value={wallpaperDim}
                    min={0}
                    max={75}
                    unit="%"
                    onChange={(v) => setTokenValue('desktop.wallpaper.dim', v)}
                  />
                </div>
              </div>

              {/* Desktop Collage Stamps (1-click built-in stickers on desktop canvas) */}
              <div className={styles.studioCard}>
                <div className={styles.cardTop}>
                  <span className={styles.cardHeading}>Desktop Sticker Stamps</span>
                  <span className={styles.cardHint}>Click any stamp to place it on your wallpaper</span>
                </div>
                <div className={styles.pillRow}>
                  {BUILTIN_STICKERS.map((s) => {
                    const src = getBuiltinStickerDataUrl(s.id, appearance.accentColor, appearance.windowBorderColor);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        className={styles.pillBtn}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '0 8px' }}
                        title={`Stamp ${s.label} on desktop`}
                        onClick={() => {
                          const { addItem, items: allItems } = useDesktopStore.getState();
                          const existingStickers = allItems.filter((i) => i.type === 'sticker' && !i.isTrashed);
                          if (existingStickers.length >= 20) {
                            setFeedback('Sticker limit reached (20 max).');
                            return;
                          }
                          const now = Date.now();
                          const offset = (existingStickers.length % 6) * 28;
                          addItem({
                            id: `sticker-${now}-${Math.random().toString(36).slice(2, 6)}`,
                            type: 'sticker',
                            name: s.label,
                            parentId: null,
                            position: { x: 180 + offset, y: 120 + offset },
                            isPublic: true,
                            customIcon: s.id,
                            stickerConfig: { width: 84, height: 84, rotation: 0, opacity: 1, zIndex: 10 },
                            createdAt: now,
                            updatedAt: now,
                          });
                          setFeedback(`Stamped "${s.label}" on your desktop! Click it to rotate, flip, or resize.`);
                        }}
                      >
                        {src && <img src={src} alt="" width={16} height={16} />}
                        <span>{s.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Collapsible Floating Desktop Text */}
              <div className={styles.studioCard}>
                <button
                  type="button"
                  className={styles.disclosureBtn}
                  aria-expanded={showDesktopText}
                  onClick={() => setShowDesktopText((v) => !v)}
                >
                  <span>Floating Desktop Text {conky.enabled ? '· On' : ''}</span>
                  <span>{showDesktopText ? '▾' : '▸'}</span>
                </button>
                {showDesktopText && (
                  <div className={styles.disclosureBody}>
                    <label className={styles.checkRow}>
                      <input
                        type="checkbox"
                        checked={conky.enabled}
                        onChange={(e) => setRawTokens({ 'conky.enabled': e.target.checked })}
                      />
                      <span>Show live text on desktop wallpaper</span>
                    </label>
                    {conky.enabled && (
                      <>
                        <div className={styles.cardHint}>
                          Placeholders: {RICE_PLACEHOLDERS.map((p) => `{${p}}`).join(' ')}
                        </div>
                        <textarea
                          rows={5}
                          className={styles.textArea}
                          value={conky.text}
                          maxLength={500}
                          spellCheck={false}
                          onChange={(e) => setRawTokens({ 'conky.text': e.target.value })}
                        />
                        <div className={styles.pillRow}>
                          {(['top-left', 'top-right', 'center', 'bottom-left', 'bottom-right'] as const).map((pos) => (
                            <button
                              key={pos}
                              type="button"
                              className={`${styles.pillBtn} ${conky.position === pos ? styles.pillBtnActive : ''}`}
                              onClick={() => setRawTokens({ 'conky.position': pos })}
                            >
                              {pos.replace('-', ' ')}
                            </button>
                          ))}
                        </div>
                        <div className={styles.actionRow}>
                          <div style={{ flex: 1 }}>
                            <CompactSlider
                              label="Text Size"
                              value={conky.size}
                              min={9}
                              max={64}
                              onChange={(v) => setRawTokens({ 'conky.size': v })}
                            />
                          </div>
                          <button
                            type="button"
                            className={styles.pillBtn}
                            onClick={() => setRawTokens({ 'conky.text': DEFAULT_CONKY_TEXT })}
                          >
                            Reset
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= TAB 3: WINDOWS ================= */}
          {activeTab === 'windows' && (
            <div className={styles.stack}>
              <WindowDecorSettings />

              {/* Compact Window Colors */}
              <div className={styles.studioCard}>
                <div className={styles.cardTop}>
                  <span className={styles.cardHeading}>Window Colors</span>
                </div>
                <div className={styles.twoCol}>
                  {WINDOW_COLOR_ROWS.filter(
                    (c) => !(c.key === 'titleBarBgColor' && appearance.variants?.['window.titleBar'] === 'gradient')
                  ).map((control) => (
                    <CompactColorRow
                      key={control.key}
                      control={control}
                      appearance={appearance}
                      updateAppearance={updateAppearance}
                    />
                  ))}
                  {appearance.variants?.['window.titleBar'] === 'gradient' && (
                    <>
                      <TokenColorRow
                        label="Title Top"
                        value={typeof tokens['window.titleBar.gradientStart'] === 'string' ? tokens['window.titleBar.gradientStart'] : undefined}
                        fallback="#4080C0"
                        onChange={(v) => setTokenValue('window.titleBar.gradientStart', v)}
                        onReset={() => setTokenValue('window.titleBar.gradientStart', '#4080C0')}
                      />
                      <TokenColorRow
                        label="Title Bottom"
                        value={typeof tokens['window.titleBar.gradientEnd'] === 'string' ? tokens['window.titleBar.gradientEnd'] : undefined}
                        fallback="#1A3050"
                        onChange={(v) => setTokenValue('window.titleBar.gradientEnd', v)}
                        onReset={() => setTokenValue('window.titleBar.gradientEnd', '#1A3050')}
                      />
                    </>
                  )}
                </div>
              </div>

              {/* Compact Window Shape & Glass */}
              <div className={styles.studioCard}>
                <div className={styles.cardTop}>
                  <span className={styles.cardHeading}>Shape, Shadow &amp; Frosted Glass</span>
                </div>
                <div className={styles.twoCol}>
                  <CompactSlider
                    label="Corner Radius"
                    value={appearance.windowBorderRadius ?? 0}
                    min={0}
                    max={24}
                    onChange={(v) => updateAppearance({ windowBorderRadius: v })}
                  />
                  <CompactSlider
                    label="Shadow Depth"
                    value={appearance.windowShadow ?? 2}
                    min={0}
                    max={32}
                    onChange={(v) => updateAppearance({ windowShadow: v })}
                  />
                  <CompactSlider
                    label="Frosted Blur"
                    value={backdropBlur}
                    min={0}
                    max={32}
                    onChange={(v) => setTokenValue('window.backdropBlur', v)}
                  />
                  <CompactSlider
                    label="Window Opacity"
                    value={appearance.windowOpacity ?? 100}
                    min={30}
                    max={100}
                    unit="%"
                    onChange={(v) => updateAppearance({ windowOpacity: v })}
                  />
                  <CompactSlider
                    label="Top Corners"
                    value={topRadius}
                    min={-1}
                    max={24}
                    displayValue={topRadius < 0 ? 'Match' : `${topRadius}px`}
                    onChange={(v) => setTokenValue('window.border.topRadius', v)}
                  />
                  <CompactSlider
                    label="Bottom Corners"
                    value={bottomRadius}
                    min={-1}
                    max={24}
                    displayValue={bottomRadius < 0 ? 'Match' : `${bottomRadius}px`}
                    onChange={(v) => setTokenValue('window.border.bottomRadius', v)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 4: ICONS & BAR ================= */}
          {activeTab === 'iconsBar' && (
            <div className={styles.stack}>
              <div className={styles.subTabBar} role="tablist" aria-label="Icons and Bar sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={iconsBarSub === 'icons'}
                  className={`${styles.subTabBtn} ${iconsBarSub === 'icons' ? styles.subTabBtnActive : ''}`}
                  onClick={() => setIconsBarSub('icons')}
                >
                  Icons &amp; Trash
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={iconsBarSub === 'bar'}
                  className={`${styles.subTabBtn} ${iconsBarSub === 'bar' ? styles.subTabBtnActive : ''}`}
                  onClick={() => setIconsBarSub('bar')}
                >
                  Top Menu Bar
                </button>
              </div>
              {iconsBarSub === 'icons' ? <IconsSettings /> : <BarWidgetsSettings />}
            </div>
          )}

          {/* ================= TAB 5: EFFECTS ================= */}
          {activeTab === 'effects' && <EffectsSettings />}

          {/* ================= TAB 5: FINE-TUNE ================= */}
          {activeTab === 'more' && (
            <div className={styles.stack}>
              <div className={styles.subTabBar} role="tablist" aria-label="Fine-tune sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={moreSub === 'colors'}
                  className={`${styles.subTabBtn} ${moreSub === 'colors' ? styles.subTabBtnActive : ''}`}
                  onClick={() => setMoreSub('colors')}
                >
                  Colors &amp; Fonts
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={moreSub === 'layout'}
                  className={`${styles.subTabBtn} ${moreSub === 'layout' ? styles.subTabBtnActive : ''}`}
                  onClick={() => setMoreSub('layout')}
                >
                  Tiling &amp; Cursors
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={moreSub === 'export'}
                  className={`${styles.subTabBtn} ${moreSub === 'export' ? styles.subTabBtnActive : ''}`}
                  onClick={() => setMoreSub('export')}
                >
                  Export &amp; CSS
                </button>
              </div>

              {moreSub === 'colors' && (
                <>
                  <div className={styles.studioCard}>
                    <div className={styles.cardTop}>
                      <span className={styles.cardHeading}>Quick Color Palettes</span>
                    </div>
                    <div className={styles.paletteGrid}>
                      {COLOR_PALETTES.map((palette) => (
                        <button
                          key={palette.name}
                          type="button"
                          className={styles.paletteChip}
                          onClick={() => {
                            const nextTokens = { ...(appearance.designTokens || {}) };
                            delete nextTokens['menuBar.background'];
                            delete nextTokens['menuBar.textColor'];
                            updateAppearance({
                              ...palette.colors,
                              designTokens: Object.keys(nextTokens).length > 0 ? nextTokens : undefined,
                            });
                            setFeedback(null);
                          }}
                        >
                          <span className={styles.paletteDots}>
                            <span style={{ background: palette.colors.desktopColor }} />
                            <span style={{ background: palette.colors.windowBgColor }} />
                            <span style={{ background: palette.colors.accentColor }} />
                          </span>
                          <span>{palette.name}</span>
                        </button>
                      ))}
                    </div>
                    <div className={styles.twoCol} style={{ marginTop: 4 }}>
                      {ALL_FINE_COLOR_ROWS.map((control) => (
                        <CompactColorRow
                          key={control.key}
                          control={control}
                          appearance={appearance}
                          updateAppearance={updateAppearance}
                        />
                      ))}
                    </div>
                  </div>

                  <div className={styles.studioCard}>
                    <div className={styles.cardTop}>
                      <span className={styles.cardHeading}>Viewer &amp; Status Surfaces</span>
                      <span className={styles.cardHint}>Inner viewer chrome &amp; status accents</span>
                    </div>
                    <div className={styles.twoCol}>
                      <TokenColorRow
                        label="Viewer Content"
                        value={typeof tokens['surface.content'] === 'string' ? tokens['surface.content'] : undefined}
                        fallback="#FFFFFF"
                        onChange={(v) => setTokenValue('surface.content', v)}
                        onReset={() => setTokenValue('surface.content', '')}
                      />
                      <TokenColorRow
                        label="Viewer Toolbar"
                        value={typeof tokens['surface.toolbar'] === 'string' ? tokens['surface.toolbar'] : undefined}
                        fallback="#E5E7EB"
                        onChange={(v) => setTokenValue('surface.toolbar', v)}
                        onReset={() => setTokenValue('surface.toolbar', '')}
                      />
                      <TokenColorRow
                        label="Preview Surface"
                        value={typeof tokens['surface.preview'] === 'string' ? tokens['surface.preview'] : undefined}
                        fallback="#111827"
                        onChange={(v) => setTokenValue('surface.preview', v)}
                        onReset={() => setTokenValue('surface.preview', '')}
                      />
                      <TokenColorRow
                        label="Success"
                        value={typeof tokens['color.status.success'] === 'string' ? tokens['color.status.success'] : undefined}
                        fallback="#006600"
                        onChange={(v) => setTokenValue('color.status.success', v)}
                        onReset={() => setTokenValue('color.status.success', '')}
                      />
                      <TokenColorRow
                        label="Danger"
                        value={typeof tokens['color.status.danger'] === 'string' ? tokens['color.status.danger'] : undefined}
                        fallback="#990000"
                        onChange={(v) => setTokenValue('color.status.danger', v)}
                        onReset={() => setTokenValue('color.status.danger', '')}
                      />
                    </div>
                  </div>

                  <div className={styles.studioCard}>
                    <div className={styles.cardTop}>
                      <span className={styles.cardHeading}>Scrollbars</span>
                      <span className={styles.cardHint}>Track, thumb &amp; thickness</span>
                    </div>
                    <div className={styles.twoCol}>
                      <TokenColorRow
                        label="Track"
                        value={typeof tokens['scrollbar.track'] === 'string' ? tokens['scrollbar.track'] : undefined}
                        fallback="#E5E5E5"
                        onChange={(v) => setTokenValue('scrollbar.track', v)}
                        onReset={() => setTokenValue('scrollbar.track', '')}
                      />
                      <TokenColorRow
                        label="Thumb"
                        value={typeof tokens['scrollbar.thumb'] === 'string' ? tokens['scrollbar.thumb'] : undefined}
                        fallback="#A3A3A3"
                        onChange={(v) => setTokenValue('scrollbar.thumb', v)}
                        onReset={() => setTokenValue('scrollbar.thumb', '')}
                      />
                    </div>
                    <CompactSlider
                      label="Scrollbar Width"
                      value={scrollbarWidth}
                      min={8}
                      max={24}
                      onChange={(v) => setTokenValue('scrollbar.width', v)}
                    />
                  </div>

                  <div className={styles.studioCard}>
                    <div className={styles.cardTop}>
                      <span className={styles.cardHeading}>Typography</span>
                      <label className={styles.inlineCheck}>
                        <input
                          type="checkbox"
                          checked={appearance.fontSmoothing ?? false}
                          onChange={(e) => setFontSmoothing(e.target.checked)}
                        />
                        <span>Smooth text</span>
                      </label>
                    </div>
                    {FONT_SLOTS.map((slot) => (
                      <CompactFontPicker
                        key={slot.key}
                        slot={slot}
                        appearance={appearance}
                        updateAppearance={updateAppearance}
                      />
                    ))}
                  </div>
                </>
              )}

              {moreSub === 'layout' && (
                <>
                  <div className={styles.studioCard}>
                    <div className={styles.cardTop}>
                      <span className={styles.cardHeading}>Controls &amp; Desktop Cursor</span>
                      <span className={styles.cardHint}>Button roundness &amp; built-in pointer style</span>
                    </div>
                    <CompactSlider
                      label="Control Border Radius"
                      value={appearance.controlBorderRadius ?? 3}
                      min={0}
                      max={24}
                      onChange={(v) => updateAppearance({ controlBorderRadius: v })}
                    />
                    <div className={styles.pillRow}>
                      {BUILTIN_CURSOR_STYLES.map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          className={`${styles.pillBtn} ${cursorStyle === opt.value ? styles.pillBtnActive : ''}`}
                          aria-pressed={cursorStyle === opt.value}
                          onClick={() => setTokenValue('cursor.style', opt.value)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className={styles.studioCard}>
                    <TilingSettings />
                  </div>
                  <div className={styles.studioCard}>
                    <CursorEditor cursorAssets={cursorAssets} onAssetsChange={loadCursorAssets} />
                  </div>
                </>
              )}

              {moreSub === 'export' && (
                <>
                  <div className={styles.studioCard}>
                    <div className={styles.cardTop}>
                      <span className={styles.cardHeading}>Share &amp; Backup (.estheme)</span>
                      <span className={styles.cardHint}>Includes colors, frames, stickers, icons &amp; wallpaper</span>
                    </div>
                    <div className={styles.actionRow}>
                      <button
                        type="button"
                        className={styles.primarySoftBtn}
                        onClick={() => void handleExportEstheme()}
                        disabled={exporting}
                      >
                        {exporting ? 'Exporting…' : 'Export .estheme'}
                      </button>
                      <button
                        type="button"
                        className={styles.pillBtn}
                        onClick={() => importInputRef.current?.click()}
                      >
                        Import Theme…
                      </button>
                      <button type="button" className={styles.pillBtn} onClick={openFetchCard}>
                        About Desktop
                      </button>
                    </div>
                  </div>

                  <div className={styles.studioCard}>
                    <div className={styles.cardTop}>
                      <span className={styles.cardHeading}>Custom CSS &amp; Reset</span>
                    </div>
                    <div className={styles.actionRow}>
                      <button type="button" className={styles.pillBtn} onClick={openCSSEditor}>
                        Open CSS Editor…
                      </button>
                      <button
                        type="button"
                        className={styles.dangerPillBtn}
                        onClick={() => {
                          if (
                            window.confirm(
                              'Reset every color, font, frame, icon, and layout back to defaults? Nothing is saved until you click Save.'
                            )
                          ) {
                            resetAppearance();
                          }
                        }}
                      >
                        Reset to Defaults
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Dock */}
      <div className={`${styles.footer} ${hasBottomRightSticker ? styles.footerStickerClearance : ''}`}>
        <input
          ref={importInputRef}
          type="file"
          accept=".json,.estheme"
          style={{ display: 'none' }}
          onChange={handleImport}
        />
        <div className={styles.historyGroup}>
          <button
            className={styles.historyBtn}
            onClick={() => {
              undoAppearance();
              setFeedback(null);
            }}
            disabled={!canUndo || isLoading}
            type="button"
            title="Undo (⌘Z)"
            aria-label="Undo last appearance change"
          >
            ↶
          </button>
          <button
            className={styles.historyBtn}
            onClick={() => {
              redoAppearance();
              setFeedback(null);
            }}
            disabled={!canRedo || isLoading}
            type="button"
            title="Redo (⌘⇧Z)"
            aria-label="Redo appearance change"
          >
            ↷
          </button>
        </div>
        <button
          className={styles.pillBtn}
          onClick={() => {
            discardChanges();
            setFeedback(null);
          }}
          disabled={!hasUnsavedChanges || isLoading}
          type="button"
        >
          Discard
        </button>
        <div className={styles.footerCopy} role="status">
          {feedback || (hasUnsavedChanges ? 'Live preview active' : 'All changes saved')}
        </div>
        <button
          className={styles.saveBtn}
          disabled={isLoading || !hasUnsavedChanges}
          onClick={() => void handleSave()}
          type="button"
          title="Save (⌘S)"
        >
          {isLoading ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}
