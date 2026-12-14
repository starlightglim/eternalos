/**
 * MobileBoard — Touch-first 4-column modular scrapbook/bento desktop for phones
 * and the Desktop Mobile Layout Studio phone preview.
 *
 * Powers both Owner mode (View + Edit modes, + Add, Style, All Files, Chat, Share,
 * Mobile-First Onboarding) and Visitor mode (/@username public board, Folder Sheet,
 * swipeable Lightbox, inline Music Module, Touch Sheet Viewers, Try Vibe).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type {
  DesktopItem,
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
import { openExternalUrl } from '../../utils/safeUrl';
import { setPendingRice } from '../../estheme/pendingRice';
import { getTextFileContentType } from '../../types';
import type { ThemePreset } from '../../utils/onboardingPresets';
import { EffectsOverlay } from '../../effects/EffectsOverlay';
import { RoomSoundtrackPill } from '../menubar/RoomSoundtrackPill';
import {
  buildAutoMobileLayout,
  collectPlayableTracks,
  defaultBlockForItem,
  resolveMobileLayout,
  resolveMobileStickerSrc,
} from './mobileLayout';
import { MobileBoardBlock } from './MobileBoardBlock';
import { MobileLightbox } from './MobileLightbox';
import { MobileFolderSheet } from './MobileFolderSheet';
import { MobileViewerSheet, type MobileSheetTarget } from './MobileViewerSheet';
import { MobileAllFilesSheet } from './MobileAllFilesSheet';
import { MobileBlockEditorSheet } from './MobileBlockEditorSheet';
import { MobileAddBlockSheet } from './MobileAddBlockSheet';
import { MobileStyleSheet } from './MobileStyleSheet';
import { MobileOnboardingWizard } from './MobileOnboardingWizard';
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

  // Poll Messenger unread counts on phone owner mode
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

  // Edit & sheet states
  const [editMode, setEditMode] = useState(initialEditMode && !isVisitorMode);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [openFolder, setOpenFolder] = useState<DesktopItem | null>(null);
  const [lightboxState, setLightboxState] = useState<{ images: DesktopItem[]; index: number } | null>(null);
  const [viewerSheet, setViewerSheet] = useState<MobileSheetTarget | null>(null);
  const [showAllFiles, setShowAllFiles] = useState(false);
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [showStyleSheet, setShowStyleSheet] = useState(false);
  const [stealingVibe, setStealingVibe] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  }, []);

  // Resolve active modular board layout
  const layout = useMemo<MobileLayoutConfig>(
    () => resolveMobileLayout(activeProfile, items, isVisitorMode),
    [activeProfile, items, isVisitorMode]
  );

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
    for (const b of layout.blocks) {
      if (b.kind === 'item' && b.itemId) set.add(b.itemId);
    }
    return set;
  }, [layout.blocks]);

  const boardImages = useMemo(
    () =>
      layout.blocks
        .map((b) => (b.kind === 'item' && b.itemId ? itemById.get(b.itemId) : undefined))
        .filter((it): it is DesktopItem => Boolean(it && it.type === 'image' && it.r2Key)),
    [layout.blocks, itemById]
  );

  // Debounced server persistence for mobileLayout edits
  const saveTimerRef = useRef<number | null>(null);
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
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        void updateProfile({ mobileLayout: nextLayout }).catch((err) => {
          console.error('Failed to save mobileLayout:', err);
        });
      }, 320);
    },
    [isVisitorMode]
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  /** Materialize current layout as `customized: true` before mutating. */
  const mutateLayout = useCallback(
    (updater: (cur: MobileLayoutConfig) => MobileLayoutConfig) => {
      const base: MobileLayoutConfig = layout.customized
        ? layout
        : {
            ...buildAutoMobileLayout(items, activeProfile, false),
            customized: true,
          };
      const next = updater({
        ...base,
        customized: true,
        blocks: [...base.blocks],
        stickers: [...(base.stickers ?? [])],
      });
      commitMobileLayout(next);
    },
    [layout, items, activeProfile, commitMobileLayout]
  );

  // Wallpaper styling matching desktop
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

  // Open any DesktopItem in the rethought mobile UX (Folder Sheet, Lightbox, or Touch Viewer Sheet)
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
        contentId: item.type === 'cartridge'
          ? item.cartridgeRef?.packId ?? (item.cartridgeRef?.draftId ? `draft:${item.cartridgeRef.draftId}` : item.id)
          : item.id,
        item,
      });
    },
    [boardImages]
  );

  // Sticker drag handling in Edit Mode
  const boardRef = useRef<HTMLDivElement>(null);
  const dragStickerRef = useRef<{
    id: string;
    moved: boolean;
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
      startX: e.clientX,
      startY: e.clientY,
    };
  };

  const handleStickerPointerMove = (e: React.PointerEvent) => {
    const drag = dragStickerRef.current;
    if (!drag || !boardRef.current) return;
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 4) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    const rect = boardRef.current.getBoundingClientRect();
    const x = Math.max(2, Math.min(98, Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 1000) / 10));
    const y = Math.max(2, Math.min(98, Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * 1000) / 10));
    mutateLayout((cur) => ({
      ...cur,
      stickers: (cur.stickers ?? []).map((s) => (s.id === drag.id ? { ...s, x, y } : s)),
    }));
  };

  const handleStickerPointerUp = (sticker: MobileStickerOverlay) => {
    const drag = dragStickerRef.current;
    dragStickerRef.current = null;
    if (drag && !drag.moved) {
      setSelectedBlockId(null);
      setSelectedStickerId(sticker.id);
    }
  };

  // Owner quick-creation & upload handlers
  const handleUploadFileToDesktop = useCallback(
    async (file: File, parentId: string | null = null): Promise<DesktopItem | null> => {
      if (!isApiConfigured) {
        showToast('Uploads require server connection.');
        return null;
      }
      const res = await uploadFile(file, parentId, { x: 0, y: 0 });
      const uploaded = res.item;
      if (uploaded) {
        // Sync directly into store and default public for mobile board uploads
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

  const handleUploadPhotoBlock = useCallback(
    async (file: File) => {
      const created = await handleUploadFileToDesktop(file, null);
      if (!created) return;
      mutateLayout((cur) => ({
        ...cur,
        blocks: [
          {
            id: `blk-${created.id}`,
            kind: 'item',
            itemId: created.id,
            colSpan: 2,
            rowSpan: 2,
            shape: 'rect',
          },
          ...cur.blocks,
        ],
      }));
      showToast('Photo added to board');
    },
    [handleUploadFileToDesktop, mutateLayout, showToast]
  );

  const handleUploadAudioBlock = useCallback(
    async (file: File) => {
      const created = await handleUploadFileToDesktop(file, null);
      if (!created) return;
      mutateLayout((cur) => {
        const hasMusicDeck = cur.blocks.some((b) => b.kind === 'music-deck');
        if (hasMusicDeck) return cur;
        return {
          ...cur,
          blocks: [
            ...cur.blocks,
            {
              id: `blk-${created.id}`,
              kind: 'item',
              itemId: created.id,
              colSpan: 3,
              rowSpan: 2,
              shape: 'window',
            },
          ],
        };
      });
      showToast('Track added to music deck');
    },
    [handleUploadFileToDesktop, mutateLayout, showToast]
  );

  const handleCreateFolderBlock = useCallback(
    async (name: string) => {
      const now = Date.now();
      const created = await addItem({
        id: `folder-${now}`,
        type: 'folder',
        name,
        parentId: null,
        position: { x: 0, y: 0 },
        isPublic: true,
        createdAt: now,
        updatedAt: now,
      });
      if (!created) return;
      mutateLayout((cur) => ({
        ...cur,
        blocks: [
          ...cur.blocks,
          {
            id: `blk-${created.id}`,
            kind: 'item',
            itemId: created.id,
            colSpan: 2,
            rowSpan: 2,
            shape: 'circle',
          },
        ],
      }));
      showToast(`Added "${name}" folder`);
    },
    [addItem, mutateLayout, showToast]
  );

  const handleCreateStickyNoteBlock = useCallback(async () => {
    const now = Date.now();
    const created = await addItem({
      id: `note-${now}`,
      type: 'widget',
      name: 'Note',
      parentId: null,
      position: { x: 0, y: 0 },
      isPublic: true,
      widgetType: 'sticky-note',
      widgetConfig: { color: '#fff49c', text: 'Tap to edit note…' },
      createdAt: now,
      updatedAt: now,
    });
    if (!created) return;
    mutateLayout((cur) => ({
      ...cur,
      blocks: [
        ...cur.blocks,
        {
          id: `blk-${created.id}`,
          kind: 'item',
          itemId: created.id,
          colSpan: 2,
          rowSpan: 2,
          shape: 'rect',
          tilt: -1,
        },
      ],
    }));
    openDesktopItem(created);
  }, [addItem, mutateLayout, openDesktopItem]);

  const handleCreateLinkBlock = useCallback(
    async (title: string, url: string) => {
      const now = Date.now();
      const created = await addItem({
        id: `link-${now}`,
        type: 'link',
        name: title,
        url,
        parentId: null,
        position: { x: 0, y: 0 },
        isPublic: true,
        createdAt: now,
        updatedAt: now,
      });
      if (!created) return;
      mutateLayout((cur) => ({
        ...cur,
        blocks: [
          ...cur.blocks,
          {
            id: `blk-${created.id}`,
            kind: 'item',
            itemId: created.id,
            colSpan: 2,
            rowSpan: 1,
            shape: 'rounded',
          },
        ],
      }));
      showToast('Link added');
    },
    [addItem, mutateLayout, showToast]
  );

  const handleCreateWidgetBlock = useCallback(
    async (widgetType: 'guestbook' | 'holiday-tree') => {
      const now = Date.now();
      const isTree = widgetType === 'holiday-tree';
      const created = await addItem({
        id: `widget-${widgetType}-${now}`,
        type: 'widget',
        name: isTree ? 'Holiday Tree' : 'Guestbook',
        parentId: null,
        position: { x: 0, y: 0 },
        isPublic: true,
        widgetType,
        widgetConfig: isTree
          ? { treeStyle: 'classic', unlockAt: defaultNextNewYearMs(), ornaments: [] }
          : { entries: [] },
        createdAt: now,
        updatedAt: now,
      });
      if (!created) return;
      mutateLayout((cur) => ({
        ...cur,
        blocks: [
          ...cur.blocks,
          {
            id: `blk-${created.id}`,
            kind: 'item',
            itemId: created.id,
            colSpan: isTree ? 2 : 4,
            rowSpan: 2,
            shape: 'window',
          },
        ],
      }));
      showToast(isTree ? 'Holiday Tree added' : 'Guestbook added');
    },
    [addItem, mutateLayout, showToast]
  );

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

  const selectedBlockIdx = selectedBlockId
    ? layout.blocks.findIndex((b) => b.id === selectedBlockId)
    : -1;
  const selectedBlock = selectedBlockIdx >= 0 ? layout.blocks[selectedBlockIdx] : undefined;
  const selectedSticker = selectedStickerId
    ? (layout.stickers ?? []).find((s) => s.id === selectedStickerId)
    : undefined;

  const boardThemeStyle = layout.themeStyle || 'inherit';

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
    >
      <EffectsOverlay />

      {/* Top Bar */}
      <header className={`${styles.topBar} ${styles[`bar_${boardThemeStyle}`]}`} data-theme-immune="true">
        <div className={styles.topLeft}>
          <span className={styles.handleBadge}>@{displayUsername}</span>
          <RoomSoundtrackPill visitorItems={isVisitorMode ? items : undefined} />
        </div>

        <div className={styles.topRight}>
          <button
            type="button"
            className={styles.topBtn}
            onClick={() => setShowAllFiles(true)}
            title="Browse all files & folders"
          >
            Files
          </button>

          {!isVisitorMode && !embeddedPreview && (
            <button type="button" className={styles.topBtn} onClick={() => logout()}>
              Log out
            </button>
          )}
        </div>
      </header>

      {/* Main Scrollable Modular Board */}
      <main className={styles.scrollArea}>
        {/* Profile Bio & Links Ribbon */}
        {activeProfile && (activeProfile.bio || (activeProfile.profileLinks && activeProfile.profileLinks.length > 0)) && (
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

        {editMode && (
          <div className={styles.editBanner} data-theme-immune="true">
            <span>Tap any block to resize, reshape, or move · Drag stickers anywhere</span>
          </div>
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
        ) : layout.blocks.length === 0 ? (
          <div className={styles.stateCard}>
            <strong>{isVisitorMode ? `@${displayUsername}'s board is empty` : 'Your mobile board is ready'}</strong>
            <p>
              {isVisitorMode
                ? 'Nothing public has been pinned here yet.'
                : 'Tap + Add below to drop photos, a live music deck, circular folders, notes, and stickers!'}
            </p>
            {!isVisitorMode && (
              <button type="button" className={styles.retryBtn} onClick={() => setShowAddSheet(true)}>
                + Add First Block
              </button>
            )}
          </div>
        ) : (
          <div className={styles.boardStage} ref={boardRef}>
            {/* 4-Column Dense Modular Grid */}
            <div className={`${styles.grid} ${styles[`gap_${layout.gap || 'normal'}`]}`}>
              {layout.blocks.map((block) => {
                const linkedItem = block.kind === 'item' && block.itemId ? itemById.get(block.itemId) : undefined;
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
                    isVisitorMode={isVisitorMode}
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
                          return; // Plays inline
                        }
                        openDesktopItem(linkedItem);
                      } else if (block.kind === 'status' && !isVisitorMode) {
                        setEditMode(true);
                        setSelectedBlockId(block.id);
                      }
                    }}
                  />
                );
              })}
            </div>

            {/* Freeform Sticker Overlay Layer */}
            {(layout.stickers ?? []).length > 0 && (
              <div
                className={`${styles.stickerLayer} ${editMode ? styles.stickerLayerEditable : ''}`}
                aria-hidden={!editMode}
              >
                {(layout.stickers ?? []).map((st) => {
                  const src = resolveMobileStickerSrc(st.src);
                  if (!src) return null;
                  return (
                    <div
                      key={st.id}
                      className={`${styles.stickerItem} ${selectedStickerId === st.id ? styles.stickerSelected : ''}`}
                      style={{
                        left: `${st.x}%`,
                        top: `${st.y}%`,
                        width: st.size,
                        height: st.size,
                        transform: `translate(-50%, -50%) rotate(${st.rotation}deg)`,
                      }}
                      onPointerDown={(e) => handleStickerPointerDown(e, st)}
                      onPointerMove={handleStickerPointerMove}
                      onPointerUp={() => handleStickerPointerUp(st)}
                    >
                      <img src={src} alt="" className={styles.stickerImg} draggable={false} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Action Bar */}
      {isVisitorMode ? (
        <footer className={styles.bottomBar} data-theme-immune="true">
          <span className={styles.visitorTag}>@{displayUsername}</span>
          <div className={styles.visitorBtns}>
            {visitorProfile && profileHasAppearance(visitorProfile as unknown as Record<string, unknown>) && (
              <button
                type="button"
                className={styles.dockBtn}
                disabled={stealingVibe}
                onClick={() => void handleTryVibe()}
              >
                {stealingVibe ? '…' : '✦ Try Vibe'}
              </button>
            )}
            <Link to="/signup" className={styles.ctaLink}>
              Create yours
            </Link>
          </div>
        </footer>
      ) : (
        <footer className={styles.bottomBar} data-theme-immune="true">
          <button type="button" className={styles.dockBtnPrimary} onClick={() => setShowAddSheet(true)}>
            + Add
          </button>
          <button
            type="button"
            className={`${styles.dockBtn} ${editMode ? styles.dockBtnActive : ''}`}
            onClick={() => {
              setEditMode((v) => !v);
              setSelectedBlockId(null);
              setSelectedStickerId(null);
            }}
          >
            {editMode ? '✓ Done' : '✎ Edit'}
          </button>
          {!embeddedPreview && (
            <button
              type="button"
              className={styles.dockBtn}
              onClick={() =>
                setViewerSheet({
                  windowId: 'mobile-messenger',
                  title: 'Messages',
                  contentType: 'messenger',
                })
              }
            >
              Chat{socialUnread > 0 ? ` (${socialUnread > 99 ? '99+' : socialUnread})` : ''}
            </button>
          )}
          <button type="button" className={styles.dockBtn} onClick={() => setShowStyleSheet(true)}>
            Style
          </button>
          {!embeddedPreview && (
            <button
              type="button"
              className={styles.dockBtn}
              onClick={() =>
                setViewerSheet({
                  windowId: 'mobile-share',
                  title: 'Share',
                  contentType: 'share-dialog',
                })
              }
            >
              Share
            </button>
          )}
        </footer>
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

      {/* Touch-First Full-Height Viewer Sheet (Holiday Tree, Guestbook, Notes, Video, Messenger, etc.) */}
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
                        : [...cur.blocks, defaultBlockForItem(item, cur.blocks.length)],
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

      {/* One-Thumb Block / Sticker Editor Sheet */}
      {editMode && (selectedBlock || selectedSticker) && (
        <MobileBlockEditorSheet
          block={selectedBlock}
          blockIndex={selectedBlockIdx}
          totalBlocks={layout.blocks.length}
          linkedItem={selectedBlock?.itemId ? itemById.get(selectedBlock.itemId) : undefined}
          sticker={selectedSticker}
          onUpdateBlock={
            selectedBlock
              ? (patch) =>
                  mutateLayout((cur) => ({
                    ...cur,
                    blocks: cur.blocks.map((b) => (b.id === selectedBlock.id ? { ...b, ...patch } : b)),
                  }))
              : undefined
          }
          onMoveBlock={
            selectedBlock
              ? (delta) =>
                  mutateLayout((cur) => {
                    const idx = cur.blocks.findIndex((b) => b.id === selectedBlock.id);
                    const target = idx + delta;
                    if (idx < 0 || target < 0 || target >= cur.blocks.length) return cur;
                    const copy = [...cur.blocks];
                    const [moved] = copy.splice(idx, 1);
                    copy.splice(target, 0, moved);
                    return { ...cur, blocks: copy };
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
                }
              : undefined
          }
          onToggleItemPublic={(item) => void updateItem(item.id, { isPublic: !item.isPublic })}
          onUpdateSticker={
            selectedSticker
              ? (patch) =>
                  mutateLayout((cur) => ({
                    ...cur,
                    stickers: (cur.stickers ?? []).map((s) =>
                      s.id === selectedSticker.id ? { ...s, ...patch } : s
                    ),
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
            setSelectedBlockId(null);
            setSelectedStickerId(null);
          }}
        />
      )}

      {/* + Add Block / Upload / Sticker Sheet */}
      {showAddSheet && !isVisitorMode && (
        <MobileAddBlockSheet
          allItems={items}
          pinnedItemIds={pinnedItemIds}
          onUploadPhoto={handleUploadPhotoBlock}
          onUploadAudio={handleUploadAudioBlock}
          onAddMusicModule={() => {
            const newId = `music-${Date.now()}`;
            mutateLayout((cur) => ({
              ...cur,
              blocks: [
                ...cur.blocks,
                { id: newId, kind: 'music-deck', colSpan: 3, rowSpan: 2, shape: 'window' },
              ],
            }));
            showToast('Music module added');
          }}
          onAddStatusCard={() => {
            const newId = `status-${Date.now()}`;
            mutateLayout((cur) => ({
              ...cur,
              blocks: [
                ...cur.blocks,
                {
                  id: newId,
                  kind: 'status',
                  colSpan: 1,
                  rowSpan: 2,
                  shape: 'rect',
                  caption: `@${displayUsername}\n✦`,
                },
              ],
            }));
            setEditMode(true);
            setSelectedBlockId(newId);
          }}
          onCreateFolder={handleCreateFolderBlock}
          onCreateStickyNote={handleCreateStickyNoteBlock}
          onCreateLink={handleCreateLinkBlock}
          onCreateWidget={handleCreateWidgetBlock}
          onPinExistingItem={(item) => {
            mutateLayout((cur) => ({
              ...cur,
              blocks: [...cur.blocks, defaultBlockForItem(item, cur.blocks.length)],
            }));
            showToast(`Pinned "${item.name}"`);
          }}
          onAddStickerOverlay={(src) => {
            const newId = `st-${Date.now()}`;
            mutateLayout((cur) => ({
              ...cur,
              stickers: [
                ...(cur.stickers ?? []),
                { id: newId, src, x: 50, y: 35, size: 64, rotation: -6 },
              ],
            }));
            setEditMode(true);
            setSelectedStickerId(newId);
            showToast('Sticker placed — drag anywhere!');
          }}
          onClose={() => setShowAddSheet(false)}
        />
      )}

      {/* Mobile Style & Theme Sheet */}
      {showStyleSheet && !isVisitorMode && (
        <MobileStyleSheet
          layout={layout}
          onUpdateLayoutStyle={(patch) => mutateLayout((cur) => ({ ...cur, ...patch }))}
          onApplyThemePreset={handleApplyThemePreset}
          onUploadWallpaper={handleUploadWallpaper}
          onResetAutoLayout={() => {
            commitMobileLayout(null);
            showToast('Reset to smart auto-layout');
          }}
          onOpenFullAppearance={() => {
            setShowStyleSheet(false);
            setViewerSheet({
              windowId: 'mobile-appearance',
              title: 'Appearance',
              contentType: 'appearance',
            });
          }}
          onClose={() => setShowStyleSheet(false)}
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
