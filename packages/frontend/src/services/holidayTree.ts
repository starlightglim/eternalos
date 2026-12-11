/**
 * Holiday Tree API client — hang a trinket with a secret message on a public tree.
 */

import type { HolidayTreeOrnament, HolidayTrinketKind } from '../types';
import { ApiError, apiRequest } from './transport';
import { getStickerBookAssetUrl } from './api';
import { getStickerArtworkUrl } from '../utils/stickerCatalog';

export const MAX_CUSTOM_TREE_TRINKETS = 24;
export const ORNAMENTS_PER_PAGE = 16;

/**
 * 16 hand-spaced, non-overlapping branch slots per tree page (percentages
 * calibrated to the 3:4 illustrated tree silhouettes), so even trees with
 * hundreds or thousands of trinkets stay balanced and never overlap the gifts.
 */
export const TREE_BRANCH_SLOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 50, y: 25 },
  { x: 43, y: 35 },
  { x: 57, y: 35 },
  { x: 36, y: 45 },
  { x: 50, y: 44 },
  { x: 64, y: 45 },
  { x: 30, y: 55 },
  { x: 43, y: 54 },
  { x: 57, y: 54 },
  { x: 70, y: 55 },
  { x: 24, y: 66 },
  { x: 35, y: 65 },
  { x: 45, y: 67 },
  { x: 56, y: 65 },
  { x: 66, y: 67 },
  { x: 76, y: 66 },
];

export function resolveCustomTrinketSrc(url: string): string {
  if (url.startsWith('builtin:')) {
    return getStickerArtworkUrl(url) || '';
  }
  return getStickerBookAssetUrl(url);
}

export interface TrinketMeta {
  kind: HolidayTrinketKind;
  label: string;
}

export const HOLIDAY_TRINKETS: TrinketMeta[] = [
  { kind: 'bauble-red', label: 'Red Bauble' },
  { kind: 'bauble-gold', label: 'Gold Bauble' },
  { kind: 'bauble-blue', label: 'Ice Bauble' },
  { kind: 'star', label: 'Gold Star' },
  { kind: 'cat', label: 'Santa Cat' },
  { kind: 'candy-cane', label: 'Candy Cane' },
  { kind: 'gift', label: 'Gift Box' },
  { kind: 'bell', label: 'Jingle Bell' },
  { kind: 'bow', label: 'Red Bow' },
  { kind: 'snowflake', label: 'Snowflake' },
  { kind: 'gingerbread', label: 'Gingerbread' },
  { kind: 'stocking', label: 'Stocking' },
];

export function defaultNextNewYearMs(): number {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear() + 1, 0, 1, 0, 0, 0);
}

export interface HolidayOrnamentInput {
  author: string;
  trinket: HolidayTrinketKind;
  customTrinketUrl?: string;
  message: string;
  x?: number;
  y?: number;
}

export interface HolidayOrnamentResponse {
  success: boolean;
  error?: string;
  ornament?: HolidayTreeOrnament;
  ornaments?: HolidayTreeOrnament[];
}

export async function hangHolidayTrinket(
  ownerUid: string,
  itemId: string,
  input: HolidayOrnamentInput
): Promise<HolidayOrnamentResponse> {
  try {
    return await apiRequest<HolidayOrnamentResponse>(
      `/api/holiday-tree/${encodeURIComponent(ownerUid)}/${encodeURIComponent(itemId)}`,
      { method: 'POST', body: JSON.stringify(input) }
    );
  } catch (err) {
    if (err instanceof ApiError) {
      return { success: false, error: err.detail || 'Could not hang trinket.' };
    }
    throw err;
  }
}
