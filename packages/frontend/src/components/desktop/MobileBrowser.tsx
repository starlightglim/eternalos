/**
 * MobileBrowser — Touch-first personal desktop UI for mobile devices (<768px)
 *
 * Supports both Owner mode (quick Appearance, Share, Bazaar, and New Note bar)
 * and Visitor mode (/@username header, owner bio & profile links, themed
 * backdrop, and Grid/List switching).
 */

import { useState, useCallback, useMemo, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { openExternalUrl } from '../../utils/safeUrl';
import { openAppearance } from '../../utils/openAppearance';
import { openMessengerWindow } from '../../utils/openMessenger';
import { useDesktopStore } from '../../stores/desktopStore';
import { useWindowStore } from '../../stores/windowStore';
import { useAuthStore } from '../../stores/authStore';
import { useAppearanceStore, profileHasAppearance } from '../../stores/appearanceStore';
import { useSocialStore } from '../../stores/socialStore';
import { useFileTokenVersion } from '../../hooks/useFileToken';
import { setPendingRice } from '../../estheme/pendingRice';
import { EffectsOverlay } from '../../effects/EffectsOverlay';
import { EternalLogoMark } from '../menubar/EternalLogoMark';
import { RoomSoundtrackPill } from '../menubar/RoomSoundtrackPill';
import {
  buildWindowFrameBorderImage,
  getBuiltinStickerDataUrl,
  type WindowFramePattern,
} from '../../utils/decorativeFrames';
import { getStickerArtworkUrl } from '../../utils/stickerCatalog';
import { WindowManager } from '../window';
import {
  FolderIcon,
  TextFileIcon,
  ImageFileIcon,
  LinkIcon,
  AudioFileIcon,
  VideoFileIcon,
  PDFFileIcon,
  WidgetIcon,
} from '../icons/PixelIcons';
import { renderCustomIcon, CUSTOM_ICON_LIBRARY, type CustomIconId } from '../icons/customIconUtils';
import { getDefaultTypeIconValue, renderDefaultTypeIconValue } from '../icons/defaultTypeIcons';
import { getCustomIconUrl, getWallpaperUrl, getFileUrl, getCSSAssetUrl } from '../../services/api';
import type { SavedWindowState } from '../../services/desktop';
import type { DesktopItem, UserProfile, WindowStyleOverride } from '../../types';
import { mobileTapAction, visibleMobileItems } from './mobileItems';
import styles from './MobileBrowser.module.css';

interface MobileBrowserProps {
  isVisitorMode?: boolean;
  visitorItems?: DesktopItem[];
  visitorSavedWindows?: SavedWindowState[];
  visitorProfile?: UserProfile;
  username?: string;
  ownerUid?: string;
  /** Overrides the desktop store's loading flag (e.g. a page that fetches its own items). */
  loading?: boolean;
  /** Message shown instead of the list when the items couldn't be loaded. */
  error?: string | null;
  onRetry?: () => void;
}

export function MobileBrowser({
  isVisitorMode = false,
  visitorItems,
  visitorSavedWindows,
  visitorProfile,
  username,
  ownerUid,
  loading: loadingProp,
  error,
  onRetry,
}: MobileBrowserProps) {
  const storeItems = useDesktopStore((s) => s.items);
  const storeLoading = useDesktopStore((s) => s.loading);
  const addItem = useDesktopStore((s) => s.addItem);
  const openWindow = useWindowStore((s) => s.openWindow);
  const storeWindows = useWindowStore((s) => s.windows);
  const authProfile = useAuthStore((s) => s.profile);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const appearance = useAppearanceStore((s) => s.appearance);
  const socialUnread = useSocialStore((s) => s.totalUnread);
  const refreshSocialOverview = useSocialStore((s) => s.refreshOverview);
  const navigate = useNavigate();
  useFileTokenVersion();
  const [stealingVibe, setStealingVibe] = useState(false);

  // Poll Messenger unread counts in owner mode on mobile (MenuBar isn't mounted here)
  useEffect(() => {
    if (isVisitorMode || !user) return;
    void refreshSocialOverview();
    const timer = window.setInterval(() => {
      void refreshSocialOverview();
    }, 25000);
    return () => window.clearInterval(timer);
  }, [isVisitorMode, user, refreshSocialOverview]);

  const activeProfile = isVisitorMode ? visitorProfile : authProfile;
  const designTokens = appearance.designTokens ?? activeProfile?.designTokens ?? {};
  const centerBanner =
    typeof designTokens['menuBar.centerText'] === 'string' ? designTokens['menuBar.centerText'].trim() : '';
  const brandIconVal =
    typeof designTokens['menuBar.brandIcon'] === 'string' ? designTokens['menuBar.brandIcon'].trim() : '';
  const wallpaperTileSize = Number(designTokens['desktop.wallpaper.tileSize']) || 0;
  const framePattern = String(designTokens['window.frame.pattern'] ?? 'none') as WindowFramePattern;
  const stickerRaw = typeof designTokens['window.sticker'] === 'string' ? designTokens['window.sticker'].trim() : '';

  const showcaseBorderImg = useMemo(() => {
    if (!framePattern || framePattern === 'none') return null;
    return buildWindowFrameBorderImage(framePattern, {
      accent: appearance.accentColor ?? activeProfile?.accentColor,
      border: appearance.windowBorderColor ?? activeProfile?.windowBorderColor,
      bg: appearance.titleBarBgColor ?? appearance.windowBgColor,
    });
  }, [framePattern, appearance, activeProfile]);

  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [breadcrumbs, setBreadcrumbs] = useState<{ id: string | null; name: string }[]>([
    { id: null, name: 'Desktop' },
  ]);
  const [notice, setNotice] = useState<string | null>(null);

  // Use visitor items if in visitor mode, otherwise store items
  const items = isVisitorMode && visitorItems ? visitorItems : storeItems;
  const loading = loadingProp ?? (!isVisitorMode && storeLoading);

  // Items in the current folder (no trash, no stickers), folders first
  const sortedItems = useMemo(() => visibleMobileItems(items, currentFolderId), [items, currentFolderId]);
  const currentFolderName = breadcrumbs[breadcrumbs.length - 1]?.name || 'this folder';

  // Wallpaper styling matching desktop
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

  // Map per-window style overrides (Polaroid, corner stickers, tilt) from saved/open windows
  const windowOverridesByItemId = useMemo(() => {
    const map = new Map<string, WindowStyleOverride>();
    const list = isVisitorMode ? visitorSavedWindows ?? [] : storeWindows;
    for (const w of list) {
      if (w.contentId && w.styleOverride) {
        map.set(w.contentId, w.styleOverride);
      }
    }
    return map;
  }, [isVisitorMode, visitorSavedWindows, storeWindows]);

  const openWindowIds = useMemo(() => {
    const set = new Set<string>();
    const list = isVisitorMode ? visitorSavedWindows ?? [] : storeWindows;
    for (const w of list) {
      if (w.contentId) set.add(w.contentId);
    }
    return set;
  }, [isVisitorMode, visitorSavedWindows, storeWindows]);

  const resolveCardStickerUrl = useCallback(
    (override?: WindowStyleOverride): string | null => {
      if (override?.sticker === 'none') return null;
      const raw = override?.sticker?.trim() || stickerRaw;
      if (!raw) return null;
      if (raw.startsWith('builtin:')) {
        return getStickerArtworkUrl(
          raw,
          override?.titleBg ?? appearance.accentColor ?? activeProfile?.accentColor,
          override?.borderColor ?? appearance.windowBorderColor ?? activeProfile?.windowBorderColor
        );
      }
      if (raw.startsWith('/api/') || raw.startsWith('https://') || raw.startsWith('http://')) {
        return getCSSAssetUrl(raw);
      }
      return null;
    },
    [stickerRaw, appearance, activeProfile]
  );

  // Featured visual collage items shown as a swipeable showcase strip at desktop root
  // Items open on desktop appear first so the mobile showcase mirrors the user's staged collage.
  const showcaseItems = useMemo(() => {
    if (currentFolderId !== null) return [];
    return items
      .filter((i) => !i.isTrashed && (i.type === 'image' || i.type === 'widget' || i.type === 'text'))
      .sort((a, b) => Number(openWindowIds.has(b.id)) - Number(openWindowIds.has(a.id)))
      .slice(0, 8);
  }, [items, currentFolderId, openWindowIds]);

  const handleTryVibe = useCallback(async () => {
    if (!visitorProfile || stealingVibe) return;
    setStealingVibe(true);
    try {
      const { exportCurrentTheme } = await import('../../utils/exportTheme');
      const result = await exportCurrentTheme(visitorProfile, {
        name: `${visitorProfile.username}'s vibe`,
        autoDownload: !user,
      });
      if (user) {
        setPendingRice(result.blob, result.filename);
        navigate('/desktop');
      }
    } catch (err) {
      console.error('Failed to try mobile vibe:', err);
    } finally {
      setStealingVibe(false);
    }
  }, [visitorProfile, stealingVibe, user, navigate]);

  const navigateToFolder = useCallback((folder: DesktopItem) => {
    setCurrentFolderId(folder.id);
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
  }, []);

  const navigateToBreadcrumb = useCallback(
    (index: number) => {
      const crumb = breadcrumbs[index];
      setCurrentFolderId(crumb.id);
      setBreadcrumbs((prev) => prev.slice(0, index + 1));
    },
    [breadcrumbs]
  );

  const handleItemTap = useCallback(
    (item: DesktopItem) => {
      setNotice(null);
      const action = mobileTapAction(item, window.innerWidth, window.innerHeight);
      switch (action.kind) {
        case 'folder':
          navigateToFolder(item);
          break;
        case 'link':
          openExternalUrl(action.url);
          break;
        case 'window':
          openWindow(action.window);
          break;
        case 'unsupported':
          setNotice(action.message);
          break;
      }
    },
    [navigateToFolder, openWindow]
  );

  // Owner quick actions
  const handleQuickNewNote = useCallback(async () => {
    const now = Date.now();
    const tempId = `text-${now}`;
    const created = await addItem({
      id: tempId,
      type: 'text',
      name: 'New Note.md',
      parentId: currentFolderId,
      position: { x: 0, y: sortedItems.length },
      isPublic: false,
      textContent: '',
      createdAt: now,
      updatedAt: now,
    });
    if (!created) return;
    openWindow({
      id: `mobile-text-${created.id}`,
      title: created.name,
      position: { x: 0, y: 0 },
      size: { width: window.innerWidth, height: window.innerHeight - 96 },
      minimized: false,
      maximized: true,
      contentType: 'markdown',
      contentId: created.id,
    });
  }, [addItem, currentFolderId, sortedItems.length, openWindow]);

  const handleOpenBazaar = useCallback(() => {
    openWindow({
      id: 'bazaar-window',
      title: 'Bazaar',
      position: { x: 0, y: 0 },
      size: { width: window.innerWidth, height: window.innerHeight - 96 },
      minimized: false,
      maximized: true,
      contentType: 'bazaar',
    });
  }, [openWindow]);

  const handleOpenShare = useCallback(() => {
    openWindow({
      id: 'share-window',
      title: 'Share Desktop',
      position: { x: 0, y: 0 },
      size: { width: window.innerWidth, height: window.innerHeight - 96 },
      minimized: false,
      maximized: true,
      contentType: 'share-dialog',
    });
  }, [openWindow]);

  const getItemIcon = (item: DesktopItem, size: number) => {
    const ext = item.name.includes('.') ? item.name.split('.').pop()?.toLowerCase() : '';
    if (item.customIcon) {
      if (item.customIcon.startsWith('upload:')) {
        return (
          <img
            src={getCustomIconUrl(item.customIcon)}
            alt=""
            width={size}
            height={size}
            style={{ borderRadius: 7, objectFit: 'cover' }}
          />
        );
      } else if (CUSTOM_ICON_LIBRARY[item.customIcon as CustomIconId]) {
        return renderCustomIcon(item.customIcon, size);
      }
    }

    const defaultVal = getDefaultTypeIconValue(appearance.designTokens, item.type);
    const defaultNode = defaultVal ? renderDefaultTypeIconValue(defaultVal, size, item.name) : null;
    if (defaultNode) return defaultNode;

    switch (item.type) {
      case 'folder':
        return <FolderIcon size={size} />;
      case 'image':
        return <ImageFileIcon size={size} />;
      case 'video':
        return <VideoFileIcon size={size} />;
      case 'audio':
        return <AudioFileIcon size={size} />;
      case 'pdf':
        return <PDFFileIcon size={size} />;
      case 'link':
        return <LinkIcon size={size} />;
      case 'widget':
        return <WidgetIcon size={size} />;
      case 'text':
      default:
        return (
          <TextFileIcon
            size={size}
            variant={
              ext === 'md' || ext === 'markdown'
                ? 'markdown'
                : ext === 'css' || ext === 'json' || ext === 'js' || ext === 'ts' || ext === 'html'
                  ? 'code'
                  : 'text'
            }
          />
        );
    }
  };

  const formatSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const displayTitle = isVisitorMode
    ? activeProfile?.displayName || `@${username}`
    : authProfile?.displayName || 'EternalOS';

  const renderMobileBrand = () => {
    if (brandIconVal.startsWith('builtin:')) {
      const src = getBuiltinStickerDataUrl(brandIconVal, appearance.accentColor, appearance.windowBorderColor);
      if (src) return <img src={src} alt="" width={18} height={18} style={{ objectFit: 'contain' }} />;
    }
    if (brandIconVal.startsWith('/api/') || brandIconVal.startsWith('https://') || brandIconVal.startsWith('http://')) {
      return <img src={getCSSAssetUrl(brandIconVal)} alt="" width={18} height={18} style={{ objectFit: 'contain' }} />;
    }
    if (brandIconVal) return <span style={{ fontSize: 15 }}>{brandIconVal.slice(0, 4)}</span>;
    return <EternalLogoMark size={16} />;
  };

  return (
    <div className={`${styles.container} user-desktop ${wallpaperClass}`} style={wallpaperStyle}>
      {/* Live desktop atmosphere effects (scanlines, stars, snow, CRT) */}
      <EffectsOverlay />

      {/* Header */}
      <header className={styles.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
            {renderMobileBrand()}
          </span>
          <div className={styles.headerTitle}>
            <span className={styles.headerPrimary}>{centerBanner || displayTitle}</span>
            {(username || authProfile?.username) && (
              <span className={styles.headerHandle}>@{username || authProfile?.username}</span>
            )}
          </div>
        </div>
        <div className={styles.headerActions}>
          <RoomSoundtrackPill visitorItems={isVisitorMode ? visitorItems : undefined} />
          <button
            type="button"
            className={styles.iconToggle}
            aria-label={viewMode === 'grid' ? 'Switch to list view' : 'Switch to grid view'}
            onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
          >
            {viewMode === 'grid' ? 'List' : 'Grid'}
          </button>
          {!isVisitorMode && (
            <button type="button" className={styles.logoutButton} onClick={() => logout()}>
              Log Out
            </button>
          )}
        </div>
      </header>

      {/* Visitor Profile Card (at root) */}
      {isVisitorMode && currentFolderId === null && activeProfile && (activeProfile.bio || (activeProfile.profileLinks && activeProfile.profileLinks.length > 0)) && (
        <section className={styles.profileBanner} aria-label="Desktop owner profile">
          {activeProfile.bio && <p className={styles.profileBio}>{activeProfile.bio}</p>}
          {activeProfile.profileLinks && activeProfile.profileLinks.length > 0 && (
            <div className={styles.profileLinks}>
              {activeProfile.profileLinks.slice(0, 4).map((link) => (
                <button
                  key={`${link.title}-${link.url}`}
                  type="button"
                  className={styles.profileLinkChip}
                  onClick={() => openExternalUrl(link.url)}
                >
                  {link.title}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Workspace area: holds breadcrumbs, items, and mobile window stage between header & footer */}
      <div className={styles.workspaceArea}>
      {/* Breadcrumb navigation */}
      <nav className={styles.breadcrumbs} aria-label="Folder path">
        {breadcrumbs.map((crumb, index) => (
          <span key={crumb.id ?? 'root'}>
            {index > 0 && <span className={styles.breadcrumbSep}>/</span>}
            <button
              type="button"
              className={styles.breadcrumbItem}
              onClick={() => navigateToBreadcrumb(index)}
              disabled={index === breadcrumbs.length - 1}
              aria-current={index === breadcrumbs.length - 1 ? 'page' : undefined}
              aria-label={`Open ${crumb.name}`}
            >
              {crumb.name}
            </button>
          </span>
        ))}
      </nav>

      {notice && (
        <div className={styles.notice} role="status" aria-live="polite">
          <span>{notice}</span>
          <button type="button" className={styles.noticeDismiss} onClick={() => setNotice(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      {/* Desktop Items (Collage Showcase + Grid/List) */}
      <div className={styles.itemScroll}>
        {!error && showcaseItems.length > 0 && currentFolderId === null && (
          <section className={styles.showcaseSection} aria-label="Featured items" data-theme-immune="true">
            <div className={styles.showcaseTrack}>
              {showcaseItems.map((item) => {
                const override = windowOverridesByItemId.get(item.id);
                const cardFrame = override?.frame;
                const cardSticker = resolveCardStickerUrl(override);
                const useGlobalFrame =
                  showcaseBorderImg && (!cardFrame || cardFrame === 'default');
                const cardStyle: React.CSSProperties = {
                  ...(useGlobalFrame
                    ? {
                        borderStyle: 'solid',
                        borderWidth: 10,
                        borderImageSource: showcaseBorderImg,
                        borderImageSlice: 16,
                        borderImageRepeat: 'round',
                        borderRadius: 0,
                      }
                    : {}),
                  ...(override?.tilt
                    ? { transform: `rotate(${Math.max(-4, Math.min(4, override.tilt * 0.6))}deg)` }
                    : {}),
                };
                return (
                <button
                  key={`showcase-${item.id}`}
                  type="button"
                  className={styles.showcaseCard}
                  data-window-frame={cardFrame && cardFrame !== 'default' ? cardFrame : undefined}
                  style={Object.keys(cardStyle).length > 0 ? cardStyle : undefined}
                  onClick={() => handleItemTap(item)}
                >
                  {cardFrame !== 'polaroid' && cardFrame !== 'frameless' && (
                    <div className={styles.showcaseCardBar}>
                      <span className={styles.showcaseCardTitle}>{item.name}</span>
                    </div>
                  )}
                  <div className={styles.showcaseCardBody}>
                    {item.type === 'image' && item.r2Key ? (
                      <img
                        src={getFileUrl(item.r2Key)}
                        alt={item.name}
                        className={styles.showcaseImg}
                        loading="lazy"
                      />
                    ) : item.type === 'text' ? (
                      <p className={styles.showcaseTextPreview}>
                        {(item.textContent || 'Tap to read…').slice(0, 110)}
                      </p>
                    ) : (
                      <div className={styles.showcaseWidgetBadge}>
                        {getItemIcon(item, 32)}
                        <span>{item.widgetType ? item.widgetType.replace('-', ' ') : 'Widget'}</span>
                      </div>
                    )}
                  </div>
                  {cardFrame === 'polaroid' && (
                    <div className={styles.showcasePolaroidCaption}>{item.name}</div>
                  )}
                  {cardSticker && (
                    <img
                      src={cardSticker}
                      alt=""
                      aria-hidden="true"
                      className={styles.showcaseSticker}
                    />
                  )}
                </button>
                );
              })}
            </div>
          </section>
        )}

        {error ? (
          <div className={styles.emptyState} role="alert">
            <strong>Couldn't load this desktop</strong>
            <p>{error}</p>
            {onRetry && (
              <button type="button" className={styles.retryButton} onClick={onRetry}>
                Try Again
              </button>
            )}
          </div>
        ) : loading && sortedItems.length === 0 ? (
          <div className={styles.emptyState} role="status" aria-live="polite" aria-busy="true">
            <strong>Loading…</strong>
          </div>
        ) : sortedItems.length === 0 ? (
          <div className={styles.emptyState} role="status" aria-live="polite">
            <strong>No items here yet</strong>
            <p>{currentFolderName} is empty</p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className={styles.itemGrid}>
            {sortedItems.map((item) => (
              <button
                type="button"
                key={item.id}
                className={styles.gridTile}
                onClick={() => handleItemTap(item)}
                aria-label={`${item.type === 'folder' ? 'Open folder' : 'Open'} ${item.name}`}
              >
                <div className={styles.gridTileIcon}>{getItemIcon(item, 32)}</div>
                <span className={styles.gridTileName}>{item.name}</span>
                {!isVisitorMode && item.isPublic && (
                  <span className={styles.publicDot} title="Public on /@username">
                    Public
                  </span>
                )}
              </button>
            ))}
          </div>
        ) : (
          <div className={styles.itemList}>
            {sortedItems.map((item) => (
              <button
                type="button"
                key={item.id}
                className={styles.item}
                onClick={() => handleItemTap(item)}
                aria-label={`${item.type === 'folder' ? 'Open folder' : 'Open'} ${item.name}`}
              >
                <div className={styles.itemIcon}>{getItemIcon(item, 24)}</div>
                <div className={styles.itemInfo}>
                  <span className={styles.itemName}>{item.name}</span>
                  <span className={styles.itemMeta}>
                    {item.type.toUpperCase()}
                    {item.fileSize ? ` · ${formatSize(item.fileSize)}` : ''}
                    {!isVisitorMode && item.isPublic ? ' · Public' : ''}
                  </span>
                </div>
                {item.type === 'folder' && <span className={styles.chevron}>›</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Window stage stays strictly between header and footer so windows never cover chrome */}
      <div className={styles.windowStage}>
        <WindowManager
          isVisitorMode={isVisitorMode}
          visitorItems={isVisitorMode ? visitorItems : undefined}
          ownerUid={isVisitorMode ? ownerUid : undefined}
        />
      </div>
      </div>

      {/* Bottom Action Bar */}
      {isVisitorMode ? (
        <footer className={styles.visitorFooter}>
          <span>@{username}</span>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {visitorProfile && profileHasAppearance(visitorProfile as unknown as Record<string, unknown>) && (
              <button
                type="button"
                className={styles.iconToggle}
                disabled={stealingVibe}
                onClick={() => void handleTryVibe()}
              >
                {stealingVibe ? 'Loading…' : '✦ Try Vibe'}
              </button>
            )}
            <Link to="/signup" className={styles.visitorCta}>
              Create yours
            </Link>
          </div>
        </footer>
      ) : (
        <footer className={styles.ownerBar} aria-label="Quick actions">
          <button type="button" className={styles.ownerBarBtn} onClick={handleQuickNewNote}>
            + Note
          </button>
          <button type="button" className={styles.ownerBarBtn} onClick={() => openMessengerWindow()}>
            <span>Chat</span>
            {socialUnread > 0 && (
              <span className={styles.barBadge}>{socialUnread > 99 ? '99+' : socialUnread}</span>
            )}
          </button>
          <button type="button" className={styles.ownerBarBtn} onClick={() => openAppearance()}>
            Style
          </button>
          <button type="button" className={styles.ownerBarBtn} onClick={handleOpenBazaar}>
            Bazaar
          </button>
          <button type="button" className={styles.ownerBarBtn} onClick={handleOpenShare}>
            Share
          </button>
        </footer>
      )}
    </div>
  );
}
