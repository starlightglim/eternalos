import type { DesktopItem } from '../types';
import type { CustomAppearance } from '../stores/appearanceStore';
import { isDarkColor, getContrastingTextColor } from './colorUtils';

export const CUSTOM_CSS_FOLDER_NAME = 'Custom CSS';
export const ONBOARDING_THEME_FILENAME = 'Starter Theme.css';

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  wallpaper: string;
  highlights: [string, string, string];
  appearance: CustomAppearance;
  preview: {
    desktop: string;
    titleBar: string;
    window: string;
    accent: string;
    label: string;
  };
}

function getReadableText(hex: string, muted = false): string {
  if (muted) {
    return isDarkColor(hex) ? '#CFCFCF' : '#666666';
  }
  return getContrastingTextColor(hex);
}

function getWindowShadow(windowShadow: number): string {
  return `0 ${Math.max(2, windowShadow / 2)}px ${Math.max(4, windowShadow)}px rgba(0, 0, 0, ${Math.min(0.45, 0.16 + windowShadow / 64)})`;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'frutigerAero',
    name: 'Frutiger Aero',
    description: 'Glossy translucent glass over a bright humid sky.',
    wallpaper: 'default',
    highlights: ['Frosted-glass windows', 'Glossy aqua highlights', 'Floating bubble desktop'],
    appearance: {
      accentColor: '#0C78B3',
      desktopColor:
        'radial-gradient(circle at 14% 82%, rgba(255,255,255,0.45) 0, rgba(255,255,255,0.45) 18px, rgba(255,255,255,0) 19px), radial-gradient(circle at 22% 68%, rgba(255,255,255,0.32) 0, rgba(255,255,255,0.32) 10px, rgba(255,255,255,0) 11px), radial-gradient(circle at 86% 62%, rgba(255,255,255,0.38) 0, rgba(255,255,255,0.38) 22px, rgba(255,255,255,0) 23px), radial-gradient(ellipse 80% 45% at 68% 4%, rgba(255,255,255,0.65), rgba(255,255,255,0) 70%), linear-gradient(160deg, #C9EEFF 0%, #83D1F4 38%, #47B0E2 72%, #5CCAB8 100%)',
      // Luminous milk-glass surface matching the landing page Frutiger Aero preview
      windowBgColor: 'rgba(255, 255, 255, 0.74)',
      titleBarBgColor:
        'linear-gradient(180deg, rgba(255,255,255,0.94) 0%, rgba(220,245,255,0.78) 48%, rgba(173,227,252,0.65) 52%, rgba(195,238,255,0.82) 100%)',
      titleBarTextColor: '#074463',
      windowBorderColor: 'rgba(255, 255, 255, 0.92)',
      buttonBgColor: 'linear-gradient(180deg, #FFFFFF 0%, #D9F2FE 100%)',
      buttonTextColor: '#074463',
      buttonBorderColor: 'rgba(118, 187, 221, 0.8)',
      labelColor: '#06354D',
      systemFont: 'inter',
      bodyFont: 'inter',
      monoFont: 'monaco',
      fontSmoothing: true,
      windowBorderRadius: 12,
      controlBorderRadius: 10,
      windowShadow: 16,
      designTokens: {
        'window.backdropBlur': 16,
        'window.border.width': 2,
        'window.titleBar.height': 26,
        'window.titleBar.stripes': false,
        'window.innerBevel': false,
        'window.titleBar.textShadow': '0 1px 1px rgba(255,255,255,0.8)',
        'window.closeButton.shape': 'circle',
        'surface.textColor': '#0A2A3B',
        'menuBar.background':
          'linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(214,240,252,0.74) 100%)',
        'menuBar.textColor': '#094462',
        'menuBar.borderColor': 'rgba(255,255,255,0.82)',
        'menuBar.height': 24,
        'scrollbar.track': 'rgba(255,255,255,0.45)',
        'scrollbar.thumb': 'rgba(108,192,232,0.85)',
        'icon.pack': 'glass',
        'icon.labelBg': 'rgba(255, 255, 255, 0.74)',
        'icon.labelShadow': 'none',
      },
      customCSS: `/* Frutiger Aero — aqua chrome tint variables */
.user-desktop {
  --platinum: rgba(222, 242, 252, 0.65);
  --white: rgba(255, 255, 255, 0.78);
  --highlight: rgba(255, 255, 255, 0.92);
  --shadow: rgba(108, 168, 200, 0.55);
}`,
    },
    preview: {
      desktop: 'linear-gradient(160deg, #C9EEFF 0%, #83D1F4 42%, #47B0E2 75%, #5CCAB8 100%)',
      titleBar: 'linear-gradient(180deg, rgba(255,255,255,0.95), rgba(173,227,252,0.78))',
      window: 'rgba(255, 255, 255, 0.82)',
      accent: '#0C78B3',
      label: '#06354D',
    },
  },
  {
    id: 'minimal',
    name: 'Platinum',
    description: 'Classic Mac OS silver desktop with crisp black lines.',
    wallpaper: 'default',
    highlights: ['Classic platinum chrome', 'Striped silver title bars', 'Crisp retro contrast'],
    appearance: {
      accentColor: '#000080',
      desktopColor: 'linear-gradient(145deg, #C6C6C6 0%, #B4B4B4 100%)',
      windowBgColor: '#FFFFFF',
      titleBarBgColor: '#ECECEC',
      titleBarTextColor: '#111111',
      windowBorderColor: '#111111',
      buttonBgColor: '#E2E2E2',
      buttonTextColor: '#111111',
      buttonBorderColor: '#111111',
      labelColor: '#111111',
      fontSmoothing: false,
      windowBorderRadius: 3,
      controlBorderRadius: 3,
      windowShadow: 4,
      designTokens: {
        'window.border.width': 2,
        'window.titleBar.stripes': true,
        'menuBar.background': '#FFFFFF',
        'menuBar.textColor': '#111111',
        'menuBar.borderColor': '#111111',
        'icon.labelBg': 'rgba(255, 255, 255, 0.85)',
        'icon.labelShadow': 'none',
      },
    },
    preview: {
      desktop: 'linear-gradient(145deg, #C6C6C6 0%, #B4B4B4 100%)',
      titleBar: 'repeating-linear-gradient(180deg, #ECECEC 0px, #ECECEC 1px, #BDBDBD 1px, #BDBDBD 2px)',
      window: '#FFFFFF',
      accent: '#000080',
      label: '#111111',
    },
  },
  {
    id: 'xp',
    name: 'XP Classic',
    description: 'Bliss blue sky, green hills, and Luna chrome.',
    wallpaper: 'default',
    highlights: ['Bliss sky & rolling hill', 'Luna glossy blue bars', 'Warm cream windows'],
    appearance: {
      accentColor: '#0054E3',
      desktopColor:
        'radial-gradient(ellipse 90% 55% at 50% 100%, #3E8E30 0%, #2B7428 42%, transparent 43%), linear-gradient(180deg, #1E57B0 0%, #2E73CF 55%, #3B82DC 100%)',
      windowBgColor: '#ECE9D8',
      titleBarBgColor: 'linear-gradient(180deg, #0058E6 0%, #2B7BF0 14%, #0054E3 45%, #003CB3 100%)',
      titleBarTextColor: '#FFFFFF',
      windowBorderColor: '#0054E3',
      buttonBgColor: 'linear-gradient(180deg, #FFFFFF 0%, #ECE9D8 55%, #D6D2C2 100%)',
      buttonTextColor: '#111111',
      buttonBorderColor: '#0054E3',
      labelColor: '#FFFFFF',
      systemFont: 'inter',
      bodyFont: 'inter',
      monoFont: 'monaco',
      fontSmoothing: true,
      windowBorderRadius: 8,
      controlBorderRadius: 4,
      windowShadow: 14,
      designTokens: {
        'window.titleBar.height': 28,
        'window.titleBar.stripes': false,
        'window.titleBar.textShadow': '0 1px 2px rgba(0,0,0,0.4)',
        'window.innerBevel': false,
        'window.border.width': 3,
        'window.border.topRadius': 8,
        'window.border.bottomRadius': 0,
        'window.closeButton.shape': 'circle',
        'window.closeButton.size': 16,
        'surface.content': '#FFFFFF',
        'menuBar.background': 'linear-gradient(180deg, #2F72CF 0%, #1D5FB5 100%)',
        'menuBar.textColor': '#FFFFFF',
        'menuBar.borderColor': '#0F3D82',
        'menuBar.height': 26,
        'scrollbar.track': '#F1EFE2',
        'scrollbar.thumb': '#C1D2EE',
        'icon.size': 42,
        'icon.labelSize': 11,
        'icon.labelBg': 'rgba(0, 48, 128, 0.52)',
        'icon.labelShadow': '0 1px 2px rgba(0,0,0,0.65)',
        'icon.selectedStyle': 'subtle',
      },
    },
    preview: {
      desktop:
        'radial-gradient(ellipse 90% 55% at 50% 100%, #3E8E30 0%, #2B7428 46%, transparent 47%), linear-gradient(180deg, #1E57B0 0%, #3B82DC 100%)',
      titleBar: 'linear-gradient(180deg, #0058E6 0%, #2B7BF0 18%, #003CB3 100%)',
      window: '#ECE9D8',
      accent: '#0054E3',
      label: '#FFFFFF',
    },
  },
  {
    id: 'terminal',
    name: 'Terminal',
    description: 'Phosphor green CRT glow with scanlines.',
    wallpaper: 'default',
    highlights: ['Phosphor green CRT', 'Scanline ambient backdrop', 'VT323 pixel font'],
    appearance: {
      accentColor: '#2EB849',
      desktopColor:
        'repeating-linear-gradient(0deg, rgba(51, 255, 51, 0.04) 0px, rgba(51, 255, 51, 0.04) 1px, transparent 1px, transparent 3px), radial-gradient(circle at 50% 35%, #112214 0%, #070D08 100%)',
      windowBgColor: '#0B140D',
      titleBarBgColor: '#112615',
      titleBarTextColor: '#66FF80',
      windowBorderColor: '#2EB849',
      buttonBgColor: '#122917',
      buttonTextColor: '#7DFF94',
      buttonBorderColor: '#2EB849',
      labelColor: '#66FF80',
      systemFont: 'vt323',
      bodyFont: 'vt323',
      monoFont: 'vt323',
      fontSmoothing: false,
      windowBorderRadius: 2,
      controlBorderRadius: 2,
      windowShadow: 14,
      designTokens: {
        'window.border.width': 2,
        'window.titleBar.stripes': false,
        'window.innerBevel': false,
        'surface.textColor': '#C9FFD1',
        'menuBar.background': '#081209',
        'menuBar.textColor': '#4DFF6B',
        'menuBar.borderColor': '#256B32',
        'menuBar.height': 24,
        'scrollbar.track': '#081209',
        'scrollbar.thumb': '#256B32',
        'icon.pack': 'pixel',
        'icon.tint': '#4DFF6B',
        'icon.labelBg': 'rgba(8, 22, 10, 0.82)',
        'icon.labelShadow': '0 0 6px rgba(77, 255, 107, 0.35)',
      },
    },
    preview: {
      desktop: 'radial-gradient(circle at 50% 35%, #112214 0%, #070D08 100%)',
      titleBar: '#112615',
      window: '#0B140D',
      accent: '#2EB849',
      label: '#66FF80',
    },
  },
  {
    id: 'y2k',
    name: 'Y2K',
    description: 'Candy pink-to-lavender sky with bubbly rounded chrome.',
    wallpaper: 'default',
    highlights: ['Pink & lavender dots', 'Glossy pink title bars', 'Maximum bubbly radii'],
    appearance: {
      accentColor: '#C41264',
      desktopColor:
        'radial-gradient(rgba(255, 255, 255, 0.55) 2px, rgba(255, 255, 255, 0) 2px), linear-gradient(135deg, #FFC4D6 0%, #FFB0D9 52%, #D8C7FF 100%)',
      windowBgColor: '#FFF5FA',
      titleBarBgColor: 'linear-gradient(90deg, #FF7EB9 0%, #FF99CC 100%)',
      titleBarTextColor: '#690030',
      windowBorderColor: '#E61C7C',
      buttonBgColor: '#FFD2E6',
      buttonTextColor: '#690030',
      buttonBorderColor: '#E61C7C',
      labelColor: '#690030',
      systemFont: 'silkscreen',
      bodyFont: 'dmSans',
      monoFont: 'dmMono',
      fontSmoothing: true,
      windowBorderRadius: 16,
      controlBorderRadius: 10,
      windowShadow: 14,
      designTokens: {
        'desktop.backgroundSize': '20px 20px, cover',
        'window.border.width': 2,
        'window.titleBar.stripes': false,
        'window.innerBevel': false,
        'window.closeButton.shape': 'circle',
        'surface.textColor': '#4A0D2A',
        'menuBar.background': '#FFF0F6',
        'menuBar.textColor': '#7A0039',
        'menuBar.borderColor': '#FF1F8F',
        'menuBar.height': 24,
        'scrollbar.track': '#FFE5F1',
        'scrollbar.thumb': '#FF7EB9',
        'icon.tint': '#D81B60',
        'icon.labelBg': 'rgba(255, 240, 248, 0.85)',
        'icon.labelShadow': 'none',
      },
    },
    preview: {
      desktop: 'linear-gradient(135deg, #FFC4D6 0%, #FFB0D9 52%, #D8C7FF 100%)',
      titleBar: 'linear-gradient(90deg, #FF7EB9 0%, #FF99CC 100%)',
      window: '#FFF5FA',
      accent: '#E61C7C',
      label: '#690030',
    },
  },
  {
    id: 'sweetCollage',
    name: 'Sweet Collage',
    description: 'Scrapbook pastel desktop with pixel-heart borders, corner stickers & heart Trash.',
    wallpaper: 'default',
    highlights: ['Pixel-heart borders', 'Corner stickers', 'Custom menu bar charms'],
    appearance: {
      accentColor: '#E85D8F',
      desktopColor:
        'radial-gradient(circle at 20px 20px, rgba(232,93,143,0.18) 3px, rgba(232,93,143,0) 4px), radial-gradient(circle at 60px 60px, rgba(255,255,255,0.75) 5px, rgba(255,255,255,0) 6px), linear-gradient(180deg, #FFE4F0 0%, #FFD3E7 100%)',
      windowBgColor: '#FFF5FA',
      titleBarBgColor: '#FFC2DD',
      titleBarTextColor: '#6D183A',
      windowBorderColor: '#8B224B',
      buttonBgColor: '#FFE8F2',
      buttonTextColor: '#6D183A',
      buttonBorderColor: '#C44574',
      labelColor: '#6D183A',
      systemFont: 'geneva',
      bodyFont: 'geneva',
      monoFont: 'monaco',
      fontSmoothing: true,
      windowBorderRadius: 0,
      controlBorderRadius: 4,
      windowShadow: 4,
      variants: {
        'window.buttons': 'text',
      },
      designTokens: {
        'desktop.backgroundSize': '80px 80px, 80px 80px, cover',
        'window.titleBar.stripes': false,
        'window.frame.pattern': 'hearts',
        'window.frame.width': 13,
        'window.titleBar.motif': 'hearts',
        'window.sticker': 'builtin:kitty',
        'window.sticker.position': 'bottom-right',
        'window.sticker.size': 42,
        'window.buttons.closeChar': '♡',
        'window.buttons.zoomChar': '✧',
        'window.buttons.collapseChar': '−',
        'menuBar.background': '#FFC2DD',
        'menuBar.textColor': '#6D183A',
        'menuBar.borderColor': '#C44574',
        'menuBar.brandIcon': 'builtin:kitty',
        'menuBar.rightIcon': 'builtin:bow',
        'icon.pack': 'pixel',
        'icon.tint': '#E85D8F',
        'icon.trashEmpty': 'builtin:heart-bin',
        'icon.selectedStyle': 'subtle',
        'icon.labelShadow': '0 1px 0 rgba(255,255,255,0.9)',
      },
      customCSS: `.user-desktop {
  --platinum: #FFE0EE;
  --white: #FFF7FB;
  --highlight: #FFFFFF;
  --shadow: #C45A84;
}`,
    },
    preview: {
      desktop: 'linear-gradient(180deg, #FFE4F0 0%, #FFD3E7 100%)',
      titleBar: '#FFC2DD',
      window: '#FFF5FA',
      accent: '#E85D8F',
      label: '#6D183A',
    },
  },
  {
    id: 'dark',
    name: 'Dark',
    description: 'Moody workstation with softer text and depth.',
    wallpaper: 'default',
    highlights: ['Low-glare surfaces', 'Deeper shadows', 'Readable light labels'],
    appearance: {
      accentColor: '#4080C0',
      desktopColor: '#1A1A1A',
      windowBgColor: '#2A2A2A',
      titleBarBgColor: '#101820',
      titleBarTextColor: '#E6EEF7',
      windowBorderColor: '#607080',
      buttonBgColor: '#303945',
      buttonTextColor: '#F5F7FA',
      buttonBorderColor: '#607080',
      labelColor: '#F5F7FA',
      fontSmoothing: true,
      windowBorderRadius: 6,
      controlBorderRadius: 6,
      windowShadow: 16,
      designTokens: {
        'window.titleBar.stripes': false,
        'window.innerBevel': false,
        'menuBar.background': '#11161C',
        'menuBar.textColor': '#E6EEF7',
        'menuBar.borderColor': '#364352',
      },
    },
    preview: {
      desktop: '#1A1A1A',
      titleBar: '#101820',
      window: '#2A2A2A',
      accent: '#4080C0',
      label: '#F5F7FA',
    },
  },
  {
    id: 'nord',
    name: 'Nord',
    description: 'Arctic blue-gray palette inspired by the Nord theme.',
    wallpaper: 'default',
    highlights: ['Frost-blue accents', 'Calm muted surfaces', 'IBM Plex Mono type'],
    appearance: {
      accentColor: '#88C0D0',
      desktopColor: '#2E3440',
      windowBgColor: '#3B4252',
      titleBarBgColor: '#434C5E',
      titleBarTextColor: '#ECEFF4',
      windowBorderColor: '#4C566A',
      buttonBgColor: '#434C5E',
      buttonTextColor: '#ECEFF4',
      buttonBorderColor: '#4C566A',
      labelColor: '#D8DEE9',
      systemFont: 'inter',
      bodyFont: 'inter',
      monoFont: 'ibmPlexMono',
      fontSmoothing: true,
      windowBorderRadius: 6,
      controlBorderRadius: 5,
      windowShadow: 10,
      designTokens: {
        'window.titleBar.stripes': false,
        'window.innerBevel': false,
        'menuBar.background': '#242933',
        'menuBar.textColor': '#ECEFF4',
        'menuBar.borderColor': '#4C566A',
      },
    },
    preview: {
      desktop: '#2E3440',
      titleBar: '#434C5E',
      window: '#3B4252',
      accent: '#88C0D0',
      label: '#D8DEE9',
    },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    description: 'Cool blues with aquatic depth and clarity.',
    wallpaper: 'default',
    highlights: ['Deep sea blues', 'Medium radius for flow', 'Clean modern fonts'],
    appearance: {
      accentColor: '#0EA5E9',
      desktopColor: '#0C1929',
      windowBgColor: '#0F2238',
      titleBarBgColor: '#1A3650',
      titleBarTextColor: '#B8E0F7',
      windowBorderColor: '#2A5070',
      buttonBgColor: '#1A3650',
      buttonTextColor: '#B8E0F7',
      buttonBorderColor: '#2A5070',
      labelColor: '#7CC4E8',
      systemFont: 'inter',
      bodyFont: 'inter',
      monoFont: 'ibmPlexMono',
      fontSmoothing: true,
      windowBorderRadius: 8,
      controlBorderRadius: 6,
      windowShadow: 12,
      designTokens: {
        'window.titleBar.stripes': false,
        'window.innerBevel': false,
        'menuBar.background': '#091422',
        'menuBar.textColor': '#B8E0F7',
        'menuBar.borderColor': '#2A5070',
      },
    },
    preview: {
      desktop: '#0C1929',
      titleBar: '#1A3650',
      window: '#0F2238',
      accent: '#0EA5E9',
      label: '#7CC4E8',
    },
  },
  {
    id: 'vaporwave',
    name: 'Vaporwave',
    description: 'Neon pink & cyan chrome over deep twilight violet.',
    wallpaper: 'default',
    highlights: ['Pink and cyan palette', 'Rounded soft chrome', 'Silkscreen pixel font'],
    appearance: {
      accentColor: '#FF71CE',
      desktopColor: 'linear-gradient(160deg, #1E104E 0%, #2D1B69 55%, #4A1E6A 100%)',
      windowBgColor: '#1A0A3E',
      titleBarBgColor: '#FF71CE',
      titleBarTextColor: '#1A0A3E',
      windowBorderColor: '#01CDFE',
      buttonBgColor: '#3D2B7E',
      buttonTextColor: '#FF71CE',
      buttonBorderColor: '#01CDFE',
      labelColor: '#01CDFE',
      systemFont: 'silkscreen',
      bodyFont: 'dmSans',
      monoFont: 'spaceMono',
      fontSmoothing: true,
      windowBorderRadius: 12,
      controlBorderRadius: 8,
      windowShadow: 20,
      designTokens: {
        'window.titleBar.stripes': false,
        'window.innerBevel': false,
        'menuBar.background': '#150833',
        'menuBar.textColor': '#01CDFE',
        'menuBar.borderColor': '#FF71CE',
      },
    },
    preview: {
      desktop: 'linear-gradient(160deg, #1E104E 0%, #2D1B69 55%, #4A1E6A 100%)',
      titleBar: '#FF71CE',
      window: '#1A0A3E',
      accent: '#FF71CE',
      label: '#01CDFE',
    },
  },
  {
    id: 'sunset',
    name: 'Sunset',
    description: 'Warm oranges and deep burgundy with soft glow.',
    wallpaper: 'default',
    highlights: ['Warm amber chrome', 'Deep burgundy desktop', 'Soft ambient shadows'],
    appearance: {
      accentColor: '#FF8C42',
      desktopColor: '#3D1C2E',
      windowBgColor: '#2A1520',
      titleBarBgColor: '#FF8C42',
      titleBarTextColor: '#2A1520',
      windowBorderColor: '#CC6B35',
      buttonBgColor: '#4A2535',
      buttonTextColor: '#FFD4B2',
      buttonBorderColor: '#CC6B35',
      labelColor: '#FFD4B2',
      fontSmoothing: true,
      windowBorderRadius: 6,
      controlBorderRadius: 4,
      windowShadow: 14,
      designTokens: {
        'window.titleBar.stripes': false,
        'window.innerBevel': false,
        'menuBar.background': '#2A1220',
        'menuBar.textColor': '#FFD4B2',
        'menuBar.borderColor': '#CC6B35',
      },
    },
    preview: {
      desktop: '#3D1C2E',
      titleBar: '#FF8C42',
      window: '#2A1520',
      accent: '#FF8C42',
      label: '#FFD4B2',
    },
  },
  {
    id: 'colorful',
    name: 'Colorful',
    description: 'Bright candy palette with softer corners.',
    wallpaper: 'dots',
    highlights: ['Pastel chrome and accents', 'Rounded controls and windows', 'Playful icon labels'],
    appearance: {
      accentColor: '#FF6B6B',
      desktopColor: '#87CEEB',
      windowBgColor: '#FFF8E7',
      titleBarBgColor: '#FFD1DC',
      titleBarTextColor: '#6A1E35',
      windowBorderColor: '#CC5875',
      buttonBgColor: '#FFE7AF',
      buttonTextColor: '#5A3410',
      buttonBorderColor: '#CC5875',
      labelColor: '#163B58',
      fontSmoothing: false,
      windowBorderRadius: 7,
      controlBorderRadius: 9,
      windowShadow: 10,
      designTokens: {
        'window.titleBar.stripes': false,
        'menuBar.background': '#FFF8E7',
        'menuBar.textColor': '#6A1E35',
        'menuBar.borderColor': '#CC5875',
        'icon.labelBg': 'rgba(255, 248, 231, 0.8)',
      },
    },
    preview: {
      desktop: '#87CEEB',
      titleBar: '#FFD1DC',
      window: '#FFF8E7',
      accent: '#FF6B6B',
      label: '#163B58',
    },
  },
  {
    id: 'retro',
    name: 'Retro',
    description: 'Dusty teal desktop with warmer document tones.',
    wallpaper: 'diagonal',
    highlights: ['Vintage teal desktop', 'Warm paper-like windows', 'Softer utility chrome'],
    appearance: {
      accentColor: '#336699',
      desktopColor: '#668B8B',
      windowBgColor: '#FFFAF0',
      titleBarBgColor: '#C8C2B5',
      titleBarTextColor: '#1E2E39',
      windowBorderColor: '#2D4F4F',
      buttonBgColor: '#E8DDC5',
      buttonTextColor: '#2C2418',
      buttonBorderColor: '#2D4F4F',
      labelColor: '#102020',
      fontSmoothing: false,
      windowBorderRadius: 2,
      controlBorderRadius: 3,
      windowShadow: 6,
      designTokens: {
        'window.titleBar.stripes': true,
        'menuBar.background': '#F5EFE2',
        'menuBar.textColor': '#1E2E39',
        'menuBar.borderColor': '#2D4F4F',
        'icon.labelBg': 'rgba(255, 250, 240, 0.82)',
      },
    },
    preview: {
      desktop: '#668B8B',
      titleBar: '#C8C2B5',
      window: '#FFFAF0',
      accent: '#336699',
      label: '#102020',
    },
  },
  {
    id: 'paper',
    name: 'Paper',
    description: 'Warm off-white with minimal ink accents.',
    wallpaper: 'default',
    highlights: ['Cream paper surfaces', 'Serif-inspired warmth', 'Gentle shadow depth'],
    appearance: {
      accentColor: '#5B4A3F',
      desktopColor: '#E8E0D4',
      windowBgColor: '#FAF6F0',
      titleBarBgColor: '#E0D8CC',
      titleBarTextColor: '#3A2E24',
      windowBorderColor: '#B8A99A',
      buttonBgColor: '#E8E0D4',
      buttonTextColor: '#3A2E24',
      buttonBorderColor: '#B8A99A',
      labelColor: '#3A2E24',
      systemFont: 'inter',
      bodyFont: 'inter',
      monoFont: 'courierPrime',
      fontSmoothing: true,
      windowBorderRadius: 4,
      controlBorderRadius: 4,
      windowShadow: 6,
      designTokens: {
        'window.titleBar.stripes': false,
        'window.innerBevel': false,
        'menuBar.background': '#FAF6F0',
        'menuBar.textColor': '#3A2E24',
        'menuBar.borderColor': '#B8A99A',
      },
    },
    preview: {
      desktop: '#E8E0D4',
      titleBar: '#E0D8CC',
      window: '#FAF6F0',
      accent: '#5B4A3F',
      label: '#3A2E24',
    },
  },
  {
    id: 'brutalist',
    name: 'Brutalist',
    description: 'Hard black and white with zero decoration.',
    wallpaper: 'default',
    highlights: ['Maximum contrast', 'Zero radius, zero shadow', 'Press Start 2P headlines'],
    appearance: {
      accentColor: '#000000',
      desktopColor: '#FFFFFF',
      windowBgColor: '#FFFFFF',
      titleBarBgColor: '#000000',
      titleBarTextColor: '#FFFFFF',
      windowBorderColor: '#000000',
      buttonBgColor: '#FFFFFF',
      buttonTextColor: '#000000',
      buttonBorderColor: '#000000',
      labelColor: '#000000',
      systemFont: 'pressStart',
      bodyFont: 'dmMono',
      monoFont: 'dmMono',
      fontSmoothing: false,
      windowBorderRadius: 0,
      controlBorderRadius: 0,
      windowShadow: 0,
      designTokens: {
        'window.titleBar.stripes': false,
        'window.innerBevel': false,
        'window.border.width': 2,
        'menuBar.background': '#000000',
        'menuBar.textColor': '#FFFFFF',
        'menuBar.borderColor': '#000000',
        'icon.pack': 'pixel',
      },
    },
    preview: {
      desktop: '#FFFFFF',
      titleBar: '#000000',
      window: '#FFFFFF',
      accent: '#000000',
      label: '#000000',
    },
  },
];

