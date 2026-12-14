/**
 * Pure layout & translation helpers for EternalOS's mobile-first 4-column modular board.
 *
 * Translates any user's desktop items automatically into a mixed-shape bento/scrapbook
 * board when they haven't customized their mobile layout yet, and resolves + prunes
 * customized layouts safely for both owner and visitor views.
 */

import type {
  DesktopItem,
  MobileBlockShape,
  MobileBlockStyle,
  MobileLayoutBlock,
  MobileLayoutConfig,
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

export const MOBILE_SIZE_PRESETS: ReadonlyArray<{
  label: string;
  colSpan: 1 | 2 | 3 | 4;
  rowSpan: 1 | 2 | 3;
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
    blocks,
    ...(stickers.length > 0 ? { stickers } : {}),
  };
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
    return buildAutoMobileLayout(items, profile, isVisitorMode);
  }

  const itemById = new Map<string, DesktopItem>();
  for (const item of items) {
    if (item.isTrashed) continue;
    if (isVisitorMode && !item.isPublic) continue;
    itemById.set(item.id, item);
  }

  const blocks = (saved.blocks ?? []).filter((b) => {
    if (b.kind !== 'item') return true;
    return Boolean(b.itemId && itemById.has(b.itemId));
  });

  return {
    customized: true,
    themeStyle: saved.themeStyle || 'inherit',
    gap: saved.gap || 'normal',
    blocks,
    stickers: saved.stickers ?? [],
  };
}
