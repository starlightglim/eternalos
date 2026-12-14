/**
 * MobileBoard — Full-bleed, clutter-free 4-column modular canvas for phones
 * and the Desktop Mobile Layout Studio phone preview.
 *
 * Features direct on-canvas drag-to-place onto explicit (col, row) grid cells,
 * live corner-handle resizing, drag-and-drop directly from Files / Modules / Stickers
 * (and native OS file drops), freeform sticker overlays, and zero heavy header/footer bars.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type {
  DesktopItem,
  MobileBlockPreset,
  MobileLayoutBlock,
  MobileLayoutConfig,
  MobileStickerOverlay,
  UserProfile,
} from '../../types';
import { useAuthStore } from '../../stores/authStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { useAppearanceStore, profileHasAppearance } from '../../stores/appearanceStore';
import { useSocialStore } from '../../stores/socialStore';
import { useFileTokenVersion } from '../../hooks/useFileToken';
import {
  getWallpaperUrl,
  isApiConfigured,
  updateProfile,
  uploadFile,
  uploadWallpaper,
} from '../../services/api';
import { defaultNextNewYearMs } from '../../services/holidayTree';
import { fetchRandomPublicRoom } from '../../services/visitor';
import { openExternalUrl } from '../../utils/safeUrl';
import { setPendingRice } from '../../estheme/pendingRice';
import { getTextFileContentType } from '../../types';
import type { ThemePreset } from '../../utils/onboardingPresets';
import { EffectsOverlay } from '../../effects/EffectsOverlay';
import { RoomSoundtrackPill } from '../menubar/RoomSoundtrackPill';
import {
  applyPresetToBlock,
  assignBlockCoordinates,
  buildAutoMobileLayout,
  clampBlockRect,
  collectPlayableTracks,
  computeBoardRows,
  createPresetFromBlock,
  defaultBlockForItem,
  insertBlockAt,
  MOBILE_GRID_COLS,
  placeBlockAt,
  pointerToGridCell,
  resolveMobileLayout,
  resolveMobileStickerSrc,
  type PlacedMobileBlock,
} from './mobileLayout';
import {
  subscribePaletteDrag,
  type ActivePaletteDrag,
  type MobilePaletteDragPayload,
} from './mobileDragState';
import {
  IconAi,
  IconBazaar,
  IconChat,
  IconCopy,
  IconEdit,
  IconFolder,
  IconMore,
  IconProfile,
  IconShareCard,
  IconShuffle,
  IconSliders,
  IconSticker,
  IconTrash,
  IconUndo,
} from './MobileIcons';
import { MobileBoardBlock } from './MobileBoardBlock';
import { MobileFilesPalette } from './MobileFilesPalette';
import { MobileLightbox } from './MobileLightbox';
import { MobileFolderSheet } from './MobileFolderSheet';
import { MobileViewerSheet, type MobileSheetTarget } from './MobileViewerSheet';
import { MobileAllFilesSheet } from './MobileAllFilesSheet';
import { MobileBlockEditorSheet } from './MobileBlockEditorSheet';
import { MobileStyleSheet } from './MobileStyleSheet';
import { MobileOnboardingWizard } from './MobileOnboardingWizard';
import { MobileStoryCardModal } from './MobileStoryCardModal';
import styles from './MobileBoard.module.css';

export interface MobileBoardProps {
  isVisitorMode?: boolean;
  visitorItems?: DesktopItem[];
  visitorProfile?: UserProfile;
  username?: string;
  ownerUid?: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** True when mounted inside Desktop's Mobile Layout Studio phone frame */
  embeddedPreview?: boolean;
  /** Optional initial Edit Mode state (e.g. true inside Desktop Studio) */
  initialEditMode?: boolean;
  /** Callback ref registered by Desktop Studio so clicking items in its left sidebar inserts them cleanly */
  onRegisterBoardActions?: (actions: {
    placePayload: (payload: MobilePaletteDragPayload, cell?: { col: number; row: number }) => Promise<void>;
    uploadFiles: (files: FileList, cell?: { col: number; row: number }) => Promise<void>;
    setDefaultPreset: (presetId: string | undefined) => void;
  } | null) => void;
}

const GAP_PX: Record<'tight' | 'normal' | 'airy', number> = {
  tight: 6,
  normal: 10,
  airy: 15,
};

interface ActiveBlockDrag {
  blockId: string;
  colSpan: 1 | 2 | 3 | 4;
  rowSpan: 1 | 2 | 3 | 4;
  dx: number;
  dy: number;
  targetCol: number;
  targetRow: number;
}

interface ActiveBlockResize {
  blockId: string;
  col: number;
  row: number;
  colSpan: 1 | 2 | 3 | 4;
  rowSpan: 1 | 2 | 3 | 4;
}

