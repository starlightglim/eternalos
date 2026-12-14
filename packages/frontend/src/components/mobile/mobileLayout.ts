/**
 * Pure layout & translation helpers for EternalOS's mobile-first 4-column modular board.
 *
 * Translates any user's desktop items automatically into a mixed-shape bento/scrapbook
 * board when they haven't customized their mobile layout yet, and resolves + prunes
 * customized layouts safely for both owner and visitor views.
 */

import type {
  DesktopItem,
  MobileBlockPreset,
  MobileBlockShape,
  MobileBlockStyle,
  MobileFontPreset,
  MobileImageFilter,
  MobileLayoutBlock,
  MobileLayoutConfig,
  MobileShadowStyle,
  MobileStickerOverlay,
  MusicPlayerConfig,
  UserProfile,
} from '../../types';
import { getFileUrl, getStickerBookAssetUrl } from '../../services/api';
import { getStickerArtworkUrl } from '../../utils/stickerCatalog';

export interface PlayableMobileTrack {
  id: string;
  title: string;
  artist?: string;
  src: string;
}

export const MOBILE_GRID_COLS = 4;
export const MOBILE_MAX_ROWS = 40;

export interface PlacedMobileBlock extends MobileLayoutBlock {
  col: number;
  row: number;
}

export const MOBILE_SIZE_PRESETS: ReadonlyArray<{
  label: string;
  colSpan: 1 | 2 | 3 | 4;
  rowSpan: 1 | 2 | 3 | 4;
}> = [
  { label: '1×1 Mini', colSpan: 1, rowSpan: 1 },
  { label: '1×2 Tall', colSpan: 1, rowSpan: 2 },
  { label: '2×1 Strip', colSpan: 2, rowSpan: 1 },
  { label: '2×2 Square', colSpan: 2, rowSpan: 2 },
  { label: '3×2 Wide', colSpan: 3, rowSpan: 2 },
  { label: '4×2 Banner', colSpan: 4, rowSpan: 2 },
  { label: '4×3 Hero', colSpan: 4, rowSpan: 3 },
];

export const MOBILE_SHAPE_OPTIONS: ReadonlyArray<{
  id: MobileBlockShape;
  label: string;
}> = [
  { id: 'rect', label: 'Square' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'circle', label: 'Circle' },
  { id: 'oval', label: 'Oval' },
  { id: 'polaroid', label: 'Polaroid' },
  { id: 'window', label: 'Window' },
  { id: 'frameless', label: 'Raw' },
];

export const MOBILE_STYLE_OPTIONS: ReadonlyArray<{
  id: MobileBlockStyle;
  label: string;
}> = [
  { id: 'inherit', label: 'Desktop Theme' },
  { id: 'retro', label: 'Retro 98' },
  { id: 'scrapbook', label: 'Scrapbook' },
  { id: 'glass', label: 'Glass' },
  { id: 'minimal', label: 'Minimal' },
];

export type MobileStarterTemplateId = 'collage' | 'music-zine' | 'portfolio' | 'blank';

export interface MobileStarterTemplate {
  id: MobileStarterTemplateId;
  name: string;
  tagline: string;
  themeStyle: MobileBlockStyle;
}

export const MOBILE_STARTER_TEMPLATES: readonly MobileStarterTemplate[] = [
  {
    id: 'collage',
    name: 'Collage Room',
    tagline: 'Mixed square photos, circle folder, inline music deck & stickers',
    themeStyle: 'inherit',
  },
  {
    id: 'music-zine',
    name: 'Music & Zine',
    tagline: 'Retro Webamp deck, guestbook, status note & mixes folder',
    themeStyle: 'retro',
  },
  {
    id: 'portfolio',
    name: 'Scrapbook Gallery',
    tagline: 'Polaroids, circular works folder, bio note & links',
    themeStyle: 'scrapbook',
  },
  {
    id: 'blank',
    name: 'Blank Board',
    tagline: 'Start clean and drop your own blocks from scratch',
    themeStyle: 'minimal',
  },
];

