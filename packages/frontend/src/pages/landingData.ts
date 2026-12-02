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
