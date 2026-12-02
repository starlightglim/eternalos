/**
 * Icon pack definitions & hook for EternalOS customizable icon system.
 * Reads `icon.pack` from appearanceStore so every desktop, folder, trash,
 * and mobile icon switches seamlessly in real time.
 */

import { useAppearanceStore } from '../../stores/appearanceStore';

export type IconPackId = 'tinted' | 'line' | 'pixel' | 'glass';

export interface IconPackMeta {
  id: IconPackId;
  name: string;
  description: string;
}

export const ICON_PACKS: IconPackMeta[] = [
  {
    id: 'tinted',
    name: 'Tinted Duo',
    description: 'Harmonizes automatically with your theme & accent.',
  },
  {
    id: 'line',
    name: 'Studio Line',
    description: 'Ultra-clean minimal architectural linework.',
  },
  {
    id: 'pixel',
    name: 'Crisp Pixel',
    description: 'Authentic 16×16 integer-grid retro desktop art.',
  },
  {
    id: 'glass',
    name: 'Frosted Glass',
    description: 'Translucent glass tiles with soft luminous glyphs.',
  },
];

const VALID_PACKS = new Set<string>(['tinted', 'line', 'pixel', 'glass']);

export function resolveIconPack(raw: unknown): IconPackId {
  if (typeof raw === 'string' && VALID_PACKS.has(raw)) {
    return raw as IconPackId;
  }
  return 'tinted';
}

export function useIconPack(override?: IconPackId): IconPackId {
  const storePack = useAppearanceStore((s) => s.appearance.designTokens?.['icon.pack']);
  if (override) return override;
  return resolveIconPack(storePack);
}