/** Resolve a mobile sticker src ('builtin:*', '/api/sticker-book/...', or '/api/files/...') to an img URL. */
export function resolveMobileStickerSrc(src: string): string {
  if (!src) return '';
  if (src.startsWith('builtin:')) {
    return getStickerArtworkUrl(src) || '';
  }
  if (src.startsWith('/api/sticker-book/')) {
    return getStickerBookAssetUrl(src);
  }
  if (src.startsWith('/api/files/')) {
    const key = src.slice('/api/files/'.length);
    return getFileUrl(decodeURIComponent(key));
  }
  return getStickerBookAssetUrl(src);
}

/** Gather all playable audio tracks from audio items and music-player widgets on the desktop. */
export function collectPlayableTracks(items: DesktopItem[]): PlayableMobileTrack[] {
  const tracks: PlayableMobileTrack[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    if (item.isTrashed) continue;
    if (item.type === 'audio' && item.r2Key) {
      const src = getFileUrl(item.r2Key);
      if (src && !seen.has(src)) {
        seen.add(src);
        tracks.push({
          id: `audio-${item.id}`,
          title: item.name.replace(/\.[^.]+$/, ''),
          src,
        });
      }
    } else if (item.type === 'widget' && item.widgetType === 'music-player') {
      const cfg = item.widgetConfig as MusicPlayerConfig | undefined;
      for (const t of cfg?.tracks ?? []) {
        const src = t.url || '';
        if (src && !seen.has(src)) {
          seen.add(src);
          tracks.push({
            id: `mp-${item.id}-${tracks.length}`,
            title: t.title || 'Untitled Track',
            src,
          });
        }
      }
    }
  }
  return tracks;
}

/** Suggest a sensible default block shape & size for any DesktopItem when pinning it to mobile. */
export function defaultBlockForItem(item: DesktopItem, index = 0): MobileLayoutBlock {
  const id = `blk-${item.id}`;
  if (item.type === 'image') {
    return {
      id,
      kind: 'item',
      itemId: item.id,
      colSpan: 2,
      rowSpan: 2,
      shape: index % 3 === 1 ? 'polaroid' : 'rect',
    };
  }
  if (item.type === 'folder') {
    return {
      id,
      kind: 'item',
      itemId: item.id,
      colSpan: 2,
      rowSpan: 2,
      shape: index % 2 === 0 ? 'circle' : 'oval',
    };
  }
  if (item.type === 'audio' || (item.type === 'widget' && item.widgetType === 'music-player')) {
    return {
      id,
      kind: 'item',
      itemId: item.id,
      colSpan: 3,
      rowSpan: 2,
      shape: 'window',
    };
  }
  if (item.type === 'widget') {
    if (item.widgetType === 'holiday-tree') {
      return { id, kind: 'item', itemId: item.id, colSpan: 2, rowSpan: 2, shape: 'window' };
    }
    if (item.widgetType === 'guestbook') {
      return { id, kind: 'item', itemId: item.id, colSpan: 4, rowSpan: 2, shape: 'window' };
    }
    if (item.widgetType === 'sticky-note') {
      return { id, kind: 'item', itemId: item.id, colSpan: 2, rowSpan: 2, shape: 'rect', tilt: -1.5 };
    }
    if (item.widgetType === 'link-board') {
      return { id, kind: 'item', itemId: item.id, colSpan: 2, rowSpan: 2, shape: 'rounded' };
    }
    return { id, kind: 'item', itemId: item.id, colSpan: 2, rowSpan: 2, shape: 'window' };
  }
  if (item.type === 'link') {
    return { id, kind: 'item', itemId: item.id, colSpan: 2, rowSpan: 1, shape: 'rounded' };
  }
  if (item.type === 'text') {
    return { id, kind: 'item', itemId: item.id, colSpan: 2, rowSpan: 2, shape: 'window' };
  }
  if (item.type === 'video') {
    return { id, kind: 'item', itemId: item.id, colSpan: 4, rowSpan: 2, shape: 'rounded' };
  }
  return { id, kind: 'item', itemId: item.id, colSpan: 2, rowSpan: 2, shape: 'rounded' };
}

/**
 * Automatically translate a desktop's items into a curated, mixed-shape 4-column
 * mobile board (inspired by collage/bento layouts: square photo + circle folder,
 * slim vertical note/status + wide inline music module, photo + oval badge, etc.).
 */