export function MobileBoard({
  isVisitorMode = false,
  visitorItems,
  visitorProfile,
  username,
  ownerUid,
  loading: loadingProp,
  error,
  onRetry,
  embeddedPreview = false,
  initialEditMode = false,
  onRegisterBoardActions,
}: MobileBoardProps) {
  const storeItems = useDesktopStore((s) => s.items);
  const storeLoading = useDesktopStore((s) => s.loading);
  const addItem = useDesktopStore((s) => s.addItem);
  const updateItem = useDesktopStore((s) => s.updateItem);
  const authProfile = useAuthStore((s) => s.profile);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const appearance = useAppearanceStore((s) => s.appearance);
  const updateAppearance = useAppearanceStore((s) => s.updateAppearance);
  const saveAppearance = useAppearanceStore((s) => s.saveAppearance);
  const socialUnread = useSocialStore((s) => s.totalUnread);
  const refreshSocialOverview = useSocialStore((s) => s.refreshOverview);
  const navigate = useNavigate();
  useFileTokenVersion();

  const items = isVisitorMode && visitorItems ? visitorItems : storeItems;
  const loading = loadingProp ?? (!isVisitorMode && storeLoading);
  const activeProfile = isVisitorMode ? visitorProfile : authProfile;
  const displayUsername = username || activeProfile?.username || user?.username || 'eternalos';

  useEffect(() => {
    if (isVisitorMode || embeddedPreview || !user) return;
    void refreshSocialOverview();
    const timer = window.setInterval(() => {
      void refreshSocialOverview();
    }, 25_000);
    return () => window.clearInterval(timer);
  }, [isVisitorMode, embeddedPreview, user, refreshSocialOverview]);

  // Mobile-first onboarding (only on real phone owner mode)
  const dismissKey = activeProfile?.uid ? `eternalos-quickstart-dismissed:${activeProfile.uid}` : null;
  const [onboardDismissed, setOnboardDismissed] = useState(false);
  const wasDismissedLocally = useMemo(() => {
    if (!dismissKey) return false;
    try {
      return localStorage.getItem(dismissKey) === '1';
    } catch {
      return false;
    }
  }, [dismissKey]);
  const showMobileOnboarding =
    !embeddedPreview &&
    !isVisitorMode &&
    !loading &&
    !onboardDismissed &&
    !wasDismissedLocally &&
    Boolean(activeProfile?.isNewUser);

  // Interaction & overlay states
  const [editMode, setEditMode] = useState(initialEditMode && !isVisitorMode);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [blockEditorOpen, setBlockEditorOpen] = useState(false);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [targetCell, setTargetCell] = useState<{ col: number; row: number } | null>(null);
  const [showFilesTray, setShowFilesTray] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [openFolder, setOpenFolder] = useState<DesktopItem | null>(null);
  const [lightboxState, setLightboxState] = useState<{ images: DesktopItem[]; index: number } | null>(null);
  const [viewerSheet, setViewerSheet] = useState<MobileSheetTarget | null>(null);
  const [showAllFiles, setShowAllFiles] = useState(false);
  const [showStyleSheet, setShowStyleSheet] = useState(false);
  const [showStoryCard, setShowStoryCard] = useState(false);
  const [stealingVibe, setStealingVibe] = useState(false);
  const [hoppingRandom, setHoppingRandom] = useState(false);
  const [undoStack, setUndoStack] = useState<MobileLayoutConfig[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Direct manipulation states
  const [blockDrag, setBlockDrag] = useState<ActiveBlockDrag | null>(null);
  const [blockResize, setBlockResize] = useState<ActiveBlockResize | null>(null);
  const [paletteDrag, setPaletteDrag] = useState<ActivePaletteDrag | null>(null);
  const [paletteDropPreview, setPaletteDropPreview] = useState<
    | { kind: 'sticker'; x: number; y: number; anchorRow: number; previewUrl: string }
    | { kind: 'block'; col: number; row: number; colSpan: 1 | 2 | 3 | 4; rowSpan: 1 | 2 | 3 | 4; label: string }
    | null
  >(null);
  const [nativeDropCell, setNativeDropCell] = useState<{ col: number; row: number } | null>(null);

  const boardRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [cellSizePx, setCellSizePx] = useState(82);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  }, []);

  // Resolve active modular board layout (every block guaranteed explicit col/row!)
  const layout = useMemo<MobileLayoutConfig>(
    () => resolveMobileLayout(activeProfile, items, isVisitorMode),
    [activeProfile, items, isVisitorMode]
  );

  const placedBlocks = useMemo<PlacedMobileBlock[]>(
    () => assignBlockCoordinates(layout.blocks),
    [layout.blocks]
  );

  const gapMode = layout.gap || 'normal';
  const gapPx = GAP_PX[gapMode];
  const totalRows = useMemo(
    () => computeBoardRows(placedBlocks, editMode),
    [placedBlocks, editMode]
  );

  // Keep square cell size synced to exact measured grid width
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 40) {
        const next = Math.max(48, Math.floor((w - gapPx * (MOBILE_GRID_COLS - 1)) / MOBILE_GRID_COLS));
        setCellSizePx(next);
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [gapPx, placedBlocks.length, editMode]);

  const itemById = useMemo(() => {
    const map = new Map<string, DesktopItem>();
    for (const it of items) {
      if (!it.isTrashed && (!isVisitorMode || it.isPublic)) {
        map.set(it.id, it);
      }
    }
    return map;
  }, [items, isVisitorMode]);

  const playableTracks = useMemo(
    () => collectPlayableTracks(isVisitorMode ? items.filter((i) => !i.isTrashed && i.isPublic) : items),
    [items, isVisitorMode]
  );

  const pinnedItemIds = useMemo(() => {
    const set = new Set<string>();
    for (const b of placedBlocks) {
      if (b.kind === 'item' && b.itemId) set.add(b.itemId);
    }
    return set;
  }, [placedBlocks]);

  const boardImages = useMemo(
    () =>
      placedBlocks
        .map((b) => (b.kind === 'item' && b.itemId ? itemById.get(b.itemId) : undefined))
        .filter((it): it is DesktopItem => Boolean(it && it.type === 'image' && it.r2Key)),
    [placedBlocks, itemById]
  );

  // Debounced server persistence for mobileLayout edits — flushes cleanly on unmount & Done!
  const saveTimerRef = useRef<number | null>(null);
  const pendingLayoutRef = useRef<{ hasPending: boolean; value: MobileLayoutConfig | null }>({
    hasPending: false,
    value: null,
  });

  const flushMobileLayout = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (!pendingLayoutRef.current.hasPending || !isApiConfigured || isVisitorMode) return;
    const payload = pendingLayoutRef.current.value;
    pendingLayoutRef.current = { hasPending: false, value: null };
    void updateProfile({ mobileLayout: payload }).catch((err) => {
      console.error('Failed to save mobileLayout:', err);
    });
  }, [isVisitorMode]);

  const commitMobileLayout = useCallback(
    (nextLayout: MobileLayoutConfig | null) => {
      if (isVisitorMode) return;
      const curProfile = useAuthStore.getState().profile;
      if (curProfile) {
        const updated = { ...curProfile };
        if (nextLayout === null) {
          delete updated.mobileLayout;
        } else {
          updated.mobileLayout = nextLayout;
        }
        useAuthStore.setState({ profile: updated });
      }
      if (!isApiConfigured) return;
      pendingLayoutRef.current = { hasPending: true, value: nextLayout };
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        flushMobileLayout();
      }, 280);
    },
    [isVisitorMode, flushMobileLayout]
  );

  useEffect(() => {
    return () => {
      flushMobileLayout();
    };
  }, [flushMobileLayout]);

  /** Materialize current layout as `customized: true` with explicit coordinates before mutating. */
  const mutateLayout = useCallback(
    (
      updater: (cur: MobileLayoutConfig) => MobileLayoutConfig,
      options?: { skipUndo?: boolean }
    ) => {
      const base: MobileLayoutConfig = layout.customized
        ? { ...layout, blocks: assignBlockCoordinates(layout.blocks) }
        : {
            ...buildAutoMobileLayout(items, activeProfile, false),
            customized: true,
            ...(layout.presets?.length ? { presets: layout.presets } : {}),
            ...(layout.defaultPresetId ? { defaultPresetId: layout.defaultPresetId } : {}),
          };
      if (!options?.skipUndo) {
        const snapshot: MobileLayoutConfig = {
          ...base,
          blocks: base.blocks.map((b) => ({ ...b })),
          stickers: (base.stickers ?? []).map((s) => ({ ...s })),
          ...(base.presets ? { presets: base.presets.map((p) => ({ ...p })) } : {}),
        };
        setUndoStack((prev) => [...prev.slice(-24), snapshot]);
      }
      const next = updater({
        ...base,
        customized: true,
        blocks: [...base.blocks],
        stickers: [...(base.stickers ?? [])],
        ...(base.presets ? { presets: [...base.presets] } : {}),
      });
      commitMobileLayout(next);
    },
    [layout, items, activeProfile, commitMobileLayout]
  );

  const handleUndo = useCallback(() => {
    if (isVisitorMode) return;
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      commitMobileLayout(previous);
      showToast('Undid layout change');
      return prev.slice(0, -1);
    });
  }, [isVisitorMode, commitMobileLayout, showToast]);

  // Keyboard Cmd/Ctrl+Z undo in Edit Mode
  useEffect(() => {
    if (!editMode || isVisitorMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (undoStack.length > 0) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editMode, isVisitorMode, undoStack.length, handleUndo]);

  const savedPresets = useMemo<MobileBlockPreset[]>(
    () => layout.presets ?? [],
    [layout.presets]
  );

  const activeDefaultPreset = useMemo<MobileBlockPreset | undefined>(
    () =>
      layout.defaultPresetId
        ? savedPresets.find((p) => p.id === layout.defaultPresetId)
        : undefined,
    [layout.defaultPresetId, savedPresets]
  );

  const withDefaultPreset = useCallback(
    (block: MobileLayoutBlock): MobileLayoutBlock =>
      activeDefaultPreset ? applyPresetToBlock(block, activeDefaultPreset) : block,
    [activeDefaultPreset]
  );

  const handleSetDefaultPreset = useCallback(
    (presetId: string | undefined) => {
      mutateLayout((cur) => {
        const next = { ...cur };
        if (presetId) {
          next.defaultPresetId = presetId;
        } else {
          delete next.defaultPresetId;
        }
        return next;
      });
      if (presetId) {
        const found = savedPresets.find((p) => p.id === presetId);
        if (found) showToast(`New items will use "${found.name}"`);
      } else {
        showToast('New items set to Auto style');
      }
    },
    [mutateLayout, savedPresets, showToast]
  );

  const handleSaveBlockPreset = useCallback(
    (name: string, block: MobileLayoutBlock, setAsDefault: boolean) => {
      const created = createPresetFromBlock(name, block);
      mutateLayout((cur) => {
        const nextPresets = [...(cur.presets ?? []).slice(0, 15), created];
        return {
          ...cur,
          presets: nextPresets,
          ...(setAsDefault ? { defaultPresetId: created.id } : {}),
        };
      });
      showToast(
        setAsDefault
          ? `Saved "${created.name}" & set as default for new items`
          : `Saved preset "${created.name}"`
      );
    },
    [mutateLayout, showToast]
  );

  const handleDeleteBlockPreset = useCallback(
    (presetId: string) => {
      mutateLayout((cur) => {
        const nextPresets = (cur.presets ?? []).filter((p) => p.id !== presetId);
        const next = { ...cur, presets: nextPresets };
        if (next.defaultPresetId === presetId) {
          delete next.defaultPresetId;
        }
        return next;
      });
    },
    [mutateLayout]
  );

  // Wallpaper styling matching desktop identically
  const designTokens = appearance.designTokens ?? activeProfile?.designTokens ?? {};
  const wallpaperTileSize = Number(designTokens['desktop.wallpaper.tileSize']) || 0;
  const wallpaperClass = activeProfile?.wallpaper?.startsWith('custom:')
    ? ''
    : `wallpaper-${activeProfile?.wallpaper || 'default'}`;

  const wallpaperStyle = useMemo(() => {
    if (!activeProfile?.wallpaper?.startsWith('custom:')) return undefined;
    const mode = activeProfile.wallpaperMode || 'cover';
    const base = { backgroundImage: `url(${getWallpaperUrl(activeProfile.wallpaper)})` };
    if (mode === 'tile') {
      return {
        ...base,
        backgroundSize: wallpaperTileSize > 0 ? `${wallpaperTileSize}px` : 'auto',
        backgroundRepeat: 'repeat',
        backgroundPosition: 'top left',
      };
    }
    if (mode === 'center') {
      return { ...base, backgroundSize: 'auto', backgroundRepeat: 'no-repeat', backgroundPosition: 'center' };
    }
    return { ...base, backgroundSize: 'cover', backgroundRepeat: 'no-repeat', backgroundPosition: 'center' };
  }, [activeProfile, wallpaperTileSize]);

  // Open any DesktopItem in the rethought mobile UX
  const openDesktopItem = useCallback(
    (item: DesktopItem, folderImages?: DesktopItem[], imageIdx?: number) => {
      if (item.type === 'folder') {
        setOpenFolder(item);
        return;
      }
      if (item.type === 'image' && item.r2Key) {
        if (folderImages && folderImages.length > 0) {
          setLightboxState({ images: folderImages, index: imageIdx ?? 0 });
        } else {
          const idx = boardImages.findIndex((i) => i.id === item.id);
          setLightboxState({
            images: idx >= 0 ? boardImages : [item],
            index: Math.max(0, idx),
          });
        }
        return;
      }
      if (item.type === 'link') {
        if (item.url) openExternalUrl(item.url);
        return;
      }
      const contentType =
        item.type === 'text'
          ? getTextFileContentType(item.name)
          : item.type === 'widget'
            ? 'widget'
            : item.type === 'app'
              ? 'app'
              : item.type === 'cartridge'
                ? 'console-player'
                : item.type === 'video'
                  ? 'video'
                  : item.type === 'audio'
                    ? 'audio'
                    : item.type === 'pdf'
                      ? 'pdf'
                      : 'text';
      setViewerSheet({
        windowId: `mobile-${contentType}-${item.id}`,
        title: item.name,
        contentType,
        contentId:
          item.type === 'cartridge'
            ? item.cartridgeRef?.packId ??
              (item.cartridgeRef?.draftId ? `draft:${item.cartridgeRef.draftId}` : item.id)
            : item.id,
        item,
      });
    },
    [boardImages]
  );

  // Upload a single file to the desktop (defaults public for mobile board drops)
  const handleUploadFileToDesktop = useCallback(
    async (file: File, parentId: string | null = null): Promise<DesktopItem | null> => {
      if (!isApiConfigured) {
        showToast('Uploads require server connection.');
        return null;
      }
      const res = await uploadFile(file, parentId, { x: 0, y: 0 });
      const uploaded = res.item;
      if (uploaded) {
        const canonical = await addItem({ ...uploaded, isPublic: true });
        if (canonical && !canonical.isPublic) {
          await updateItem(canonical.id, { isPublic: true });
        }
        return canonical ?? uploaded;
      }
      return null;
    },
    [addItem, updateItem, showToast]
  );

  // Place ANY dragged or tapped payload (Desktop File, Module, or Sticker) at exact target cell / coords
  const placePayloadAt = useCallback(
    async (
      payload: MobilePaletteDragPayload,
      cell?: { col: number; row: number },
      stickerPos?: { x: number; y: number; anchorRow: number }
    ) => {
      if (isVisitorMode) return;
      const dropCell = cell ?? targetCell ?? undefined;

      if (payload.kind === 'sticker') {
        const newId = `st-${Date.now()}`;
        const x = stickerPos?.x ?? 50;
        const y = stickerPos?.y ?? 25;
        const anchorRow = stickerPos?.anchorRow ?? 1.5;
        mutateLayout((cur) => ({
          ...cur,
          stickers: [
            ...(cur.stickers ?? []),
            { id: newId, src: payload.src, x, y, anchorRow, size: 64, rotation: -6 },
          ],
        }));
        setEditMode(true);
        setTargetCell(null);
        showToast('Sticker placed — drag anywhere!');
        return;
      }

      if (payload.kind === 'item') {
        const existingBlock = placedBlocks.find(
          (b) => b.kind === 'item' && b.itemId === payload.item.id
        );
        if (existingBlock && dropCell) {
          mutateLayout((cur) => ({
            ...cur,
            blocks: placeBlockAt(cur.blocks, existingBlock.id, dropCell.col, dropCell.row),
          }));
          setTargetCell(null);
          showToast(`Moved "${payload.item.name}"`);
          return;
        }
        if (existingBlock) {
          setSelectedBlockId(existingBlock.id);
          setBlockEditorOpen(true);
          showToast(`"${payload.item.name}" is already on your board`);
          return;
        }
        const def = withDefaultPreset(defaultBlockForItem(payload.item, placedBlocks.length));
        mutateLayout((cur) => ({
          ...cur,
          blocks: insertBlockAt(cur.blocks, def, dropCell?.col, dropCell?.row),
        }));
        setTargetCell(null);
        showToast(`Placed "${payload.item.name}"`);
        return;
      }

      if (payload.kind === 'heading') {
        const newId = `heading-${Date.now()}`;
        const newBlock: MobileLayoutBlock = {
          id: newId,
          kind: 'heading',
          colSpan: 4,
          rowSpan: 1,
          shape: 'frameless',
          caption: `@${displayUsername}`,
          fontFamily: 'retro',
          fontSize: 24,
          textAlign: 'center',
        };
        mutateLayout((cur) => ({
          ...cur,
          blocks: insertBlockAt(cur.blocks, newBlock, dropCell?.col, dropCell?.row),
        }));
        setTargetCell(null);
        setSelectedBlockId(newId);
        setBlockEditorOpen(true);
        return;
      }

      if (payload.kind === 'embed') {
        const newId = `embed-${Date.now()}`;
        const newBlock = withDefaultPreset({
          id: newId,
          kind: 'embed',
          colSpan: 4,
          rowSpan: 2,
          shape: 'rounded',
          caption: 'Media Embed',
        });
        mutateLayout((cur) => ({
          ...cur,
          blocks: insertBlockAt(cur.blocks, newBlock, dropCell?.col, dropCell?.row),
        }));
        setTargetCell(null);
        setSelectedBlockId(newId);
        setBlockEditorOpen(true);
        return;
      }

      if (payload.kind === 'music-deck') {
        const newBlock = withDefaultPreset({
          id: `music-${Date.now()}`,
          kind: 'music-deck',
          colSpan: 3,
          rowSpan: 2,
          shape: 'window',
        });
        mutateLayout((cur) => ({
          ...cur,
          blocks: insertBlockAt(cur.blocks, newBlock, dropCell?.col, dropCell?.row),
        }));
        setTargetCell(null);
        showToast('Music deck placed');
        return;
      }

      if (payload.kind === 'status') {
        const newId = `status-${Date.now()}`;
        const newBlock = withDefaultPreset({
          id: newId,
          kind: 'status',
          colSpan: 1,
          rowSpan: 2,
          shape: 'rect',
          caption: `@${displayUsername} ✦`,
        });
        mutateLayout((cur) => ({
          ...cur,
          blocks: insertBlockAt(cur.blocks, newBlock, dropCell?.col, dropCell?.row),
        }));
        setTargetCell(null);
        setSelectedBlockId(newId);
        setBlockEditorOpen(true);
        return;
      }

      const now = Date.now();
      if (payload.kind === 'new-folder') {
        const created = await addItem({
          id: `folder-${now}`,
          type: 'folder',
          name: 'Photos',
          parentId: null,
          position: { x: 0, y: 0 },
          isPublic: true,
          createdAt: now,
          updatedAt: now,
        });
        if (!created) return;
        const newBlock = withDefaultPreset({
          id: `blk-${created.id}`,
          kind: 'item',
          itemId: created.id,
          colSpan: 2,
          rowSpan: 2,
          shape: 'circle',
        });
        mutateLayout((cur) => ({
          ...cur,
          blocks: insertBlockAt(cur.blocks, newBlock, dropCell?.col, dropCell?.row),
        }));
        setTargetCell(null);
        showToast('Folder placed');
        return;
      }

      if (payload.kind === 'new-note') {
        const created = await addItem({
          id: `note-${now}`,
          type: 'widget',
          name: 'Note',
          parentId: null,
          position: { x: 0, y: 0 },
          isPublic: true,
          widgetType: 'sticky-note',
          widgetConfig: { color: '#fff49c', text: 'Tap to write…' },
          createdAt: now,
          updatedAt: now,
        });
        if (!created) return;
        const newBlock = withDefaultPreset({
          id: `blk-${created.id}`,
          kind: 'item',
          itemId: created.id,
          colSpan: 2,
          rowSpan: 2,
          shape: 'rect',
          tilt: -1,
        });
        mutateLayout((cur) => ({
          ...cur,
          blocks: insertBlockAt(cur.blocks, newBlock, dropCell?.col, dropCell?.row),
        }));
        setTargetCell(null);
        showToast('Sticky note placed');
        return;
      }

      if (payload.kind === 'new-link') {
        const created = await addItem({
          id: `link-${now}`,
          type: 'link',
          name: 'My Link',
          url: 'https://eternalos.me',
          parentId: null,
          position: { x: 0, y: 0 },
          isPublic: true,
          createdAt: now,
          updatedAt: now,
        });
        if (!created) return;
        const newBlock = withDefaultPreset({
          id: `blk-${created.id}`,
          kind: 'item',
          itemId: created.id,
          colSpan: 2,
          rowSpan: 1,
          shape: 'rounded',
        });
        mutateLayout((cur) => ({
          ...cur,
          blocks: insertBlockAt(cur.blocks, newBlock, dropCell?.col, dropCell?.row),
        }));
        setTargetCell(null);
        setSelectedBlockId(newBlock.id);
        setBlockEditorOpen(true);
        return;
      }

      if (payload.kind === 'new-tree' || payload.kind === 'new-guestbook') {
        const isTree = payload.kind === 'new-tree';
        const created = await addItem({
          id: `widget-${isTree ? 'holiday-tree' : 'guestbook'}-${now}`,
          type: 'widget',
          name: isTree ? 'Holiday Tree' : 'Guestbook',
          parentId: null,
          position: { x: 0, y: 0 },
          isPublic: true,
          widgetType: isTree ? 'holiday-tree' : 'guestbook',
          widgetConfig: isTree
            ? { treeStyle: 'classic', unlockAt: defaultNextNewYearMs(), ornaments: [] }
            : { entries: [] },
          createdAt: now,
          updatedAt: now,
        });
        if (!created) return;
        const newBlock = withDefaultPreset({
          id: `blk-${created.id}`,
          kind: 'item',
          itemId: created.id,
          colSpan: isTree ? 2 : 4,
          rowSpan: 2,
          shape: 'window',
        });
        mutateLayout((cur) => ({
          ...cur,
          blocks: insertBlockAt(cur.blocks, newBlock, dropCell?.col, dropCell?.row),
        }));
        setTargetCell(null);
        showToast(isTree ? 'Holiday Tree placed' : 'Guestbook placed');
      }
    },
    [isVisitorMode, targetCell, mutateLayout, placedBlocks, displayUsername, addItem, showToast, withDefaultPreset]
  );

  // Upload one or more device files directly into a specific cell (or open slot)
  const handleUploadFilesToBoard = useCallback(
    async (files: FileList, cell?: { col: number; row: number }) => {
      if (isVisitorMode) return;
      const list = Array.from(files).slice(0, 6);
      let curCol = cell?.col;
      let curRow = cell?.row;
      for (const file of list) {
        const created = await handleUploadFileToDesktop(file, null);
        if (!created) continue;
        const def = withDefaultPreset(defaultBlockForItem(created, placedBlocks.length));
        mutateLayout((cur) => ({
          ...cur,
          blocks: insertBlockAt(cur.blocks, def, curCol, curRow),
        }));
        // Subsequent files in a multi-file drop flow cleanly into next open slots
        curCol = undefined;
        curRow = undefined;
      }
      setTargetCell(null);
      if (list.length > 0) {
        showToast(list.length === 1 ? `Added "${list[0].name}"` : `Added ${list.length} files`);
      }
    },
    [isVisitorMode, handleUploadFileToDesktop, placedBlocks.length, mutateLayout, showToast, withDefaultPreset]
  );

  // Register actions for Desktop Studio sidebar
  useEffect(() => {
    if (!onRegisterBoardActions) return;
    if (isVisitorMode) {
      onRegisterBoardActions(null);
      return;
    }
    onRegisterBoardActions({
      placePayload: (payload, cell) => placePayloadAt(payload, cell),
      uploadFiles: (files, cell) => handleUploadFilesToBoard(files, cell),
      setDefaultPreset: (id) => handleSetDefaultPreset(id),
    });
    return () => onRegisterBoardActions(null);
  }, [onRegisterBoardActions, isVisitorMode, placePayloadAt, handleUploadFilesToBoard, handleSetDefaultPreset]);

  // Subscribe to pointer drags from MobileFilesPalette (Desktop Studio sidebar OR Phone tray)
  const placePayloadRef = useRef(placePayloadAt);
  useEffect(() => {
    placePayloadRef.current = placePayloadAt;
  }, [placePayloadAt]);

  useEffect(() => {
    if (isVisitorMode) return;
    return subscribePaletteDrag(
      (drag) => {
        setPaletteDrag(drag);
        if (!drag || !gridRef.current || !boardRef.current) {
          setPaletteDropPreview(null);
          return;
        }
        const bRect = boardRef.current.getBoundingClientRect();
        const inside =
          drag.clientX >= bRect.left - 12 &&
          drag.clientX <= bRect.right + 12 &&
          drag.clientY >= bRect.top - 12 &&
          drag.clientY <= bRect.bottom + 12;
        if (!inside) {
          setPaletteDropPreview(null);
          return;
        }
        if (drag.payload.kind === 'sticker') {
          const gRect = gridRef.current.getBoundingClientRect();
          const rowStep = Math.max(20, cellSizePx + gapPx);
          const anchorRow = Math.max(
            0,
            Math.min(44, Math.round(((drag.clientY - gRect.top) / rowStep) * 100) / 100)
          );
          setPaletteDropPreview({
            kind: 'sticker',
            x: Math.max(4, Math.min(96, ((drag.clientX - bRect.left) / Math.max(1, bRect.width)) * 100)),
            y: Math.max(4, Math.min(96, ((drag.clientY - bRect.top) / Math.max(1, bRect.height)) * 100)),
            anchorRow,
            previewUrl: drag.payload.previewUrl,
          });
          return;
        }
        const gRect = gridRef.current.getBoundingClientRect();
        const cell = pointerToGridCell(
          drag.clientX,
          drag.clientY,
          gRect,
          gapPx,
          drag.payload.colSpan,
          drag.payload.rowSpan,
          totalRows
        );
        setPaletteDropPreview({
          kind: 'block',
          col: cell.col,
          row: cell.row,
          colSpan: drag.payload.colSpan,
          rowSpan: drag.payload.rowSpan,
          label: drag.payload.label,
        });
      },
      (drag) => {
        setPaletteDropPreview(null);
        const gridEl = gridRef.current;
        const boardEl = boardRef.current;
        if (!gridEl || !boardEl) return false;
        const bRect = boardEl.getBoundingClientRect();
        const overBoard =
          drag.clientX >= bRect.left - 12 &&
          drag.clientX <= bRect.right + 12 &&
          drag.clientY >= bRect.top - 12 &&
          drag.clientY <= bRect.bottom + 12;
        if (!overBoard) return false;

        if (drag.payload.kind === 'sticker') {
          const gRect = gridEl.getBoundingClientRect();
          const rowStep = Math.max(20, cellSizePx + gapPx);
          const x = Math.max(
            4,
            Math.min(96, Math.round(((drag.clientX - bRect.left) / Math.max(1, bRect.width)) * 1000) / 10)
          );
          const y = Math.max(
            4,
            Math.min(96, Math.round(((drag.clientY - bRect.top) / Math.max(1, bRect.height)) * 1000) / 10)
          );
          const anchorRow = Math.max(
            0,
            Math.min(44, Math.round(((drag.clientY - gRect.top) / rowStep) * 100) / 100)
          );
          void placePayloadRef.current(drag.payload, undefined, { x, y, anchorRow });
          setShowFilesTray(false);
          return true;
        }

        const gRect = gridEl.getBoundingClientRect();
        const cell = pointerToGridCell(
          drag.clientX,
          drag.clientY,
          gRect,
          gapPx,
          drag.payload.colSpan,
          drag.payload.rowSpan,
          totalRows
        );
        void placePayloadRef.current(drag.payload, cell);
        setShowFilesTray(false);
        return true;
      }
    );
  }, [isVisitorMode, gapPx, totalRows, cellSizePx]);

  // Direct block drag-to-place handler (Edit Mode)
  const handleBlockDragPointerDown = (e: React.PointerEvent, block: PlacedMobileBlock) => {
    if (!editMode) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const pointerId = e.pointerId;
    const blockRect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const grabOffsetX = Math.max(0, startX - blockRect.left);
    const grabOffsetY = Math.max(0, startY - blockRect.top);
    let dragging = false;
    let lastCol = block.col;
    let lastRow = block.row;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!dragging) {
        if (Math.hypot(dx, dy) < 6) return;
        dragging = true;
      }
      ev.preventDefault();
      const gridEl = gridRef.current;
      if (gridEl) {
        const gRect = gridEl.getBoundingClientRect();
        const cell = pointerToGridCell(
          ev.clientX,
          ev.clientY,
          gRect,
          gapPx,
          block.colSpan,
          block.rowSpan,
          totalRows,
          grabOffsetX,
          grabOffsetY
        );
        lastCol = cell.col;
        lastRow = cell.row;
      }
      setBlockDrag({
        blockId: block.id,
        colSpan: block.colSpan,
        rowSpan: block.rowSpan,
        dx,
        dy,
        targetCol: lastCol,
        targetRow: lastRow,
      });
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
      setBlockDrag(null);
      if (dragging) {
        mutateLayout((cur) => ({
          ...cur,
          blocks: placeBlockAt(cur.blocks, block.id, lastCol, lastRow),
        }));
      } else {
        setSelectedStickerId(null);
        setSelectedBlockId(block.id);
      }
    };

    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
      setBlockDrag(null);
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  // Direct bottom-right corner resize handler (Edit Mode)
  const handleBlockResizePointerDown = (e: React.PointerEvent, block: PlacedMobileBlock) => {
    if (!editMode) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    e.preventDefault();

    const pointerId = e.pointerId;
    const step = Math.max(20, cellSizePx + gapPx);
    let nextCs: 1 | 2 | 3 | 4 = block.colSpan;
    let nextRs: 1 | 2 | 3 | 4 = block.rowSpan;

    setBlockResize({
      blockId: block.id,
      col: block.col,
      row: block.row,
      colSpan: block.colSpan,
      rowSpan: block.rowSpan,
    });

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      ev.preventDefault();
      const gridEl = gridRef.current;
      if (!gridEl) return;
      const gRect = gridEl.getBoundingClientRect();
      const blockLeft = gRect.left + (block.col - 1) * step;
      const blockTop = gRect.top + (block.row - 1) * step;
      const maxCols = MOBILE_GRID_COLS - block.col + 1;
      const rawCols = Math.round((ev.clientX - blockLeft + gapPx * 0.5) / step);
      const rawRows = Math.round((ev.clientY - blockTop + gapPx * 0.5) / step);
      nextCs = Math.max(1, Math.min(maxCols, rawCols)) as 1 | 2 | 3 | 4;
      nextRs = Math.max(1, Math.min(4, rawRows)) as 1 | 2 | 3 | 4;
      setBlockResize({
        blockId: block.id,
        col: block.col,
        row: block.row,
        colSpan: nextCs,
        rowSpan: nextRs,
      });
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
      setBlockResize(null);
      mutateLayout((cur) => ({
        ...cur,
        blocks: placeBlockAt(cur.blocks, block.id, block.col, block.row, nextCs, nextRs),
      }));
    };

    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
      setBlockResize(null);
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  // Sticker drag handling in Edit Mode (row-anchored so stickers NEVER jump across Edit / View / Visitor!)
  const dragStickerRef = useRef<{
    id: string;
    moved: boolean;
    undoSaved: boolean;
    startX: number;
    startY: number;
  } | null>(null);

  const handleStickerPointerDown = (e: React.PointerEvent, sticker: MobileStickerOverlay) => {
    if (!editMode) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStickerRef.current = {
      id: sticker.id,
      moved: false,
      undoSaved: false,
      startX: e.clientX,
      startY: e.clientY,
    };
  };

  const handleStickerPointerMove = (e: React.PointerEvent) => {
    const drag = dragStickerRef.current;
    if (!drag || !boardRef.current || !gridRef.current) return;
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 4) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    const rect = boardRef.current.getBoundingClientRect();
    const gRect = gridRef.current.getBoundingClientRect();
    const rowStep = Math.max(20, cellSizePx + gapPx);
    const x = Math.max(2, Math.min(98, Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 1000) / 10));
    const y = Math.max(2, Math.min(98, Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * 1000) / 10));
    const anchorRow = Math.max(
      0,
      Math.min(44, Math.round(((e.clientY - gRect.top) / rowStep) * 100) / 100)
    );
    const shouldPushUndo = !drag.undoSaved;
    drag.undoSaved = true;
    mutateLayout(
      (cur) => ({
        ...cur,
        stickers: (cur.stickers ?? []).map((s) =>
          s.id === drag.id ? { ...s, x, y, anchorRow } : s
        ),
      }),
      { skipUndo: !shouldPushUndo }
    );
  };

  const handleStickerPointerUp = (sticker: MobileStickerOverlay) => {
    const drag = dragStickerRef.current;
    dragStickerRef.current = null;
    if (drag && !drag.moved) {
      setSelectedBlockId(null);
      setBlockEditorOpen(false);
      setSelectedStickerId(sticker.id);
    }
  };

  // Long-press (450ms) anywhere on View Mode canvas to enter Edit Mode (owners only)
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  }, []);

  useEffect(() => cancelLongPress, [cancelLongPress]);

  const handleBoardLongPressDown = (e: React.PointerEvent) => {
    if (editMode || isVisitorMode) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, iframe, video, audio')) return;
    cancelLongPress();
    longPressOriginRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressOriginRef.current = null;
      setShowMenu(false);
      setEditMode(true);
      showToast('Edit Mode — drag blocks or tap to customize');
    }, 450);
  };

  const handleBoardLongPressMove = (e: React.PointerEvent) => {
    if (!longPressOriginRef.current) return;
    if (
      Math.hypot(
        e.clientX - longPressOriginRef.current.x,
        e.clientY - longPressOriginRef.current.y
      ) > 8
    ) {
      cancelLongPress();
    }
  };

  const handleDuplicateBlock = useCallback(
    (source: PlacedMobileBlock) => {
      const clone: MobileLayoutBlock = {
        ...source,
        id: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      delete clone.col;
      delete clone.row;
      mutateLayout((cur) => ({
        ...cur,
        blocks: insertBlockAt(cur.blocks, clone, source.col, source.row + source.rowSpan),
      }));
      setSelectedBlockId(clone.id);
      setBlockEditorOpen(false);
      showToast('Duplicated block');
    },
    [mutateLayout, showToast]
  );

  const handleRandomRoom = useCallback(async () => {
    if (hoppingRandom) return;
    setHoppingRandom(true);
    try {
      const next = await fetchRandomPublicRoom(displayUsername);
      if (!next) {
        showToast('No other public rooms found yet.');
        return;
      }
      navigate(`/@${next.username}`);
    } catch {
      showToast('Could not find a random room.');
    } finally {
      setHoppingRandom(false);
    }
  }, [hoppingRandom, displayUsername, navigate, showToast]);

  // Native OS file drag-and-drop right onto any grid cell
  const handleNativeDragOver = (e: React.DragEvent) => {
    if (isVisitorMode) return;
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const gridEl = gridRef.current;
    if (gridEl) {
      const cell = pointerToGridCell(
        e.clientX,
        e.clientY,
        gridEl.getBoundingClientRect(),
        gapPx,
        2,
        2,
        totalRows
      );
      setNativeDropCell(cell);
    }
  };

  const handleNativeDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setNativeDropCell(null);
  };

  const handleNativeDrop = (e: React.DragEvent) => {
    if (isVisitorMode) return;
    setNativeDropCell(null);
    if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
    e.preventDefault();
    const gridEl = gridRef.current;
    const cell = gridEl
      ? pointerToGridCell(e.clientX, e.clientY, gridEl.getBoundingClientRect(), gapPx, 2, 2, totalRows)
      : undefined;
    void handleUploadFilesToBoard(e.dataTransfer.files, cell);
  };

  const canvasColorTimerRef = useRef<number | null>(null);
  const hasPendingCanvasColorRef = useRef(false);
  const handleChangeCanvasColor = useCallback(
    (hex: string) => {
      updateAppearance({ desktopColor: hex });
      hasPendingCanvasColorRef.current = true;
      if (canvasColorTimerRef.current !== null) {
        window.clearTimeout(canvasColorTimerRef.current);
      }
      canvasColorTimerRef.current = window.setTimeout(() => {
        canvasColorTimerRef.current = null;
        hasPendingCanvasColorRef.current = false;
        void saveAppearance();
      }, 280);
    },
    [updateAppearance, saveAppearance]
  );

  useEffect(() => {
    return () => {
      if (canvasColorTimerRef.current !== null) {
        window.clearTimeout(canvasColorTimerRef.current);
        canvasColorTimerRef.current = null;
      }
      if (hasPendingCanvasColorRef.current) {
        hasPendingCanvasColorRef.current = false;
        void saveAppearance();
      }
    };
  }, [saveAppearance]);

  const handleApplyThemePreset = useCallback(
    async (preset: ThemePreset) => {
      updateAppearance({ ...preset.appearance });
      await saveAppearance();
      await updateProfile({ wallpaper: preset.wallpaper }).catch(() => {});
      const cur = useAuthStore.getState().profile;
      if (cur) {
        useAuthStore.setState({ profile: { ...cur, wallpaper: preset.wallpaper } });
      }
      showToast(`Applied ${preset.name}`);
    },
    [updateAppearance, saveAppearance, showToast]
  );

  const handleUploadWallpaper = useCallback(
    async (file: File) => {
      const res = await uploadWallpaper(file);
      const cur = useAuthStore.getState().profile;
      if (cur && res.wallpaper) {
        useAuthStore.setState({ profile: { ...cur, wallpaper: res.wallpaper } });
      }
      showToast('Wallpaper updated');
    },
    [showToast]
  );

  const handleTryVibe = useCallback(async () => {
    if (!visitorProfile || stealingVibe) return;
    setStealingVibe(true);
    try {
      const { exportCurrentTheme } = await import('../../utils/exportTheme');
      const { blob } = await exportCurrentTheme(visitorProfile, {
        name: `${visitorProfile.displayName || username || 'Desktop'}'s Vibe`,
      });
      setPendingRice(blob, username || visitorProfile.username || 'desktop');
      navigate(user ? '/desktop' : '/signup');
    } catch {
      showToast('Could not copy theme.');
    } finally {
      setStealingVibe(false);
    }
  }, [visitorProfile, stealingVibe, username, navigate, user, showToast]);

  const selectedBlock = selectedBlockId
    ? placedBlocks.find((b) => b.id === selectedBlockId)
    : undefined;
  const selectedSticker = selectedStickerId
    ? (layout.stickers ?? []).find((s) => s.id === selectedStickerId)
    : undefined;

  const boardThemeStyle = layout.themeStyle || 'inherit';

  // Background snap cells shown only in Edit Mode
  const editGridCells = useMemo(() => {
    if (!editMode) return [];
    const cells: Array<{ col: number; row: number }> = [];
    for (let r = 1; r <= totalRows; r++) {
      for (let c = 1; c <= MOBILE_GRID_COLS; c++) {
        cells.push({ col: c, row: r });
      }
    }
    return cells;
  }, [editMode, totalRows]);

  // Active snapped ghost highlight (from block drag, resize, palette drag, or native file drop)
  const ghostRect = blockDrag
    ? {
        col: blockDrag.targetCol,
        row: blockDrag.targetRow,
        colSpan: blockDrag.colSpan,
        rowSpan: blockDrag.rowSpan,
        label: `${blockDrag.colSpan}×${blockDrag.rowSpan}`,
      }
    : blockResize
      ? {
          col: blockResize.col,
          row: blockResize.row,
          colSpan: blockResize.colSpan,
          rowSpan: blockResize.rowSpan,
          label: `${blockResize.colSpan}×${blockResize.rowSpan}`,
        }
      : paletteDropPreview?.kind === 'block'
        ? {
            col: paletteDropPreview.col,
            row: paletteDropPreview.row,
            colSpan: paletteDropPreview.colSpan,
            rowSpan: paletteDropPreview.rowSpan,
            label: paletteDropPreview.label,
          }
        : nativeDropCell
          ? {
              col: nativeDropCell.col,
              row: nativeDropCell.row,
              colSpan: 2,
              rowSpan: 2,
              label: 'Drop file here',
            }
          : null;

  return (
    <div
      className={[
        styles.mobileShell,
        'user-desktop',
        wallpaperClass,
        embeddedPreview ? styles.embeddedShell : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={wallpaperStyle}
      onDragOver={handleNativeDragOver}
      onDragLeave={handleNativeDragLeave}
      onDrop={handleNativeDrop}
    >
      <EffectsOverlay />

      {/* Full-bleed scrollable canvas — zero opaque header or footer bars */}
      <main
        className={`${styles.scrollArea} ${editMode && showFilesTray ? styles.scrollAreaWithTray : ''}`}
        onClick={() => {
          if (showMenu) setShowMenu(false);
        }}
      >
        {/* Minimal floating top-left identity tag (scrolls naturally with page) */}
        <div className={styles.canvasTopRow} data-theme-immune="true">
          <span className={styles.handlePill}>@{displayUsername}</span>
          <RoomSoundtrackPill visitorItems={isVisitorMode ? items : undefined} />
        </div>

        {/* Profile Bio & Links Ribbon (only if user set bio/links) */}
        {activeProfile &&
          (activeProfile.bio || (activeProfile.profileLinks && activeProfile.profileLinks.length > 0)) && (
            <section className={`${styles.profileCard} ${styles[`card_${boardThemeStyle}`]}`}>
              {activeProfile.bio && <p className={styles.bio}>{activeProfile.bio}</p>}
              {activeProfile.profileLinks && activeProfile.profileLinks.length > 0 && (
                <div className={styles.profileLinks}>
                  {activeProfile.profileLinks.slice(0, 5).map((link) => (
                    <button
                      key={`${link.title}-${link.url}`}
                      type="button"
                      className={styles.profileChip}
                      onClick={() => openExternalUrl(link.url)}
                    >
                      ↗ {link.title}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

        {error ? (
          <div className={styles.stateCard} role="alert">
            <strong>Couldn&apos;t load this page</strong>
            <p>{error}</p>
            {onRetry && (
              <button type="button" className={styles.retryBtn} onClick={onRetry}>
                Try Again
              </button>
            )}
          </div>
        ) : loading && items.length === 0 ? (
          <div className={styles.stateCard} role="status">
            <strong>Loading…</strong>
          </div>
        ) : placedBlocks.length === 0 && !editMode ? (
          <div className={styles.stateCard}>
            <strong>{isVisitorMode ? `@${displayUsername}'s board is empty` : 'Blank canvas'}</strong>
            <p>
              {isVisitorMode
                ? 'Nothing public has been placed here yet.'
                : 'Tap ✎ below to drag files, photos, music, and stickers anywhere on your grid.'}
            </p>
            {!isVisitorMode && (
              <button
                type="button"
                className={styles.retryBtn}
                onClick={() => {
                  setEditMode(true);
                  if (!embeddedPreview) setShowFilesTray(true);
                }}
              >
                Start Building
              </button>
            )}
          </div>
        ) : (
          <div
            className={styles.boardStage}
            ref={boardRef}
            onPointerDown={handleBoardLongPressDown}
            onPointerMove={handleBoardLongPressMove}
            onPointerUp={cancelLongPress}
            onPointerCancel={cancelLongPress}
          >
            {/* 4-Column Explicit-Coordinate Snap Grid */}
            <div
              ref={gridRef}
              className={`${styles.grid} ${styles[`gap_${gapMode}`]}`}
              style={
                {
                  '--mobile-cell-size': `${cellSizePx}px`,
                  gridTemplateRows: `repeat(${totalRows}, ${cellSizePx}px)`,
                } as React.CSSProperties
              }
            >
              {/* Subtle dotted target cells in Edit Mode — tap any cell to drop right there */}
              {editGridCells.map((cell) => {
                const isTargeted =
                  targetCell?.col === cell.col && targetCell?.row === cell.row;
                return (
                  <div
                    key={`cell-${cell.col}-${cell.row}`}
                    role="button"
                    tabIndex={0}
                    className={`${styles.gridSlot} ${isTargeted ? styles.gridSlotTargeted : ''}`}
                    style={{ gridColumn: cell.col, gridRow: cell.row }}
                    aria-label={`Place item at column ${cell.col}, row ${cell.row}`}
                    onClick={() => {
                      setTargetCell(cell);
                      if (!embeddedPreview) {
                        setShowFilesTray(true);
                      } else {
                        showToast(`Selected slot (${cell.col}, ${cell.row}) — drag or click any file on the left`);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setTargetCell(cell);
                        if (!embeddedPreview) setShowFilesTray(true);
                      }
                    }}
                  />
                );
              })}

              {/* Snapped Drop / Resize Outline Ghost */}
              {ghostRect && (
                <div
                  className={styles.dropGhost}
                  style={{
                    gridColumn: `${ghostRect.col} / span ${ghostRect.colSpan}`,
                    gridRow: `${ghostRect.row} / span ${ghostRect.rowSpan}`,
                  }}
                  aria-hidden="true"
                >
                  <span className={styles.dropGhostLabel}>{ghostRect.label}</span>
                </div>
              )}

              {/* Placed Modular Blocks */}
              {placedBlocks.map((block) => {
                const linkedItem =
                  block.kind === 'item' && block.itemId ? itemById.get(block.itemId) : undefined;
                const isDraggingThis = blockDrag?.blockId === block.id;
                return (
                  <MobileBoardBlock
                    key={block.id}
                    block={block}
                    item={linkedItem}
                    allItems={items}
                    playableTracks={playableTracks}
                    globalStyle={boardThemeStyle}
                    editMode={editMode}
                    selected={selectedBlockId === block.id}
                    dragging={isDraggingThis}
                    dragOffset={isDraggingThis ? { x: blockDrag.dx, y: blockDrag.dy } : null}
                    isVisitorMode={isVisitorMode}
                    onDragPointerDown={(e) => handleBlockDragPointerDown(e, block)}
                    onResizePointerDown={(e) => handleBlockResizePointerDown(e, block)}
                    onDoubleActivate={() => {
                      if (!editMode) return;
                      setSelectedStickerId(null);
                      setSelectedBlockId(block.id);
                      setBlockEditorOpen(true);
                    }}
                    onActivate={() => {
                      if (editMode) {
                        setSelectedStickerId(null);
                        setSelectedBlockId(block.id);
                        return;
                      }
                      if (block.kind === 'item' && linkedItem) {
                        if (
                          linkedItem.type === 'audio' ||
                          (linkedItem.type === 'widget' && linkedItem.widgetType === 'music-player')
                        ) {
                          return;
                        }
                        openDesktopItem(linkedItem);
                      } else if (
                        (block.kind === 'status' ||
                          block.kind === 'heading' ||
                          block.kind === 'embed') &&
                        !isVisitorMode
                      ) {
                        setEditMode(true);
                        setSelectedBlockId(block.id);
                        setBlockEditorOpen(true);
                      }
                    }}
                  />
                );
              })}
            </div>

            {/* Freeform Sticker Overlay Layer */}
            {((layout.stickers ?? []).length > 0 || paletteDropPreview?.kind === 'sticker') && (
              <div
                className={`${styles.stickerLayer} ${editMode ? styles.stickerLayerEditable : ''}`}
                aria-hidden={!editMode}
              >
                {(layout.stickers ?? []).map((st) => {
                  const src = resolveMobileStickerSrc(st.src);
                  if (!src) return null;
                  const topCss =
                    typeof st.anchorRow === 'number'
                      ? `${Math.round(st.anchorRow * (cellSizePx + gapPx))}px`
                      : `${st.y}%`;
                  return (
                    <div
                      key={st.id}
                      role={editMode ? 'button' : undefined}
                      tabIndex={editMode ? 0 : undefined}
                      aria-label={editMode ? 'Edit sticker' : undefined}
                      className={`${styles.stickerItem} ${selectedStickerId === st.id ? styles.stickerSelected : ''}`}
                      style={{
                        left: `${st.x}%`,
                        top: topCss,
                        width: st.size,
                        height: st.size,
                        transform: `translate(-50%, -50%) rotate(${st.rotation}deg)`,
                      }}
                      onPointerDown={(e) => handleStickerPointerDown(e, st)}
                      onPointerMove={handleStickerPointerMove}
                      onPointerUp={() => handleStickerPointerUp(st)}
                      onKeyDown={
                        editMode
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedBlockId(null);
                                setBlockEditorOpen(false);
                                setSelectedStickerId(st.id);
                              }
                            }
                          : undefined
                      }
                    >
                      <img src={src} alt="" className={styles.stickerImg} draggable={false} />
                    </div>
                  );
                })}
                {paletteDropPreview?.kind === 'sticker' && (
                  <div
                    className={styles.stickerPreviewGhost}
                    style={{
                      left: `${paletteDropPreview.x}%`,
                      top: `${Math.round(paletteDropPreview.anchorRow * (cellSizePx + gapPx))}px`,
                    }}
                  >
                    <img src={paletteDropPreview.previewUrl} alt="" className={styles.stickerImg} />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Floating Minimal Controls — ZERO clunky white bars */}
      {isVisitorMode ? (
        <div className={styles.cornerControls} data-theme-immune="true">
          {showMenu && (
            <div className={styles.floatingMenu} role="menu">
              <button
                type="button"
                role="menuitem"
                className={styles.menuItem}
                onClick={() => {
                  setShowMenu(false);
                  setShowAllFiles(true);
                }}
              >
                <span>Browse Files</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.menuItem}
                disabled={hoppingRandom}
                onClick={() => {
                  setShowMenu(false);
                  void handleRandomRoom();
                }}
              >
                <span className={styles.menuItemWithIcon}>
                  <IconShuffle size={14} />
                  <span>{hoppingRandom ? 'Finding room…' : 'Random Room'}</span>
                </span>
              </button>
              {visitorProfile &&
                profileHasAppearance(visitorProfile as unknown as Record<string, unknown>) && (
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    disabled={stealingVibe}
                    onClick={() => {
                      setShowMenu(false);
                      void handleTryVibe();
                    }}
                  >
                    <span>{stealingVibe ? 'Copying…' : '✦ Try Vibe'}</span>
                  </button>
                )}
              <Link to="/signup" className={styles.menuItemLink} onClick={() => setShowMenu(false)}>
                Create yours ↗
              </Link>
            </div>
          )}
          <button
            type="button"
            className={styles.fabBtn}
            aria-label="Page options"
            aria-expanded={showMenu}
            onClick={(e) => {
              e.stopPropagation();
              setShowMenu((v) => !v);
            }}
          >
            ✦
          </button>
        </div>
      ) : editMode ? (
        /* Compact floating Edit Mode pill + inline quick-action bar when a block is selected */
        !showFilesTray && (
          <>
            {selectedBlock && !blockEditorOpen && (
              <div className={styles.quickActionBar} data-theme-immune="true" role="toolbar" aria-label="Selected block actions">
                <button
                  type="button"
                  className={`${styles.quickActionBtn} ${styles.quickActionBtnPrimary}`}
                  onClick={() => setBlockEditorOpen(true)}
                >
                  <IconSliders size={13} />
                  <span>Customize</span>
                </button>
                <button
                  type="button"
                  className={styles.quickActionBtn}
                  onClick={() => handleDuplicateBlock(selectedBlock)}
                >
                  <IconCopy size={13} />
                  <span>Duplicate</span>
                </button>
                <button
                  type="button"
                  className={`${styles.quickActionBtn} ${styles.quickActionBtnDanger}`}
                  aria-label="Remove block"
                  onClick={() => {
                    mutateLayout((cur) => ({
                      ...cur,
                      blocks: cur.blocks.filter((b) => b.id !== selectedBlock.id),
                    }));
                    setSelectedBlockId(null);
                    setBlockEditorOpen(false);
                  }}
                >
                  <IconTrash size={13} />
                </button>
                <button
                  type="button"
                  className={styles.quickActionClose}
                  aria-label="Deselect block"
                  onClick={() => setSelectedBlockId(null)}
                >
                  ×
                </button>
              </div>
            )}
            <div className={styles.editFloatingPill} data-theme-immune="true">
              {!embeddedPreview && (
                <button
                  type="button"
                  className={styles.pillActionPrimary}
                  onClick={() => setShowFilesTray(true)}
                >
                  + Files
                </button>
              )}
              <button
                type="button"
                className={styles.pillIconBtn}
                disabled={undoStack.length === 0}
                aria-label="Undo layout change"
                title="Undo (Cmd/Ctrl+Z)"
                onClick={handleUndo}
              >
                <IconUndo size={14} />
              </button>
              <button
                type="button"
                className={styles.pillAction}
                onClick={() => setShowStyleSheet(true)}
              >
                Style
              </button>
              <button
                type="button"
                className={styles.pillDone}
                onClick={() => {
                  flushMobileLayout();
                  setEditMode(false);
                  setShowFilesTray(false);
                  setSelectedBlockId(null);
                  setBlockEditorOpen(false);
                  setSelectedStickerId(null);
                  setTargetCell(null);
                }}
              >
                Done
              </button>
            </div>
          </>
        )
      ) : (
        /* Owner View Mode: tiny unobtrusive corner pill */
        <div className={styles.cornerControls} data-theme-immune="true">
          {showMenu && (
            <div className={styles.floatingMenu} role="menu">
              {/* Compact 2-col App Launcher for all EternalOS features */}
              <div className={styles.menuGrid}>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.menuGridBtn}
                  onClick={() => {
                    setShowMenu(false);
                    setShowAllFiles(true);
                  }}
                >
                  <IconFolder size={14} />
                  <span>Files</span>
                </button>
                {!embeddedPreview && (
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuGridBtn}
                    onClick={() => {
                      setShowMenu(false);
                      setViewerSheet({
                        windowId: 'mobile-bazaar',
                        title: 'Bazaar',
                        contentType: 'bazaar',
                      });
                    }}
                  >
                    <IconBazaar size={14} />
                    <span>Bazaar</span>
                  </button>
                )}
                {!embeddedPreview && (
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuGridBtn}
                    onClick={() => {
                      setShowMenu(false);
                      setViewerSheet({
                        windowId: 'mobile-messenger',
                        title: 'Messages',
                        contentType: 'messenger',
                      });
                    }}
                  >
                    <IconChat size={14} />
                    <span>
                      Chat
                      {socialUnread > 0 ? ` (${socialUnread > 99 ? '99+' : socialUnread})` : ''}
                    </span>
                  </button>
                )}
                {!embeddedPreview && (
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuGridBtn}
                    onClick={() => {
                      setShowMenu(false);
                      setViewerSheet({
                        windowId: 'mobile-stickers',
                        title: 'Sticker Book',
                        contentType: 'sticker-book',
                      });
                    }}
                  >
                    <IconSticker size={14} />
                    <span>Stickers</span>
                  </button>
                )}
                {!embeddedPreview && (
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuGridBtn}
                    onClick={() => {
                      setShowMenu(false);
                      setViewerSheet({
                        windowId: 'mobile-agent-chat',
                        title: 'Ask Eternal',
                        contentType: 'agent-chat',
                      });
                    }}
                  >
                    <IconAi size={14} />
                    <span>Ask AI</span>
                  </button>
                )}
                {!embeddedPreview && (
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuGridBtn}
                    onClick={() => {
                      setShowMenu(false);
                      setViewerSheet({
                        windowId: 'mobile-profile',
                        title: 'Profile & Bio',
                        contentType: 'profile',
                      });
                    }}
                  >
                    <IconProfile size={14} />
                    <span>Profile</span>
                  </button>
                )}
              </div>

              <div className={styles.menuDivider} />

              <button
                type="button"
                role="menuitem"
                className={styles.menuItem}
                onClick={() => {
                  setShowMenu(false);
                  setShowStyleSheet(true);
                }}
              >
                <span>Style &amp; Theme</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={styles.menuItem}
                onClick={() => {
                  setShowMenu(false);
                  setShowStoryCard(true);
                }}
              >
                <span className={styles.menuItemWithIcon}>
                  <IconShareCard size={14} />
                  <span>Save 9:16 Story Card</span>
                </span>
              </button>
              {!embeddedPreview && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    onClick={() => {
                      setShowMenu(false);
                      setViewerSheet({
                        windowId: 'mobile-share',
                        title: 'Share Desktop',
                        contentType: 'share-dialog',
                      });
                    }}
                  >
                    <span>Share Link</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    onClick={() => {
                      setShowMenu(false);
                      setViewerSheet({
                        windowId: 'mobile-prefs',
                        title: 'Preferences',
                        contentType: 'preferences',
                      });
                    }}
                  >
                    <span>Preferences</span>
                  </button>
                  <div className={styles.menuDivider} />
                  <button
                    type="button"
                    role="menuitem"
                    className={`${styles.menuItem} ${styles.menuItemDanger}`}
                    onClick={() => {
                      setShowMenu(false);
                      logout();
                    }}
                  >
                    <span>Log out</span>
                  </button>
                </>
              )}
            </div>
          )}

          <div className={styles.cornerPill}>
            <button
              type="button"
              className={styles.cornerBtn}
              aria-label="Edit mobile layout"
              title="Edit layout"
              onClick={(e) => {
                e.stopPropagation();
                setShowMenu(false);
                setEditMode(true);
              }}
            >
              <IconEdit size={15} />
            </button>
            <button
              type="button"
              className={styles.cornerBtn}
              aria-label="Menu"
              aria-expanded={showMenu}
              title="Menu"
              onClick={(e) => {
                e.stopPropagation();
                setShowMenu((v) => !v);
              }}
            >
              <IconMore size={15} />
              {!embeddedPreview && socialUnread > 0 && <span className={styles.unreadDot} />}
            </button>
          </div>
        </div>
      )}

      {/* Compact Draggable Files/Modules/Stickers Tray (real phone Edit Mode) */}
      {!embeddedPreview && !isVisitorMode && editMode && showFilesTray && (
        <MobileFilesPalette
          mode="tray"
          items={items}
          pinnedItemIds={pinnedItemIds}
          presets={savedPresets}
          defaultPresetId={layout.defaultPresetId}
          onSelectDefaultPreset={handleSetDefaultPreset}
          targetCellLabel={targetCell ? `col ${targetCell.col}, row ${targetCell.row}` : undefined}
          onQuickAddPayload={(payload) => {
            void placePayloadAt(payload);
          }}
          onUploadFiles={(files) => handleUploadFilesToBoard(files, targetCell ?? undefined)}
          onClose={() => {
            setShowFilesTray(false);
            setTargetCell(null);
          }}
        />
      )}

      {/* Floating pointer drag ghost (when dragging from phone tray) */}
      {!embeddedPreview && paletteDrag && (
        <div
          className={styles.paletteGhost}
          style={{ left: paletteDrag.clientX, top: paletteDrag.clientY }}
          aria-hidden="true"
        >
          {paletteDrag.payload.kind === 'sticker' ? (
            <img src={paletteDrag.payload.previewUrl} alt="" className={styles.paletteGhostImg} />
          ) : (
            <span>{paletteDrag.payload.label}</span>
          )}
        </div>
      )}

      {toast && (
        <div className={styles.toast} role="status" aria-live="polite" data-theme-immune="true">
          {toast}
        </div>
      )}

      {/* Rethought Mobile Folder Sheet */}
      {openFolder && (
        <MobileFolderSheet
          rootFolder={openFolder}
          allItems={items}
          themeStyle={boardThemeStyle}
          isVisitorMode={isVisitorMode}
          onClose={() => setOpenFolder(null)}
          onOpenItem={(item, fImages, imgIdx) => {
            if (item.type === 'image') {
              openDesktopItem(item, fImages, imgIdx);
            } else {
              setOpenFolder(null);
              openDesktopItem(item);
            }
          }}
          onUploadPhotoToFolder={
            !isVisitorMode
              ? async (folderId, file) => {
                  await handleUploadFileToDesktop(file, folderId);
                  showToast('Added to folder');
                }
              : undefined
          }
        />
      )}

      {/* Fullscreen Swipeable Photo Lightbox */}
      {lightboxState && (
        <MobileLightbox
          images={lightboxState.images}
          initialIndex={lightboxState.index}
          onClose={() => setLightboxState(null)}
        />
      )}

      {/* Touch-First Full-Height Viewer Sheet */}
      {viewerSheet && (
        <MobileViewerSheet
          target={viewerSheet}
          themeStyle={boardThemeStyle}
          isVisitorMode={isVisitorMode}
          visitorItems={isVisitorMode ? items : undefined}
          ownerUid={ownerUid ?? activeProfile?.uid}
          onClose={() => setViewerSheet(null)}
        />
      )}

      {/* Secondary All Files Drawer */}
      {showAllFiles && (
        <MobileAllFilesSheet
          items={items}
          pinnedItemIds={pinnedItemIds}
          themeStyle={boardThemeStyle}
          isVisitorMode={isVisitorMode}
          onClose={() => setShowAllFiles(false)}
          onOpenItem={(item) => openDesktopItem(item)}
          onTogglePublic={
            !isVisitorMode
              ? (item) => {
                  void updateItem(item.id, { isPublic: !item.isPublic });
                }
              : undefined
          }
          onTogglePin={
            !isVisitorMode
              ? (item) => {
                  mutateLayout((cur) => {
                    const exists = cur.blocks.some((b) => b.kind === 'item' && b.itemId === item.id);
                    return {
                      ...cur,
                      blocks: exists
                        ? cur.blocks.filter((b) => !(b.kind === 'item' && b.itemId === item.id))
                        : insertBlockAt(cur.blocks, defaultBlockForItem(item, cur.blocks.length)),
                    };
                  });
                }
              : undefined
          }
          onUploadFile={
            !isVisitorMode
              ? async (file) => {
                  await handleUploadFileToDesktop(file, null);
                  showToast('File uploaded');
                }
              : undefined
          }
        />
      )}

      {/* Block / Sticker Inspector Sheet */}
      {editMode && ((selectedBlock && blockEditorOpen) || selectedSticker) && (
        <MobileBlockEditorSheet
          block={blockEditorOpen ? selectedBlock : undefined}
          linkedItem={
            blockEditorOpen && selectedBlock?.itemId ? itemById.get(selectedBlock.itemId) : undefined
          }
          allItems={items}
          sticker={selectedSticker}
          presets={savedPresets}
          defaultPresetId={layout.defaultPresetId}
          onSavePreset={handleSaveBlockPreset}
          onDeletePreset={handleDeleteBlockPreset}
          onSetDefaultPreset={handleSetDefaultPreset}
          onDuplicateBlock={
            selectedBlock
              ? () => {
                  handleDuplicateBlock(selectedBlock);
                }
              : undefined
          }
          onApplyPreset={
            selectedBlock
              ? (preset) => {
                  mutateLayout((cur) => ({
                    ...cur,
                    blocks: cur.blocks.map((b) =>
                      b.id === selectedBlock.id ? applyPresetToBlock(b, preset) : b
                    ),
                  }));
                  showToast(`Applied "${preset.name}"`);
                }
              : undefined
          }
          onUpdateBlock={
            selectedBlock
              ? (patch) =>
                  mutateLayout((cur) => {
                    if (
                      patch.colSpan !== undefined ||
                      patch.rowSpan !== undefined ||
                      patch.col !== undefined ||
                      patch.row !== undefined
                    ) {
                      const nextRect = clampBlockRect(
                        patch.col ?? selectedBlock.col,
                        patch.row ?? selectedBlock.row,
                        patch.colSpan ?? selectedBlock.colSpan,
                        patch.rowSpan ?? selectedBlock.rowSpan
                      );
                      const withMeta = cur.blocks.map((b) =>
                        b.id === selectedBlock.id ? { ...b, ...patch } : b
                      );
                      return {
                        ...cur,
                        blocks: placeBlockAt(
                          withMeta,
                          selectedBlock.id,
                          nextRect.col,
                          nextRect.row,
                          nextRect.colSpan,
                          nextRect.rowSpan
                        ),
                      };
                    }
                    return {
                      ...cur,
                      blocks: cur.blocks.map((b) =>
                        b.id === selectedBlock.id ? { ...b, ...patch } : b
                      ),
                    };
                  })
              : undefined
          }
          onRemoveBlock={
            selectedBlock
              ? () => {
                  mutateLayout((cur) => ({
                    ...cur,
                    blocks: cur.blocks.filter((b) => b.id !== selectedBlock.id),
                  }));
                  setSelectedBlockId(null);
                  setBlockEditorOpen(false);
                }
              : undefined
          }
          onToggleItemPublic={(item) => void updateItem(item.id, { isPublic: !item.isPublic })}
          onUpdateSticker={
            selectedSticker
              ? (patch) =>
                  mutateLayout((cur) => ({
                    ...cur,
                    stickers: (cur.stickers ?? []).map((s) => {
                      if (s.id !== selectedSticker.id) return s;
                      const merged = { ...s, ...patch };
                      if (patch.y !== undefined && patch.anchorRow === undefined) {
                        merged.anchorRow =
                          Math.round((patch.y / 100) * Math.max(4, totalRows) * 100) / 100;
                      }
                      return merged;
                    }),
                  }))
              : undefined
          }
          onRemoveSticker={
            selectedSticker
              ? () => {
                  mutateLayout((cur) => ({
                    ...cur,
                    stickers: (cur.stickers ?? []).filter((s) => s.id !== selectedSticker.id),
                  }));
                  setSelectedStickerId(null);
                }
              : undefined
          }
          onClose={() => {
            setBlockEditorOpen(false);
            setSelectedStickerId(null);
          }}
        />
      )}

      {/* Mobile Style & Theme Sheet */}
      {showStyleSheet && !isVisitorMode && (
        <MobileStyleSheet
          layout={layout}
          canvasColor={appearance.desktopColor ?? activeProfile?.desktopColor}
          onChangeCanvasColor={handleChangeCanvasColor}
          onUpdateLayoutStyle={(patch) => mutateLayout((cur) => ({ ...cur, ...patch }))}
          onApplyStyleToAll={(style) => {
            mutateLayout((cur) => ({
              ...cur,
              themeStyle: style,
              blocks: cur.blocks.map((b) => {
                const next = { ...b };
                delete next.frameStyle;
                return next;
              }),
            }));
            showToast('Applied card style to all blocks');
          }}
          onApplyThemePreset={handleApplyThemePreset}
          onUploadWallpaper={handleUploadWallpaper}
          onResetAutoLayout={() => {
            commitMobileLayout(null);
            showToast('Reset to auto-layout');
          }}
          onOpenFullAppearance={() => {
            setShowStyleSheet(false);
            setViewerSheet({
              windowId: 'mobile-appearance',
              title: 'Appearance',
              contentType: 'appearance',
            });
          }}
          onOpenStoryCard={() => setShowStoryCard(true)}
          onOpenBazaar={
            !embeddedPreview
              ? () => {
                  setViewerSheet({
                    windowId: 'mobile-bazaar',
                    title: 'Bazaar',
                    contentType: 'bazaar',
                  });
                }
              : undefined
          }
          onClose={() => setShowStyleSheet(false)}
        />
      )}

      {/* Shareable 9:16 Story Card PNG Modal */}
      {showStoryCard && (
        <MobileStoryCardModal
          username={displayUsername}
          profile={activeProfile}
          layout={layout}
          items={items}
          canvasColor={appearance.desktopColor ?? activeProfile?.desktopColor}
          onClose={() => setShowStoryCard(false)}
        />
      )}

      {/* Mobile-First 2-Step Onboarding */}
      {showMobileOnboarding && (
        <MobileOnboardingWizard
          username={displayUsername}
          onComplete={() => {
            setOnboardDismissed(true);
            if (dismissKey) {
              try {
                localStorage.setItem(dismissKey, '1');
              } catch {
                // ignore
              }
            }
          }}
        />
      )}
    </div>
  );
}