export function buildPresetCSSSnapshot(preset: ThemePreset): string {
  const appearance = preset.appearance;
  const desktopColor = appearance.desktopColor ?? '#C0C0C0';
  const windowBgColor = appearance.windowBgColor ?? '#FFFFFF';
  const titleBarBgColor = appearance.titleBarBgColor ?? '#C0C0C0';
  const titleBarTextColor = appearance.titleBarTextColor ?? getReadableText(titleBarBgColor);
  const windowBorderColor = appearance.windowBorderColor ?? '#000000';
  const buttonBgColor = appearance.buttonBgColor ?? '#C0C0C0';
  const buttonTextColor = appearance.buttonTextColor ?? getReadableText(buttonBgColor);
  const buttonBorderColor = appearance.buttonBorderColor ?? windowBorderColor;
  const labelColor = appearance.labelColor ?? getReadableText(desktopColor);
  const accentColor = appearance.accentColor ?? '#000080';
  const selectionText = getReadableText(accentColor);
  const windowTextColor = getReadableText(windowBgColor);
  const windowTextSecondary = getReadableText(windowBgColor, true);
  const desktopTextColor = getReadableText(desktopColor);
  const windowBorderRadius = appearance.windowBorderRadius ?? 0;
  const controlBorderRadius = appearance.controlBorderRadius ?? 3;
  const windowShadow = appearance.windowShadow ?? 2;
  const smoothingRule = appearance.fontSmoothing
    ? '-webkit-font-smoothing: antialiased;\n  -moz-osx-font-smoothing: grayscale;'
    : '-webkit-font-smoothing: none;\n  -moz-osx-font-smoothing: unset;';

  return `/* Starter Theme Snapshot
   Preset: ${preset.name}
   Wallpaper: ${preset.wallpaper}
   Generated from the onboarding picker.
   Use Special -> Custom CSS for live edits.
*/

.user-desktop {
  --custom-desktop-color: ${desktopColor};
  --desktop-text-color: ${desktopTextColor};
  --window-bg: ${windowBgColor};
  --window-text-color: ${windowTextColor};
  --window-text-secondary: ${windowTextSecondary};
  --selection: ${accentColor};
  --selection-text: ${selectionText};
  --accent: ${accentColor};
  --appearance-title-text: ${titleBarTextColor};
  --appearance-button-bg: ${buttonBgColor};
  --appearance-button-text: ${buttonTextColor};
  --appearance-button-border: ${buttonBorderColor};
  --appearance-label-color: ${labelColor};
  ${smoothingRule}
}

.user-desktop [eos-part="titlebar"] {
  background: ${titleBarBgColor};
  color: ${titleBarTextColor};
}

.user-desktop [eos-part="title"] {
  color: ${titleBarTextColor};
}

.user-desktop .titleBarStripes {
  opacity: 0.35;
}

.user-desktop .window {
  border-color: ${windowBorderColor};
  border-radius: ${windowBorderRadius}px;
  box-shadow: ${getWindowShadow(windowShadow)};
}

.user-desktop .windowInner {
  border-radius: ${Math.max(0, windowBorderRadius - 1)}px;
  overflow: hidden;
}

.user-desktop .titleBar {
  border-top-left-radius: ${Math.max(0, windowBorderRadius - 1)}px;
  border-top-right-radius: ${Math.max(0, windowBorderRadius - 1)}px;
}

.user-desktop button,
.user-desktop input,
.user-desktop select,
.user-desktop textarea {
  background: ${buttonBgColor};
  color: ${buttonTextColor};
  border-color: ${buttonBorderColor};
  border-radius: ${controlBorderRadius}px;
}

.user-desktop [eos-part="label"] {
  color: ${labelColor};
}`;
}

export function findNextGridPosition(items: DesktopItem[], parentId: string | null): { x: number; y: number } {
  const occupied = new Set(
    items
      .filter((item) => item.parentId === parentId && !item.isTrashed)
      .map((item) => `${item.position.x},${item.position.y}`)
  );

  let x = 0;
  let y = 0;
  if (parentId === null) {
    // Fill down the left icon rail first so starter icons stay clear of tiled windows.
    while (occupied.has(`${x},${y}`)) {
      y++;
      if (y >= 7) {
        y = 0;
        x++;
      }
    }
    return { x, y };
  }
  while (occupied.has(`${x},${y}`)) {
    x++;
    if (x >= 8) {
      x = 0;
      y++;
    }
  }

  return { x, y };
}