export function buildAutoMobileLayout(
  items: DesktopItem[],
  profile?: UserProfile | null,
  isVisitorMode = false
): MobileLayoutConfig {
  const rootItems = items.filter(
    (it) =>
      it.parentId === null &&
      !it.isTrashed &&
      it.type !== 'sticker' &&
      (!isVisitorMode || it.isPublic)
  );

  const images = rootItems.filter((it) => it.type === 'image');
  const folders = rootItems.filter((it) => it.type === 'folder');
  const musicItems = rootItems.filter(
    (it) => it.type === 'audio' || (it.type === 'widget' && it.widgetType === 'music-player')
  );
  const stickyNotes = rootItems.filter((it) => it.type === 'widget' && it.widgetType === 'sticky-note');
  const texts = rootItems.filter((it) => it.type === 'text');
  const trees = rootItems.filter((it) => it.type === 'widget' && it.widgetType === 'holiday-tree');
  const guestbooks = rootItems.filter((it) => it.type === 'widget' && it.widgetType === 'guestbook');
  const links = rootItems.filter(
    (it) => it.type === 'link' || (it.type === 'widget' && it.widgetType === 'link-board')
  );

  const used = new Set<string>();
  const blocks: MobileLayoutBlock[] = [];
  const pushItem = (
    item: DesktopItem | undefined,
    colSpan: 1 | 2 | 3 | 4,
    rowSpan: 1 | 2 | 3,
    shape: MobileBlockShape,
    tilt?: number
  ) => {
    if (!item || used.has(item.id)) return false;
    used.add(item.id);
    blocks.push({
      id: `auto-${item.id}`,
      kind: 'item',
      itemId: item.id,
      colSpan,
      rowSpan,
      shape,
      ...(tilt ? { tilt } : {}),
    });
    return true;
  };

  // Row 1: Square Image (left 2x2) + Circular Folder (right 2x2)
  if (images[0]) {
    pushItem(images[0], 2, 2, 'rect');
  }
  if (folders[0]) {
    pushItem(folders[0], 2, 2, 'circle');
  }

  // Row 2: Slim 1x2 Status/Note + Wide 3x2 Music Module (if any playable audio exists!)
  const hasAnyAudio = collectPlayableTracks(
    isVisitorMode ? items.filter((i) => !i.isTrashed && i.isPublic) : items
  ).length > 0;

  if (hasAnyAudio || musicItems.length > 0) {
    // Pair a compact 1x2 vertical block next to a 3x2 music deck
    const leftSide = stickyNotes[0] ?? links[0] ?? texts[0];
    if (leftSide && !used.has(leftSide.id)) {
      pushItem(leftSide, 1, 2, 'rect');
    } else if (profile?.bio) {
      blocks.push({
        id: 'auto-status',
        kind: 'status',
        colSpan: 1,
        rowSpan: 2,
        shape: 'rect',
        caption: profile.bio.slice(0, 90),
      });
    }
    if (musicItems[0]) {
      pushItem(musicItems[0], blocks[blocks.length - 1]?.colSpan === 1 ? 3 : 4, 2, 'window');
    } else {
      blocks.push({
        id: 'auto-music-deck',
        kind: 'music-deck',
        colSpan: blocks[blocks.length - 1]?.colSpan === 1 ? 3 : 4,
        rowSpan: 2,
        shape: 'window',
      });
    }
  }

  // Row 3: Second Image (2x2) + Oval Folder / Holiday Tree / Widget (2x2)
  if (images[1]) {
    pushItem(images[1], 2, 2, 'rect');
  }
  if (trees[0]) {
    pushItem(trees[0], 2, 2, 'window');
  } else if (folders[1]) {
    pushItem(folders[1], 2, 2, 'oval');
  } else if (images[2]) {
    pushItem(images[2], 2, 2, 'oval');
  }

  // Guestbook as an inviting interactive banner
  if (guestbooks[0]) {
    pushItem(guestbooks[0], 4, 2, 'window');
  }

  // Remaining root items filled cleanly with balanced spans
  let extraIdx = 0;
  for (const item of rootItems) {
    if (used.has(item.id)) continue;
    if (blocks.length >= 24) break;
    used.add(item.id);
    blocks.push(defaultBlockForItem(item, extraIdx++));
  }

  // Translate desktop stickers onto the mobile freeform sticker overlay layer!
  const desktopStickers = items
    .filter((it) => it.type === 'sticker' && !it.isTrashed && (!isVisitorMode || it.isPublic))
    .slice(0, 6);

  const stickers: MobileStickerOverlay[] = [];
  desktopStickers.forEach((st, idx) => {
    let src = '';
    if (st.r2Key) {
      src = `/api/files/${encodeURIComponent(st.r2Key)}`;
    } else if (st.customIcon?.startsWith('builtin:')) {
      src = st.customIcon;
    } else if (st.customIcon?.startsWith('/api/sticker-book/')) {
      src = st.customIcon;
    }
    if (!src) return;
    // Tuck auto-translated stickers around edges so they decorate without blocking content
    const edgePositions: ReadonlyArray<[number, number, number]> = [
      [88, 10, 10],
      [10, 42, -12],
      [90, 56, 8],
      [12, 80, -8],
      [86, 88, 12],
      [50, 6, -6],
    ];
    const [x, y, rot] = edgePositions[idx % edgePositions.length];
    stickers.push({
      id: `auto-st-${st.id}`,
      src,
      x,
      y,
      size: Math.min(72, Math.max(44, Math.round((st.stickerConfig?.width ?? 64) * 0.65))),
      rotation: st.stickerConfig?.rotation ?? rot,
    });
  });

  return {
    customized: false,
    themeStyle: 'inherit',
    gap: 'normal',
    blocks: assignBlockCoordinates(blocks),
    ...(stickers.length > 0 ? { stickers } : {}),
  };
}

