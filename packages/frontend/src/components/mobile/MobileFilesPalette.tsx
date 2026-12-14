/**
 * MobileFilesPalette — Draggable Files, Modules, and Stickers palette.
 *
 * Works in two layouts:
 * - `mode="sidebar"` inside Desktop's Mobile Layout Studio (drag directly onto phone!)
 * - `mode="tray"` as a compact floating bottom tray on real phones (drags upward onto
 *   the live board above, smoothly fading out of the way while dragging).
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import type { DesktopItem, MobileBlockPreset } from '../../types';
import {
  getAuthToken,
  getCachedFileToken,
  getFileUrl,
  getStickerBookAssetUrl,
} from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { useStickerBookStore } from '../../stores/stickerBookStore';
import { STARTER_STICKERS, getStickerArtworkUrl } from '../../utils/stickerCatalog';
import {
  AudioFileIcon,
  FolderIcon,
  ImageFileIcon,
  LinkIcon,
  PDFFileIcon,
  TextFileIcon,
  VideoFileIcon,
  WidgetIcon,
} from '../icons/PixelIcons';
import {
  IconEmbed,
  IconFolder,
  IconGuestbook,
  IconHeading,
  IconLink,
  IconMusic,
  IconNote,
  IconStatus,
  IconTree,
} from './MobileIcons';
import { useFileTokenVersion } from '../../hooks/useFileToken';
import { defaultBlockForItem, resolveMobileStickerSrc } from './mobileLayout';
import {
  startPalettePointerGesture,
  subscribePaletteDrag,
  type ActivePaletteDrag,
  type MobilePaletteDragPayload,
} from './mobileDragState';
import styles from './MobileFilesPalette.module.css';

interface MobileFilesPaletteProps {
  mode: 'sidebar' | 'tray';
  items: DesktopItem[];
  pinnedItemIds: Set<string>;
  presets?: MobileBlockPreset[];
  defaultPresetId?: string;
  onSelectDefaultPreset?: (presetId: string | undefined) => void;
  targetCellLabel?: string;
  onQuickAddPayload: (payload: MobilePaletteDragPayload) => void;
  onUploadFiles: (files: FileList) => Promise<void>;
  onClose?: () => void;
}

function ItemThumb({ item }: { item: DesktopItem }) {
  if (item.type === 'image' && item.r2Key) {
    return (
      <img
        src={getFileUrl(item.r2Key)}
        alt=""
        className={styles.thumbImg}
        loading="lazy"
        draggable={false}
      />
    );
  }
  if (item.type === 'video' && item.r2Key) {
    const awaitingToken = Boolean(getAuthToken()) && !getCachedFileToken();
    if (awaitingToken) return <VideoFileIcon size={22} />;
    const src = `${getFileUrl(item.r2Key)}#t=0.1`;
    return (
      <video
        key={src}
        src={src}
        className={styles.thumbImg}
        muted
        playsInline
        preload="metadata"
      />
    );
  }
  switch (item.type) {
    case 'folder':
      return <FolderIcon size={22} />;
    case 'audio':
      return <AudioFileIcon size={22} />;
    case 'video':
      return <VideoFileIcon size={22} />;
    case 'pdf':
      return <PDFFileIcon size={22} />;
    case 'link':
      return <LinkIcon size={22} />;
    case 'widget':
      return <WidgetIcon size={22} />;
    case 'image':
      return <ImageFileIcon size={22} />;
    default:
      return <TextFileIcon size={22} />;
  }
}

type ModuleIconId =
  | 'music'
  | 'heading'
  | 'embed'
  | 'status'
  | 'folder'
  | 'note'
  | 'link'
  | 'tree'
  | 'guestbook';

function ModuleIconSvg({ id }: { id: ModuleIconId }) {
  switch (id) {
    case 'music':
      return <IconMusic size={15} />;
    case 'heading':
      return <IconHeading size={15} />;
    case 'embed':
      return <IconEmbed size={15} />;
    case 'status':
      return <IconStatus size={15} />;
    case 'folder':
      return <IconFolder size={15} />;
    case 'note':
      return <IconNote size={15} />;
    case 'link':
      return <IconLink size={15} />;
    case 'tree':
      return <IconTree size={15} />;
    case 'guestbook':
      return <IconGuestbook size={15} />;
  }
}

const MODULE_ITEMS: ReadonlyArray<{
  icon: ModuleIconId;
  title: string;
  size: string;
  payload: MobilePaletteDragPayload;
}> = [
  {
    icon: 'heading',
    title: 'Heading / Text',
    size: '4×1',
    payload: { kind: 'heading', colSpan: 4, rowSpan: 1, label: 'Heading' },
  },
  {
    icon: 'embed',
    title: 'Spotify / YouTube',
    size: '4×2',
    payload: { kind: 'embed', colSpan: 4, rowSpan: 2, label: 'Embed' },
  },
  {
    icon: 'music',
    title: 'Music Deck',
    size: '3×2',
    payload: { kind: 'music-deck', colSpan: 3, rowSpan: 2, label: 'Music Deck' },
  },
  {
    icon: 'status',
    title: 'Status / Blurb',
    size: '1×2',
    payload: { kind: 'status', colSpan: 1, rowSpan: 2, label: 'Status' },
  },
  {
    icon: 'folder',
    title: 'New Folder',
    size: '2×2',
    payload: { kind: 'new-folder', colSpan: 2, rowSpan: 2, label: 'Folder' },
  },
  {
    icon: 'note',
    title: 'Sticky Note',
    size: '2×2',
    payload: { kind: 'new-note', colSpan: 2, rowSpan: 2, label: 'Sticky Note' },
  },
  {
    icon: 'link',
    title: 'Link Tile',
    size: '2×1',
    payload: { kind: 'new-link', colSpan: 2, rowSpan: 1, label: 'Link' },
  },
  {
    icon: 'tree',
    title: 'Holiday Tree',
    size: '2×2',
    payload: { kind: 'new-tree', colSpan: 2, rowSpan: 2, label: 'Holiday Tree' },
  },
  {
    icon: 'guestbook',
    title: 'Guestbook',
    size: '4×2',
    payload: { kind: 'new-guestbook', colSpan: 4, rowSpan: 2, label: 'Guestbook' },
  },
];

export function MobileFilesPalette({
  mode,
  items,
  pinnedItemIds,
  presets = [],
  defaultPresetId,
  onSelectDefaultPreset,
  targetCellLabel,
  onQuickAddPayload,
  onUploadFiles,
  onClose,
}: MobileFilesPaletteProps) {
  const [tab, setTab] = useState<'files' | 'modules' | 'stickers'>('files');
  const [query, setQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const [activeDrag, setActiveDrag] = useState<ActivePaletteDrag | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const userUid = useAuthStore((s) => s.user?.uid);
  useFileTokenVersion();
  const customStickers = useStickerBookStore((s) => s.customStickers);
  const airdrops = useStickerBookStore((s) => s.airdrops);
  const hydrateStickers = useStickerBookStore((s) => s.hydrateForUser);

  useEffect(() => {
    if (tab === 'stickers') {
      void hydrateStickers(userUid);
    }
  }, [tab, hydrateStickers, userUid]);

  useEffect(() => {
    return subscribePaletteDrag((d) => setActiveDrag(d));
  }, []);

  const fileItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((it) => !it.isTrashed && it.type !== 'sticker')
      .filter((it) => (!q ? true : it.name.toLowerCase().includes(q) || it.type.toLowerCase().includes(q)))
      .sort((a, b) => {
        // Show unpinned root items first, then pinned
        const aPin = pinnedItemIds.has(a.id) ? 1 : 0;
        const bPin = pinnedItemIds.has(b.id) ? 1 : 0;
        if (aPin !== bPin) return aPin - bPin;
        return b.updatedAt - a.updatedAt;
      });
  }, [items, query, pinnedItemIds]);

  const handleUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      await onUploadFiles(files);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const isTrayFaded = mode === 'tray' && activeDrag !== null;

  return (
    <aside
      className={`${styles.palette} ${mode === 'sidebar' ? styles.sidebar : styles.tray} ${isTrayFaded ? styles.trayDragging : ''}`}
      aria-label="Drag files and blocks onto board"
      data-theme-immune="true"
    >
      <input
        ref={uploadInputRef}
        type="file"
        multiple
        accept="image/*,audio/*,video/*,.pdf,.txt,.md"
        className={styles.hiddenInput}
        onChange={(e) => void handleUploadChange(e)}
      />

      <div className={styles.header}>
        <div className={styles.tabs} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'files'}
            className={`${styles.tab} ${tab === 'files' ? styles.tabActive : ''}`}
            onClick={() => setTab('files')}
          >
            Files ({fileItems.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'modules'}
            className={`${styles.tab} ${tab === 'modules' ? styles.tabActive : ''}`}
            onClick={() => setTab('modules')}
          >
            Modules
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'stickers'}
            className={`${styles.tab} ${tab === 'stickers' ? styles.tabActive : ''}`}
            onClick={() => setTab('stickers')}
          >
            Stickers
          </button>
        </div>

        {mode === 'tray' && (
          <div className={styles.headerActions}>
            <button
              type="button"
              className={styles.uploadBtn}
              disabled={uploading}
              onClick={() => uploadInputRef.current?.click()}
              title="Upload photo, audio, or file"
            >
              {uploading ? '…' : '+ Upload'}
            </button>
            {onClose && (
              <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close tray">
                ×
              </button>
            )}
          </div>
        )}
      </div>

      {mode === 'sidebar' && (
        <div className={styles.sidebarUploadRow}>
          <button
            type="button"
            className={styles.uploadBtnFull}
            disabled={uploading}
            onClick={() => uploadInputRef.current?.click()}
          >
            {uploading ? 'Uploading…' : '+ Upload Photo, Music, or File'}
          </button>
        </div>
      )}

      {presets.length > 0 && onSelectDefaultPreset && (
        <div className={styles.presetStrip} aria-label="Auto-apply style preset for new blocks">
          <span className={styles.presetStripLabel}>New style:</span>
          <button
            type="button"
            className={`${styles.presetPill} ${!defaultPresetId ? styles.presetPillActive : ''}`}
            onClick={() => onSelectDefaultPreset(undefined)}
          >
            Auto
          </button>
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`${styles.presetPill} ${defaultPresetId === p.id ? styles.presetPillActive : ''}`}
              onClick={() => onSelectDefaultPreset(defaultPresetId === p.id ? undefined : p.id)}
              title={`Automatically style new dropped items with "${p.name}"`}
            >
              <span
                className={styles.presetPillDot}
                style={{
                  background: p.bgColor || '#f1f5f9',
                  borderColor: p.borderColor || p.accentColor || '#64748b',
                }}
              />
              <span>{p.name}</span>
            </button>
          ))}
        </div>
      )}

      <div className={styles.hintRow}>
        <span>
          {targetCellLabel
            ? `Placing at ${targetCellLabel} — drag anywhere or tap`
            : 'Drag any item onto the grid to place it where you want'}
        </span>
      </div>

      {tab === 'files' && (
        <>
          <div className={styles.searchRow}>
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Search your files…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className={styles.scrollList}>
            {fileItems.length === 0 ? (
              <div className={styles.empty}>
                No files yet — click <strong>+ Upload</strong> to add photos or music.
              </div>
            ) : (
              <div className={mode === 'sidebar' ? styles.fileGridSidebar : styles.fileGridTray}>
                {fileItems.map((item) => {
                  const def = defaultBlockForItem(item);
                  const pinned = pinnedItemIds.has(item.id);
                  const payload: MobilePaletteDragPayload = {
                    kind: 'item',
                    item,
                    colSpan: def.colSpan,
                    rowSpan: def.rowSpan,
                    label: item.name,
                    thumbSrc: item.type === 'image' && item.r2Key ? getFileUrl(item.r2Key) : undefined,
                  };
                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      className={`${styles.dragTile} ${pinned ? styles.dragTilePinned : ''}`}
                      onPointerDown={(e) =>
                        startPalettePointerGesture(e, payload, () => onQuickAddPayload(payload))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onQuickAddPayload(payload);
                        }
                      }}
                      title={`Drag "${item.name}" onto the board (or click to add)`}
                    >
                      <div className={styles.thumbBox}>
                        <ItemThumb item={item} />
                      </div>
                      <div className={styles.tileMeta}>
                        <span className={styles.tileName}>{item.name}</span>
                        <span className={styles.tileSub}>
                          {item.type}
                          {pinned ? ' · on board' : ''}
                        </span>
                      </div>
                      <span className={styles.gripDots} aria-hidden="true">⋮⋮</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'modules' && (
        <div className={styles.scrollList}>
          <div className={styles.moduleGrid}>
            {MODULE_ITEMS.map((m) => (
              <div
                key={m.title}
                role="button"
                tabIndex={0}
                className={styles.moduleTile}
                onPointerDown={(e) =>
                  startPalettePointerGesture(e, m.payload, () => onQuickAddPayload(m.payload))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onQuickAddPayload(m.payload);
                  }
                }}
              >
                <span className={styles.moduleIcon} aria-hidden="true">
                  <ModuleIconSvg id={m.icon} />
                </span>
                <div className={styles.tileMeta}>
                  <span className={styles.tileName}>{m.title}</span>
                  <span className={styles.tileSub}>{m.size} grid</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'stickers' && (
        <div className={styles.scrollList}>
          {customStickers.length > 0 && (
            <div className={styles.stickerGroup}>
              <div className={styles.groupLabel}>My Sticker Book</div>
              <div className={styles.stickerGrid}>
                {customStickers.map((st) => {
                  const previewUrl = st.dataUrl || getStickerBookAssetUrl(st.url);
                  const payload: MobilePaletteDragPayload = {
                    kind: 'sticker',
                    src: st.url,
                    previewUrl,
                    label: st.label,
                  };
                  return (
                    <div
                      key={st.id}
                      role="button"
                      tabIndex={0}
                      className={styles.stickerTile}
                      title={`Drag ${st.label} onto your board`}
                      onPointerDown={(e) =>
                        startPalettePointerGesture(e, payload, () => onQuickAddPayload(payload))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onQuickAddPayload(payload);
                        }
                      }}
                    >
                      <img src={previewUrl} alt={st.label} draggable={false} />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {airdrops.length > 0 && (
            <div className={styles.stickerGroup}>
              <div className={styles.groupLabel}>Airdrops</div>
              <div className={styles.stickerGrid}>
                {airdrops.map((st) => {
                  const previewUrl = resolveMobileStickerSrc(st.artworkId);
                  if (!previewUrl) return null;
                  const payload: MobilePaletteDragPayload = {
                    kind: 'sticker',
                    src: st.artworkId,
                    previewUrl,
                    label: st.label,
                  };
                  return (
                    <div
                      key={st.id}
                      role="button"
                      tabIndex={0}
                      className={styles.stickerTile}
                      title={`Drag ${st.label} onto your board`}
                      onPointerDown={(e) =>
                        startPalettePointerGesture(e, payload, () => onQuickAddPayload(payload))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onQuickAddPayload(payload);
                        }
                      }}
                    >
                      <img src={previewUrl} alt={st.label} draggable={false} />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className={styles.stickerGroup}>
            <div className={styles.groupLabel}>Classics</div>
            <div className={styles.stickerGrid}>
              {STARTER_STICKERS.map((st) => {
                const previewUrl = getStickerArtworkUrl(st.id) || '';
                const payload: MobilePaletteDragPayload = {
                  kind: 'sticker',
                  src: st.id,
                  previewUrl,
                  label: st.label,
                };
                return (
                  <div
                    key={st.id}
                    role="button"
                    tabIndex={0}
                    className={styles.stickerTile}
                    title={`Drag ${st.label} onto your board`}
                    onPointerDown={(e) =>
                      startPalettePointerGesture(e, payload, () => onQuickAddPayload(payload))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onQuickAddPayload(payload);
                      }
                    }}
                  >
                    <img src={previewUrl} alt={st.label} draggable={false} />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
