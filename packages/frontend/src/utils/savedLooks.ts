/**
 * savedLooks — Personal wardrobe of saved desktop looks (localStorage, max 12 slots)
 * + curated 1-click Full-Room Templates (combining theme, wallpaper, bar/dock, and effects).
 */

import type { CustomAppearance } from '../stores/appearanceStore';
import { THEME_PRESETS } from './onboardingPresets';

export interface SavedLook {
  id: string;
  name: string;
  savedAt: number;
  appearance: CustomAppearance;
  wallpaper: string;
  wallpaperMode: 'cover' | 'tile' | 'center';
  preview: {
    desktop: string;
    window: string;
    accent: string;
    titleBar: string;
  };
}

export interface RoomTemplate {
  id: string;
  name: string;
  tagline: string;
  wallpaper: string;
  appearance: CustomAppearance;
  preview: {
    desktop: string;
    window: string;
    accent: string;
    titleBar: string;
  };
}

const STORAGE_KEY = 'eternalos-saved-looks-v1';
const MAX_SAVED_LOOKS = 12;

function extractPreviewColor(val: string | undefined, fallback: string): string {
  if (!val) return fallback;
  const trimmed = val.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed) || /^rgba?\(/i.test(trimmed)) return trimmed;
  // Pull first hex color from a gradient string for clean swatch thumbnails
  const hexMatch = /#[0-9a-fA-F]{6}/.exec(trimmed);
  return hexMatch ? hexMatch[0] : fallback;
}

export function loadSavedLooks(): SavedLook[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedLook =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.appearance === 'object' &&
        item.appearance !== null
    );
  } catch {
    return [];
  }
}

export function saveLookSnapshot(
  name: string,
  appearance: CustomAppearance,
  wallpaper: string,
  wallpaperMode: 'cover' | 'tile' | 'center'
): SavedLook[] {
  const cleanName = name.trim().slice(0, 32) || 'Untitled Look';
  const existing = loadSavedLooks();
  const nextLook: SavedLook = {
    id: `look-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    savedAt: Date.now(),
    appearance: structuredClone(appearance),
    wallpaper,
    wallpaperMode,
    preview: {
      desktop: extractPreviewColor(appearance.desktopColor, '#C0C0C0'),
      window: extractPreviewColor(appearance.windowBgColor, '#FFFFFF'),
      accent: extractPreviewColor(appearance.accentColor, '#3B82F6'),
      titleBar: extractPreviewColor(appearance.titleBarBgColor, '#D9D9D9'),
    },
  };
  const updated = [nextLook, ...existing].slice(0, MAX_SAVED_LOOKS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return updated;
}

export function deleteSavedLook(id: string): SavedLook[] {
  const updated = loadSavedLooks().filter((look) => look.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
  return updated;
}

function presetById(id: string) {
  return THEME_PRESETS.find((p) => p.id === id) ?? THEME_PRESETS[0];
}

export const ROOM_TEMPLATES: RoomTemplate[] = (() => {
  const sweet = presetById('sweetCollage');
  const paper = presetById('paper');
  const dark = presetById('dark');
  const aero = presetById('frutigerAero');
  const terminal = presetById('terminal');

  return [
    {
      id: 'room-scrapbook',
      name: 'Scrapbook Collage',
      tagline: 'Pixel-heart frames, cat charm, sparkle trail & glass dock',
      wallpaper: 'default',
      appearance: {
        ...sweet.appearance,
        designTokens: {
          ...sweet.appearance.designTokens,
          'effects.sparkleTrail.enabled': true,
          'effects.color': '#FF7EB6',
          'dock.style': 'floating',
        },
      },
      preview: sweet.preview,
    },
    {
      id: 'room-lofi-study',
      name: 'Lo-Fi Study',
      tagline: 'Warm paper, polka dots, floating pill bar & dust motes',
      wallpaper: 'dots',
      appearance: {
        ...paper.appearance,
        windowShadow: 10,
        windowBorderRadius: 8,
        designTokens: {
          ...paper.appearance.designTokens,
          'bar.style': 'floating',
          'dock.style': 'floating',
          'effects.dust.enabled': true,
          'window.titleBar.stripes': true,
          'icon.pack': 'tinted',
        },
      },
      preview: paper.preview,
    },
    {
      id: 'room-midnight-glass',
      name: 'Midnight Glass',
      tagline: 'Dark frosted glass, glass bar, starfield & floating dock',
      wallpaper: 'dots',
      appearance: {
        ...dark.appearance,
        windowBorderRadius: 10,
        designTokens: {
          ...dark.appearance.designTokens,
          'window.backdropBlur': 14,
          'window.titleBar.stripes': false,
          'bar.style': 'transparent',
          'dock.style': 'floating',
          'effects.stars.enabled': true,
          'icon.pack': 'line',
        },
      },
      preview: dark.preview,
    },
    {
      id: 'room-frutiger-aqua',
      name: 'Frutiger Aqua',
      tagline: 'Glossy sky glass, aqua icons, floating bar & dock',
      wallpaper: 'default',
      appearance: {
        ...aero.appearance,
        designTokens: {
          ...aero.appearance.designTokens,
          'bar.style': 'floating',
          'dock.style': 'floating',
        },
      },
      preview: aero.preview,
    },
    {
      id: 'room-cyber-crt',
      name: 'Cyber Terminal',
      tagline: 'Phosphor green CRT, scanlines, matrix rain & instant snap',
      wallpaper: 'lines',
      appearance: {
        ...terminal.appearance,
        designTokens: {
          ...terminal.appearance.designTokens,
          'effects.scanlines.enabled': true,
          'effects.crt.enabled': true,
          'effects.matrix.enabled': true,
          'effects.color': '#33FF33',
          'desktop.motion': 'instant',
          'dock.style': 'classic',
        },
      },
      preview: terminal.preview,
    },
  ];
})();