/** Clamp grid coordinates & spans inside the 4-column board. */
export function clampBlockRect(
  col: number,
  row: number,
  colSpan: number,
  rowSpan: number
): { col: number; row: number; colSpan: 1 | 2 | 3 | 4; rowSpan: 1 | 2 | 3 | 4 } {
  const cs = Math.max(1, Math.min(MOBILE_GRID_COLS, Math.round(colSpan))) as 1 | 2 | 3 | 4;
  const rs = Math.max(1, Math.min(4, Math.round(rowSpan))) as 1 | 2 | 3 | 4;
  const maxCol = MOBILE_GRID_COLS - cs + 1;
  const c = Math.max(1, Math.min(maxCol, Math.round(col)));
  const r = Math.max(1, Math.min(MOBILE_MAX_ROWS, Math.round(row)));
  return { col: c, row: r, colSpan: cs, rowSpan: rs };
}

/** True when two placed rectangles share at least one grid cell. */
export function blocksOverlap(
  a: { col: number; row: number; colSpan: number; rowSpan: number },
  b: { col: number; row: number; colSpan: number; rowSpan: number }
): boolean {
  return (
    a.col < b.col + b.colSpan &&
    a.col + a.colSpan > b.col &&
    a.row < b.row + b.rowSpan &&
    a.row + a.rowSpan > b.row
  );
}

/** Find the first non-overlapping (col, row) slot for a given span starting at `startRow`. */
export function findOpenSlot(
  placed: ReadonlyArray<{ col: number; row: number; colSpan: number; rowSpan: number }>,
  colSpan: number,
  rowSpan: number,
  startRow = 1
): { col: number; row: number } {
  const cs = Math.max(1, Math.min(MOBILE_GRID_COLS, Math.round(colSpan)));
  const rs = Math.max(1, Math.min(4, Math.round(rowSpan)));
  const maxCol = MOBILE_GRID_COLS - cs + 1;
  for (let r = Math.max(1, startRow); r <= MOBILE_MAX_ROWS; r++) {
    for (let c = 1; c <= maxCol; c++) {
      const candidate = { col: c, row: r, colSpan: cs, rowSpan: rs };
      if (!placed.some((p) => blocksOverlap(p, candidate))) {
        return { col: c, row: r };
      }
    }
  }
  return { col: 1, row: MOBILE_MAX_ROWS };
}

/**
 * Guarantee every block has valid explicit (col, row) coordinates while preserving
 * user-placed coordinates (including intentional empty whitespace!).
 */
