import type { DesktopItem } from '../types';

export type StageThemeId = 'frutigerAero' | 'platinum' | 'xp' | 'terminal' | 'y2k';

export interface StageTheme {
  id: StageThemeId;
  name: string;
  swatch: string;
  accent: string;
}

export const STAGE_THEMES: StageTheme[] = [
  { id: 'frutigerAero', name: 'Frutiger Aero', swatch: '#72CBEF', accent: '#0E7EB5' },
  { id: 'platinum', name: 'Platinum', swatch: '#C0C0C0', accent: '#000080' },
  { id: 'xp', name: 'XP', swatch: '#3A6EA5', accent: '#0054E3' },
  { id: 'terminal', name: 'Terminal', swatch: '#0D140D', accent: '#33FF33' },
  { id: 'y2k', name: 'Y2K', swatch: '#FFB6C1', accent: '#D81B60' },
];

export interface GuestbookSampleEntry {
  id: string;
  name: string;
  message: string;
  when: string;
}

export const INITIAL_GUESTBOOK_ENTRIES: GuestbookSampleEntry[] = [
  {
    id: 'g1',
    name: '@mira',
    message: 'Love the glass windows & photo folders.',
    when: '2h ago',
  },
  {
    id: 'g2',
    name: '@kaito',
    message: 'Stole your theme for my music room!',
    when: 'Yesterday',
  },
];

export const PIXEL_PAD_PALETTE = [
  '#ffffff',
  '#111318',
  '#0f3fb8',
  '#ff5f6d',
  '#2ec4b6',
  '#ffd166',
] as const;

// 8x8 cute smiley starter grid (indices into PIXEL_PAD_PALETTE)
export const INITIAL_PIXEL_GRID: number[][] = [
  [0, 0, 1, 1, 1, 1, 0, 0],
  [0, 1, 5, 5, 5, 5, 1, 0],
  [1, 5, 2, 5, 5, 2, 5, 1],
  [1, 5, 5, 5, 5, 5, 5, 1],
  [1, 5, 3, 5, 5, 3, 5, 1],
  [1, 5, 5, 3, 3, 5, 5, 1],
  [0, 1, 5, 5, 5, 5, 1, 0],
  [0, 0, 1, 1, 1, 1, 0, 0],
];

export const FULLSCREEN_DEMO_ITEMS: DesktopItem[] = [
  {
    id: 'demo-welcome',
    type: 'text',
    name: 'Read Me.txt',
    parentId: null,
    position: { x: 0, y: 0 },
    isPublic: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    textContent: `Welcome to EternalOS!

• Double-click icons to open windows
• Drag title bars and resize corners
• Switch themes using the top bar

Create your own desktop at eternalos.me/signup`,
  },
  {
    id: 'demo-folder',
    type: 'folder',
    name: 'Portfolio',
    parentId: null,
    position: { x: 0, y: 1 },
    isPublic: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
  {
    id: 'demo-subfolder-1',
    type: 'text',
    name: 'Notes.md',
    parentId: 'demo-folder',
    position: { x: 0, y: 0 },
    isPublic: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    textContent: `# Place, don't post.

A persistent desktop on the web.
Share your /@username link whenever you want company.`,
  },
  {
    id: 'demo-widget-note',
    type: 'widget',
    name: 'Sticky Note',
    parentId: null,
    position: { x: 1, y: 0 },
    isPublic: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    widgetType: 'sticky-note',
    widgetConfig: {
      color: '#fff49c',
      text: 'Drop photos, notes, stickers, and widgets anywhere.',
    },
  },
  {
    id: 'demo-widget-links',
    type: 'widget',
    name: 'Links',
    parentId: null,
    position: { x: 1, y: 1 },
    isPublic: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    widgetType: 'link-board',
    widgetConfig: {
      links: [
        { title: 'Create your desktop', url: 'https://eternalos.me/signup' },
        { title: 'Classic Mac HIG', url: 'https://en.wikipedia.org/wiki/Macintosh_System_Software' },
      ],
    },
  },
  {
    id: 'demo-widget-pixel',
    type: 'widget',
    name: 'Pixel Pad',
    parentId: null,
    position: { x: 0, y: 2 },
    isPublic: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    widgetType: 'pixel-canvas',
    widgetConfig: {
      palette: ['#ffffff', '#000000', '#000080', '#ff6b6b', '#4ecdc4', '#ffe66d', '#95e1d3', '#a8a8a8'],
      grid: Array.from({ length: 16 }, (_, r) =>
        Array.from({ length: 16 }, (_, c) => {
          if (r === 2 || r === 13) return c >= 3 && c <= 12 ? 1 : 0;
          if (c === 2 || c === 13) return r >= 3 && r <= 12 ? 1 : 0;
          if ((r === 6 || r === 7) && (c === 5 || c === 10)) return 2;
          if (r === 10 && c >= 6 && c <= 9) return 3;
          if (r === 9 && (c === 5 || c === 10)) return 3;
          return 0;
        })
      ),
    },
  },
];
