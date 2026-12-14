/**
 * MobileBoardBlock — Renders one modular tile on the 4-column mobile board.
 *
 * Supports 7 shapes (rect, rounded, circle, oval, polaroid, window, frameless),
 * 5 visual frame styles (inherit, retro, scrapbook, glass, minimal), optional
 * scrapbook tilt, live inline media/music/tree/note/folder previews, and Edit Mode.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  DesktopItem,
  GuestbookConfig,
  HolidayTreeConfig,
  LinkBoardConfig,
  MobileBlockStyle,
  MobileFontPreset,
  MobileLayoutBlock,
  MusicPlayerConfig,
  StickyNoteConfig,
} from '../../types';
import { getAuthToken, getCachedFileToken, getFileUrl } from '../../services/api';
import {
  FolderIcon,
  ImageFileIcon,
  LinkIcon,
  PDFFileIcon,
  TextFileIcon,
  VideoFileIcon,
  WidgetIcon,
} from '../icons/PixelIcons';
import { HolidayTreeCanvas } from '../widgets/HolidayTreeCanvas';
import { IconEmbed } from './MobileIcons';
import { MobileMusicModule } from './MobileMusicModule';
import {
  parseMobileEmbedUrl,
  resolveMobileStickerSrc,
  type PlayableMobileTrack,
} from './mobileLayout';
import styles from './MobileBoardBlock.module.css';

const FONT_STACKS: Record<MobileFontPreset, string> = {
  system: "-apple-system, BlinkMacSystemFont, 'Inter', sans-serif",
  retro: "var(--font-chicago, 'ChiKareGo2', monospace)",
  mono: "var(--font-monaco, 'Monaco', 'Courier New', monospace)",
  serif: "Georgia, 'Times New Roman', serif",
  rounded: "'SF Pro Rounded', ui-rounded, -apple-system, BlinkMacSystemFont, sans-serif",
};

interface MobileBoardBlockProps {
  block: MobileLayoutBlock;
  item?: DesktopItem;
  allItems: DesktopItem[];
  playableTracks: PlayableMobileTrack[];
  globalStyle: MobileBlockStyle;
  editMode: boolean;
  selected: boolean;
  dragging?: boolean;
  dragOffset?: { x: number; y: number } | null;
  isVisitorMode: boolean;
  onActivate: () => void;
  onDoubleActivate?: () => void;
  onDragPointerDown?: (e: React.PointerEvent) => void;
  onResizePointerDown?: (e: React.PointerEvent) => void;
}

function getDomain(url?: string): string {
  if (!url) return 'link';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function MobileBoardBlock({
  block,
  item,
  allItems,
  playableTracks,
  globalStyle,
  editMode,
  selected,
  dragging = false,
  dragOffset = null,
  isVisitorMode,
  onActivate,
  onDoubleActivate,
  onDragPointerDown,
  onResizePointerDown,
}: MobileBoardBlockProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoPlaying, setVideoPlaying] = useState(false);

  const awaitingFileToken =
    !isVisitorMode && Boolean(getAuthToken()) && !getCachedFileToken();
  const videoSrc =
    item?.type === 'video' && item.r2Key && !awaitingFileToken
      ? `${getFileUrl(item.r2Key)}#t=0.1`
      : null;

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !videoSrc) return;
    if (block.autoPlay && !editMode) {
      el.play()
        .then(() => setVideoPlaying(true))
        .catch(() => setVideoPlaying(false));
    } else if (editMode && !el.paused) {
      el.pause();
    }
  }, [block.autoPlay, editMode, videoSrc]);

  const toggleInlineVideo = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el || editMode) return;
    if (el.paused) {
      el.play().then(() => setVideoPlaying(true)).catch(() => setVideoPlaying(false));
    } else {
      el.pause();
      setVideoPlaying(false);
    }
  };

  const effectiveStyle: MobileBlockStyle =
    block.frameStyle && block.frameStyle !== 'inherit' ? block.frameStyle : globalStyle;

  // For folders, gather up to 3 preview images & child count
  const folderInfo = useMemo(() => {
    if (!item || item.type !== 'folder') return null;
    const children = allItems.filter(
      (c) => c.parentId === item.id && !c.isTrashed && (!isVisitorMode || c.isPublic)
    );
    const previewImgs = children
      .filter((c) => c.type === 'image' && c.r2Key)
      .slice(0, 3)
      .map((c) => getFileUrl(c.r2Key!));
    return { count: children.length, previewImgs };
  }, [item, allItems, isVisitorMode]);

  // For single audio item or music-player widget, scope its tracks (or fall back to all playable tracks)
  const blockTracks = useMemo<PlayableMobileTrack[]>(() => {
    if (block.kind === 'music-deck') return playableTracks;
    if (!item) return playableTracks;
    if (item.type === 'audio' && item.r2Key) {
      const own: PlayableMobileTrack = {
        id: `single-${item.id}`,
        title: item.name.replace(/\.[^.]+$/, ''),
        src: getFileUrl(item.r2Key),
      };
      const others = playableTracks.filter((t) => t.src !== own.src);
      return [own, ...others];
    }
    if (item.type === 'widget' && item.widgetType === 'music-player') {
      const cfg = item.widgetConfig as MusicPlayerConfig | undefined;
      const widgetTracks = (cfg?.tracks ?? [])
        .map((t, i) => ({
          id: `w-${item.id}-${i}`,
          title: t.title || 'Untitled Track',
          src: t.url || '',
        }))
        .filter((t) => Boolean(t.src));
      return widgetTracks.length > 0 ? widgetTracks : playableTracks;
    }
    return playableTracks;
  }, [block.kind, item, playableTracks]);

  const isMusicBlock =
    block.kind === 'music-deck' ||
    item?.type === 'audio' ||
    (item?.type === 'widget' && item.widgetType === 'music-player');

  const label =
    block.caption ||
    item?.name ||
    (block.kind === 'music-deck'
      ? 'Music'
      : block.kind === 'heading'
        ? 'Heading'
        : block.kind === 'embed'
          ? 'Embed'
          : 'Note');
  const showWindowBar = block.shape === 'window' && !isMusicBlock && block.kind !== 'heading';
  const showPolaroidFoot =
    block.shape === 'polaroid' && block.kind !== 'status' && block.kind !== 'heading';
  const isStatusPolaroid = block.shape === 'polaroid' && block.kind === 'status';
  const filterClass =
    block.imageFilter && block.imageFilter !== 'none'
      ? styles[`filter_${block.imageFilter}`]
      : '';
  const mediaFitStyle: React.CSSProperties | undefined =
    block.objectFit === 'contain' ? { objectFit: 'contain' } : undefined;

  const baseTransform = block.tilt ? `rotate(${block.tilt}deg)` : '';
  const dragTransform =
    dragging && dragOffset
      ? `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) scale(1.03) ${baseTransform}`.trim()
      : baseTransform || undefined;

  const gridStyle: React.CSSProperties = {
    gridColumn:
      typeof block.col === 'number'
        ? `${block.col} / span ${block.colSpan}`
        : `span ${block.colSpan}`,
    gridRow:
      typeof block.row === 'number'
        ? `${block.row} / span ${block.rowSpan}`
        : `span ${block.rowSpan}`,
    ...(dragTransform ? { transform: dragTransform } : {}),
  };

  const renderContent = () => {
    // 0. Freeform Heading / Typography block
    if (block.kind === 'heading') {
      const align = block.textAlign || 'center';
      const fontStyle: React.CSSProperties = {
        ...(block.fontFamily ? { fontFamily: FONT_STACKS[block.fontFamily] } : {}),
        ...(block.fontSize ? { fontSize: `${Math.max(10, Math.min(42, block.fontSize))}px` } : {}),
        textAlign: align,
      };
      const justifyAlign =
        align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center';
      return (
        <div className={styles.headingBody} style={{ alignItems: justifyAlign }}>
          <div className={styles.headingText} style={fontStyle}>
            {block.caption || (isVisitorMode ? '' : 'Tap to write a heading…')}
          </div>
        </div>
      );
    }

    // 0b. Spotify / YouTube / SoundCloud Embed block
    if (block.kind === 'embed') {
      const parsed = block.embedUrl ? parseMobileEmbedUrl(block.embedUrl) : null;
      if (parsed) {
        return (
          <div className={styles.embedWrap}>
            <iframe
              src={parsed.embedUrl}
              title={block.caption || `${parsed.provider} embed`}
              className={styles.embedFrame}
              sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
            />
            {editMode && <div className={styles.embedEditShield} aria-hidden="true" />}
          </div>
        );
      }
      return (
        <div className={styles.embedPlaceholder}>
          <IconEmbed size={24} />
          <span className={styles.embedPlaceholderTitle}>
            {isVisitorMode ? 'Media Embed' : 'Spotify / YouTube'}
          </span>
          {!isVisitorMode && (
            <span className={styles.embedPlaceholderHint}>Tap to paste a link</span>
          )}
        </div>
      );
    }

    // 1. Virtual status/mood card (great for slim 1x2 or 2x1 notes!)
    if (block.kind === 'status') {
      const align = block.textAlign || 'center';
      const statusTextStyle: React.CSSProperties = {
        ...(block.fontFamily ? { fontFamily: FONT_STACKS[block.fontFamily] } : {}),
        ...(block.fontSize ? { fontSize: `${Math.max(10, Math.min(42, block.fontSize))}px` } : {}),
        textAlign: align,
      };
      const alignItems =
        align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center';
      return (
        <div className={styles.statusBody} style={{ alignItems }}>
          <span className={styles.statusPin} aria-hidden="true">✦</span>
          <p className={styles.statusText} style={statusTextStyle}>
            {block.caption || (isVisitorMode ? '' : 'Tap to write a mood, bio, or status…')}
          </p>
        </div>
      );
    }

    // 2. Inline Music Module (Webamp / tape deck / glass / minimal)
    if (isMusicBlock) {
      return (
        <MobileMusicModule
          tracks={blockTracks}
          title={block.caption || item?.name}
          frameStyle={effectiveStyle}
          compact={block.colSpan <= 2 || block.rowSpan === 1}
          singleRow={block.rowSpan === 1}
          disabled={editMode}
          bgColor={block.bgColor}
          textColor={block.textColor}
          accentColor={block.accentColor}
        />
      );
    }

    if (!item) {
      return (
        <div className={styles.fallbackBody}>
          <WidgetIcon size={28} />
          <span className={styles.fallbackLabel}>{label}</span>
        </div>
      );
    }

    // 3. Image block — full-bleed photo!
    if (item.type === 'image' && item.r2Key) {
      return (
        <div className={`${styles.imageWrap} ${filterClass}`}>
          <img
            src={getFileUrl(item.r2Key)}
            alt={label}
            className={styles.fullImage}
            style={mediaFitStyle}
            loading="lazy"
            draggable={false}
          />
          {block.caption && !showPolaroidFoot && !showWindowBar && (
            <span className={styles.imageCaptionPill}>{block.caption}</span>
          )}
        </div>
      );
    }

    // 3b. Video block — full-bleed real video preview with inline play/pause toggle!
    if (item.type === 'video' && item.r2Key) {
      return (
        <div className={`${styles.videoWrap} ${filterClass}`}>
          {videoSrc && (
            <video
              key={videoSrc}
              ref={videoRef}
              src={videoSrc}
              className={styles.fullVideo}
              style={mediaFitStyle}
              muted
              playsInline
              loop
              autoPlay={Boolean(block.autoPlay && !editMode)}
              preload="metadata"
              onPlay={() => setVideoPlaying(true)}
              onPause={() => setVideoPlaying(false)}
            />
          )}
          {!editMode && (
            <div className={styles.videoPlayWrap} data-theme-immune="true">
              <button
                type="button"
                className={styles.videoPlayBtn}
                aria-label={videoPlaying ? `Pause ${label}` : `Play ${label} inline`}
                title={videoPlaying ? 'Pause' : 'Play preview'}
                onClick={toggleInlineVideo}
              >
                {videoPlaying ? (
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                    <rect x="2" y="1.5" width="3" height="9" rx="0.6" />
                    <rect x="7" y="1.5" width="3" height="9" rx="0.6" />
                  </svg>
                ) : (
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                    <path d="M3 1.8v8.4L10.2 6 3 1.8Z" />
                  </svg>
                )}
              </button>
            </div>
          )}
          {block.caption && !showPolaroidFoot && !showWindowBar && (
            <span className={styles.imageCaptionPill}>{block.caption}</span>
          )}
        </div>
      );
    }

    // 4. Folder block — stylized circle/oval/window album portal with optional custom cover or preview collage!
    if (item.type === 'folder') {
      const count = folderInfo?.count ?? 0;
      const imgs = folderInfo?.previewImgs ?? [];
      const resolvedCover = block.coverImageUrl
        ? resolveMobileStickerSrc(block.coverImageUrl)
        : '';
      if (resolvedCover) {
        const isBuiltinSticker = block.coverImageUrl?.startsWith('builtin:');
        return (
          <div className={`${styles.folderCoverWrap} ${filterClass}`}>
            <img
              src={resolvedCover}
              alt={label}
              className={isBuiltinSticker ? styles.folderCoverSticker : styles.fullImage}
              style={!isBuiltinSticker ? mediaFitStyle : undefined}
              loading="lazy"
              draggable={false}
            />
            <div className={styles.folderCoverBadge}>
              <span className={styles.folderCoverName}>{label}</span>
              <span className={styles.folderCoverCount}>{count}</span>
            </div>
          </div>
        );
      }
      return (
        <div className={styles.folderBody}>
          {imgs.length > 0 ? (
            <div className={styles.folderThumbs}>
              {imgs.map((src, i) => (
                <img
                  key={`${src}-${i}`}
                  src={src}
                  alt=""
                  aria-hidden="true"
                  className={styles.folderThumb}
                  style={{ transform: `rotate(${(i - 1) * 7}deg)` }}
                  loading="lazy"
                />
              ))}
            </div>
          ) : (
            <div className={styles.folderIconWrap}>
              <FolderIcon size={block.colSpan === 1 ? 26 : 36} />
            </div>
          )}
          <div className={styles.folderName}>{label}</div>
          <div className={styles.folderCount}>
            {count} {count === 1 ? 'item' : 'items'}
          </div>
        </div>
      );
    }

    // 5. Widgets with live inline previews
    if (item.type === 'widget') {
      if (item.widgetType === 'sticky-note') {
        const cfg = item.widgetConfig as StickyNoteConfig | undefined;
        const rawText = cfg?.text?.trim() || '';
        const isPlaceholderText = rawText === '' || rawText === 'Tap to write…';
        const displayText = isVisitorMode && isPlaceholderText ? '' : cfg?.text || 'Sticky note…';
        return (
          <div
            className={styles.stickyBody}
            style={{
              backgroundColor: block.bgColor || cfg?.color || '#fff49c',
              ...(block.textColor ? { color: block.textColor } : {}),
            }}
          >
            {displayText && <p className={styles.stickyText}>{displayText}</p>}
          </div>
        );
      }

      if (item.widgetType === 'holiday-tree') {
        const cfg = item.widgetConfig as HolidayTreeConfig | undefined;
        const count = cfg?.ornaments?.length ?? 0;
        return (
          <div className={styles.treePreview}>
            <HolidayTreeCanvas
              style={cfg?.treeStyle || 'classic'}
              seed={item.id}
              className={styles.treeMiniCanvas}
            />
            <div className={styles.treeOverlayBadge}>
              <span>{label}</span>
              <span className={styles.treeBadgeCount}>{count} ✦</span>
            </div>
          </div>
        );
      }

      if (item.widgetType === 'guestbook') {
        const cfg = item.widgetConfig as GuestbookConfig | undefined;
        const entries = cfg?.entries ?? [];
        const latest = entries[entries.length - 1];
        return (
          <div className={styles.guestbookBody}>
            <div className={styles.guestbookTop}>
              <span className={styles.guestbookTitle}>✎ {label}</span>
              <span className={styles.guestbookCount}>{entries.length}</span>
            </div>
            {latest ? (
              <div className={styles.guestbookSnippet}>
                <strong>{latest.name}:</strong> {latest.message}
              </div>
            ) : (
              <div className={styles.guestbookSnippet}>Sign my guestbook — tap to leave a note!</div>
            )}
          </div>
        );
      }

      if (item.widgetType === 'link-board') {
        const cfg = item.widgetConfig as LinkBoardConfig | undefined;
        const links = cfg?.links ?? [];
        return (
          <div className={styles.linkBoardBody}>
            <div className={styles.linkBoardTitle}>{label}</div>
            <div className={styles.linkBoardChips}>
              {links.slice(0, 3).map((l, idx) => (
                <span key={`${l.url}-${idx}`} className={styles.linkBoardChip}>
                  ↗ {l.title || getDomain(l.url)}
                </span>
              ))}
              {links.length === 0 && <span className={styles.linkBoardEmpty}>Tap to open links</span>}
            </div>
          </div>
        );
      }

      return (
        <div className={styles.fallbackBody}>
          <WidgetIcon size={30} />
          <span className={styles.fallbackLabel}>{label}</span>
        </div>
      );
    }

    // 6. Text / Markdown note preview
    if (item.type === 'text') {
      return (
        <div className={styles.textBody}>
          {!showWindowBar && <div className={styles.textTitle}>{label}</div>}
          <p className={styles.textExcerpt}>
            {(item.textContent || 'Tap to read…').replace(/^#+\s*/gm, '').slice(0, 140)}
          </p>
        </div>
      );
    }

    // 7. Link tile
    if (item.type === 'link') {
      return (
        <div className={styles.linkBody}>
          <LinkIcon size={20} />
          <div className={styles.linkMeta}>
            <span className={styles.linkName}>{label}</span>
            <span className={styles.linkDomain}>{getDomain(item.url)}</span>
          </div>
          <span className={styles.linkArrow} aria-hidden="true">↗</span>
        </div>
      );
    }

    // 8. Video / PDF / App / Cartridge / Fallback
    const Icon =
      item.type === 'video'
        ? VideoFileIcon
        : item.type === 'pdf'
          ? PDFFileIcon
          : item.type === 'image'
            ? ImageFileIcon
            : TextFileIcon;

    return (
      <div className={styles.fallbackBody}>
        <Icon size={block.colSpan === 1 ? 24 : 32} />
        <span className={styles.fallbackLabel}>{label}</span>
        {item.type === 'video' && <span className={styles.mediaPill}>▶ VIDEO</span>}
        {item.type === 'app' && <span className={styles.mediaPill}>APP</span>}
      </div>
    );
  };

  const surfaceStyle: React.CSSProperties = {
    ...(block.bgColor ? ({ '--blk-bg': block.bgColor } as React.CSSProperties) : {}),
    ...(block.textColor ? ({ '--blk-text': block.textColor } as React.CSSProperties) : {}),
    ...(block.borderColor ? ({ '--blk-border': block.borderColor } as React.CSSProperties) : {}),
    ...(block.accentColor ? ({ '--blk-accent': block.accentColor } as React.CSSProperties) : {}),
  };

  const hasCustomColor = Boolean(
    block.bgColor || block.textColor || block.borderColor || block.accentColor
  );

  return (
    <div
      role="button"
      tabIndex={0}
      style={gridStyle}
      className={[
        styles.block,
        editMode ? styles.editing : '',
        selected ? styles.selected : '',
        dragging ? styles.dragging : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onPointerDown={editMode ? onDragPointerDown : undefined}
      onClick={editMode ? undefined : onActivate}
      onDoubleClick={editMode ? onDoubleActivate : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onActivate();
        }
      }}
      aria-label={editMode ? `Move or edit ${label} block` : `Open ${label}`}
    >
      <div
        style={surfaceStyle}
        className={[
          styles.surface,
          styles[`shape_${block.shape}`],
          isStatusPolaroid ? styles.shape_polaroidStatus : '',
          styles[`style_${effectiveStyle}`],
          block.shadowStyle && block.shadowStyle !== 'default'
            ? styles[`shadow_${block.shadowStyle}`]
            : '',
          hasCustomColor ? styles.customColored : '',
          block.bgColor ? styles.hasCustomBg : '',
          block.textColor ? styles.hasCustomText : '',
          block.borderColor ? styles.hasCustomBorder : '',
          block.accentColor ? styles.hasCustomAccent : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {showWindowBar && (
          <div
            className={styles.winBar}
            {...(effectiveStyle === 'inherit' && !block.accentColor ? { 'eos-part': 'titlebar' } : {})}
          >
            <span className={styles.winBarDot} aria-hidden="true" />
            <span className={styles.winBarTitle}>{label}</span>
          </div>
        )}

        <div className={styles.inner}>{renderContent()}</div>

        {showPolaroidFoot && <div className={styles.polaroidCaption}>{label}</div>}
      </div>

      {editMode && (
        <div className={styles.editOverlay} data-theme-immune="true">
          <div className={styles.editBadge} aria-hidden="true">
            <span>
              {block.colSpan}×{block.rowSpan}
            </span>
            {!isVisitorMode && item && !item.isPublic && (
              <span className={styles.privateTag}>PRIV</span>
            )}
          </div>
          {onResizePointerDown && (
            <button
              type="button"
              className={styles.resizeHandle}
              aria-label={`Resize ${label}`}
              title="Drag to resize"
              onPointerDown={(e) => {
                e.stopPropagation();
                onResizePointerDown(e);
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
                <path d="M9.5 1.5L1.5 9.5M9.5 5.5L5.5 9.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