export function assignBlockCoordinates(blocks: ReadonlyArray<MobileLayoutBlock>): PlacedMobileBlock[] {
  const placed: PlacedMobileBlock[] = [];
  const unplaced: MobileLayoutBlock[] = [];

  for (const b of blocks) {
    if (typeof b.col === 'number' && typeof b.row === 'number' && Number.isFinite(b.col) && Number.isFinite(b.row)) {
      const rect = clampBlockRect(b.col, b.row, b.colSpan, b.rowSpan);
      placed.push({ ...b, ...rect });
    } else {
      unplaced.push(b);
    }
  }

  for (const b of unplaced) {
    const slot = findOpenSlot(placed, b.colSpan, b.rowSpan, 1);
    const rect = clampBlockRect(slot.col, slot.row, b.colSpan, b.rowSpan);
    placed.push({ ...b, ...rect });
  }

  // Keep original block order in the returned array
  const byId = new Map(placed.map((p) => [p.id, p]));
  return blocks.map((b) => byId.get(b.id)!);
}

/**
 * Resolve collisions after moving/inserting an anchor block at its exact chosen (col, row).
 * Only blocks overlapping the anchor (or cascading downwards) are nudged down; untouched
 * blocks stay exactly where the user put them.
 */
function resolveCollisionsFromAnchor(
  blocks: PlacedMobileBlock[],
  anchorId: string
): PlacedMobileBlock[] {
  const next = blocks.map((b) => ({ ...b }));
  const queue: string[] = [anchorId];
  let safety = 0;

  while (queue.length > 0 && safety < 200) {
    safety++;
    const curId = queue.shift()!;
    const cur = next.find((b) => b.id === curId);
    if (!cur) continue;

    for (const other of next) {
      if (other.id === cur.id) continue;
      if (blocksOverlap(cur, other)) {
        const pushedRow = Math.min(MOBILE_MAX_ROWS, cur.row + cur.rowSpan);
        if (other.row !== pushedRow) {
          other.row = pushedRow;
          queue.push(other.id);
        }
      }
    }
  }

  return next;
}

/** Move and/or resize a single block to an exact (col, row) cell. */
export function placeBlockAt(
  blocks: ReadonlyArray<MobileLayoutBlock>,
  blockId: string,
  targetCol: number,
  targetRow: number,
  targetColSpan?: 1 | 2 | 3 | 4,
  targetRowSpan?: 1 | 2 | 3 | 4
): PlacedMobileBlock[] {
  const placed = assignBlockCoordinates(blocks);
  const updated = placed.map((b) => {
    if (b.id !== blockId) return b;
    const rect = clampBlockRect(
      targetCol,
      targetRow,
      targetColSpan ?? b.colSpan,
      targetRowSpan ?? b.rowSpan
    );
    return { ...b, ...rect };
  });
  return resolveCollisionsFromAnchor(updated, blockId);
}

/** Insert a brand-new block at an explicit (col, row) or the first free slot. */
export function insertBlockAt(
  blocks: ReadonlyArray<MobileLayoutBlock>,
  newBlock: MobileLayoutBlock,
  targetCol?: number,
  targetRow?: number
): PlacedMobileBlock[] {
  const placed = assignBlockCoordinates(blocks);
  const pos =
    typeof targetCol === 'number' && typeof targetRow === 'number'
      ? { col: targetCol, row: targetRow }
      : findOpenSlot(placed, newBlock.colSpan, newBlock.rowSpan, 1);
  const rect = clampBlockRect(pos.col, pos.row, newBlock.colSpan, newBlock.rowSpan);
  const withNew: PlacedMobileBlock[] = [...placed, { ...newBlock, ...rect }];
  return resolveCollisionsFromAnchor(withNew, newBlock.id);
}

/** Total rows to display on the mobile grid (leaves open drop rows in Edit Mode). */
export function computeBoardRows(
  blocks: ReadonlyArray<MobileLayoutBlock>,
  editMode: boolean
): number {
  const placed = assignBlockCoordinates(blocks);
  let maxEnd = 0;
  for (const b of placed) {
    const end = b.row + b.rowSpan - 1;
    if (end > maxEnd) maxEnd = end;
  }
  if (editMode) {
    return Math.min(MOBILE_MAX_ROWS, Math.max(7, maxEnd + 3));
  }
  return Math.max(1, maxEnd);
}

/** Map a viewport pointer coordinate onto a clamped (col, row) cell inside the grid container. */
export function pointerToGridCell(
  clientX: number,
  clientY: number,
  gridRect: { left: number; top: number; width: number },
  gapPx: number,
  colSpan: number,
  rowSpan: number,
  maxRow = MOBILE_MAX_ROWS,
  offsetX = 0,
  offsetY = 0
): { col: number; row: number } {
  const cellWidth = (gridRect.width - gapPx * (MOBILE_GRID_COLS - 1)) / MOBILE_GRID_COLS;
  const step = Math.max(12, cellWidth + gapPx);
  const relX = clientX - gridRect.left - offsetX;
  const relY = clientY - gridRect.top - offsetY;

  // Snap based on the block's top-left corner (rounded to nearest cell when dragging a block with offset,
  // or floored to the exact hovered cell when dropping from Files palette with offset 0)
  const rawCol = offsetX !== 0 ? Math.round(relX / step) + 1 : Math.floor(relX / step) + 1;
  const rawRow = offsetY !== 0 ? Math.round(relY / step) + 1 : Math.floor(relY / step) + 1;
  const clamped = clampBlockRect(rawCol, Math.min(maxRow, Math.max(1, rawRow)), colSpan, rowSpan);
  return { col: clamped.col, row: clamped.row };
}

export const MOBILE_FILTER_OPTIONS: ReadonlyArray<{ id: MobileImageFilter; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'crt', label: 'CRT' },
  { id: 'film', label: 'Film' },
  { id: 'bw', label: 'B&W' },
  { id: 'dreamy', label: 'Dreamy' },
];

export const MOBILE_SHADOW_OPTIONS: ReadonlyArray<{ id: MobileShadowStyle; label: string }> = [
  { id: 'default', label: 'Auto' },
  { id: 'none', label: 'Flat' },
  { id: 'hard', label: 'Pixel' },
  { id: 'soft', label: 'Soft' },
  { id: 'glow', label: 'Glow' },
];

export const MOBILE_FONT_OPTIONS: ReadonlyArray<{ id: MobileFontPreset; label: string }> = [
  { id: 'system', label: 'Clean' },
  { id: 'retro', label: 'Retro' },
  { id: 'mono', label: 'Mono' },
  { id: 'serif', label: 'Serif' },
  { id: 'rounded', label: 'Soft' },
];

/**
 * Convert a user-pasted Spotify, YouTube, or SoundCloud link into an allowlisted
 * official HTTPS iframe embed URL (returns null for unsupported/unsafe URLs).
 */
export function parseMobileEmbedUrl(rawInput: string): {
  embedUrl: string;
  provider: 'spotify' | 'youtube' | 'soundcloud';
} | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');

  // Spotify tracks / albums / playlists / episodes
  if (host === 'open.spotify.com') {
    const cleanPath = url.pathname.replace(/^\/intl-[a-z-]+/i, '');
    const m = cleanPath.match(/^\/(?:embed\/)?(track|album|playlist|episode|artist)\/([A-Za-z0-9]{10,40})/);
    if (m) {
      return {
        provider: 'spotify',
        embedUrl: `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=generator`,
      };
    }
    return null;
  }

  // YouTube (youtube.com/watch?v=, youtu.be/, youtube.com/shorts/, youtube-nocookie.com/embed/)
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com' || host === 'youtu.be') {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = url.pathname.slice(1).split('/')[0] || '';
    } else if (url.pathname.startsWith('/watch')) {
      videoId = url.searchParams.get('v') || '';
    } else {
      const m = url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{6,20})/);
      if (m) videoId = m[1];
    }
    if (/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
      return {
        provider: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
      };
    }
    return null;
  }

  // SoundCloud
  if (host === 'w.soundcloud.com' && url.pathname.startsWith('/player/')) {
    return { provider: 'soundcloud', embedUrl: url.toString() };
  }
  if (host === 'soundcloud.com' || host === 'm.soundcloud.com') {
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length >= 2) {
      const canonical = `https://soundcloud.com/${parts.join('/')}`;
      return {
        provider: 'soundcloud',
        embedUrl: `https://w.soundcloud.com/player/?url=${encodeURIComponent(canonical)}&color=%23111827&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false`,
      };
    }
  }

  return null;
}

/** Create a reusable style preset from any block's current visual settings. */
export function createPresetFromBlock(
  name: string,
  block: MobileLayoutBlock,
  id = `preset-${Date.now()}`
): MobileBlockPreset {
  const cleanName = name.trim().slice(0, 40) || 'Custom Preset';
  return {
    id,
    name: cleanName,
    shape: block.shape,
    frameStyle: block.frameStyle || 'inherit',
    ...(block.tilt ? { tilt: block.tilt } : {}),
    ...(block.bgColor ? { bgColor: block.bgColor } : {}),
    ...(block.textColor ? { textColor: block.textColor } : {}),
    ...(block.borderColor ? { borderColor: block.borderColor } : {}),
    ...(block.accentColor ? { accentColor: block.accentColor } : {}),
    ...(block.objectFit ? { objectFit: block.objectFit } : {}),
    ...(block.imageFilter && block.imageFilter !== 'none' ? { imageFilter: block.imageFilter } : {}),
    ...(block.shadowStyle && block.shadowStyle !== 'default' ? { shadowStyle: block.shadowStyle } : {}),
    ...(block.fontFamily ? { fontFamily: block.fontFamily } : {}),
    ...(block.textAlign ? { textAlign: block.textAlign } : {}),
    ...(typeof block.autoPlay === 'boolean' ? { autoPlay: block.autoPlay } : {}),
  };
}

/** Apply a saved preset's shape, frameStyle, tilt, colors, and filters onto a block. */
export function applyPresetToBlock<T extends MobileLayoutBlock>(
  block: T,
  preset: MobileBlockPreset
): T {
  const next: T = { ...block };
  if (preset.shape) next.shape = preset.shape;
  next.frameStyle = preset.frameStyle ?? 'inherit';
  const optFields = [
    'tilt',
    'bgColor',
    'textColor',
    'borderColor',
    'accentColor',
    'objectFit',
    'imageFilter',
    'shadowStyle',
    'fontFamily',
    'textAlign',
    'autoPlay',
  ] as const;
  for (const key of optFields) {
    if (preset[key] !== undefined) {
      (next as Record<string, unknown>)[key] = preset[key];
    } else {
      delete (next as Record<string, unknown>)[key];
    }
  }
  return next;
}

/**
 * Resolve the active MobileLayoutConfig for rendering:
 * - Uses saved `profile.mobileLayout` when `customized === true`, filtering out any
 *   item blocks that were deleted, trashed, or are private in visitor mode.
 * - Falls back to `buildAutoMobileLayout` when not customized yet.
 */
export function resolveMobileLayout(
  profile: UserProfile | null | undefined,
  items: DesktopItem[],
  isVisitorMode = false
): MobileLayoutConfig {
  const saved = profile?.mobileLayout;
  if (!saved || !saved.customized) {
    const auto = buildAutoMobileLayout(items, profile, isVisitorMode);
    return {
      ...auto,
      ...(saved?.presets?.length ? { presets: saved.presets } : {}),
      ...(saved?.defaultPresetId ? { defaultPresetId: saved.defaultPresetId } : {}),
    };
  }

  const itemById = new Map<string, DesktopItem>();
  for (const item of items) {
    if (item.isTrashed) continue;
    if (isVisitorMode && !item.isPublic) continue;
    itemById.set(item.id, item);
  }

  const filtered = (saved.blocks ?? []).filter((b) => {
    if (b.kind !== 'item') return true;
    return Boolean(b.itemId && itemById.has(b.itemId));
  });

  return {
    customized: true,
    themeStyle: saved.themeStyle || 'inherit',
    gap: saved.gap || 'normal',
    blocks: assignBlockCoordinates(filtered),
    stickers: saved.stickers ?? [],
    ...(saved.presets?.length ? { presets: saved.presets } : {}),
    ...(saved.defaultPresetId ? { defaultPresetId: saved.defaultPresetId } : {}),
  };
}
