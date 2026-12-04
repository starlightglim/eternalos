import { useCallback, useRef, useEffect, memo } from 'react';
import type { DesktopItem } from '../../types';
import { FolderIcon, TextFileIcon, ImageFileIcon, LinkIcon, AudioFileIcon, VideoFileIcon, PDFFileIcon, WidgetIcon, AppIcon } from './PixelIcons';
import { ThumbnailIcon } from './ThumbnailIcon';
import { renderCustomIcon, CUSTOM_ICON_LIBRARY, type CustomIconId } from './customIconUtils';
import {
  getDefaultTypeIconValue,
  renderDefaultTypeIconValue,
} from './defaultTypeIcons';
import { useAppearanceStore } from '../../stores/appearanceStore';
import { getCustomIconUrl, getApiUrl } from '../../services/api';
import { getItemExtension } from '../../utils/itemSelectors';
import { slugify } from '../../utils/slugify';
import { desktopIconDomId } from '../desktop/desktopSurface';
import styles from './DesktopIcon.module.css';

interface DesktopIconProps {
  item: DesktopItem;
  isSelected: boolean;
  gridCellSize: number;
  onSelect: (id: string, addToSelection: boolean) => void;
  onDoubleClick: (item: DesktopItem) => void;
  onContextMenu?: (item: DesktopItem, e: React.MouseEvent) => void;
  onDragStart?: (id: string, e: React.PointerEvent) => void;
  onDragMove?: (e: React.PointerEvent) => void;
  onDragEnd?: (e: React.PointerEvent) => void;
  isDragging: boolean;
  dragScale?: number;
  isDropTarget?: boolean;
  isCut?: boolean; // Item is cut and pending paste (shows faded)
  /** Render as a listbox option (parent is a role="listbox"). */
  listboxOption?: boolean;
}

/**
 * Desktop Icon Component
 * Displays a 32x32 pixel art icon with label
 * Supports click to select, double-click to open, and drag to reposition
 *
 * Performance: Wrapped with React.memo to prevent unnecessary re-renders
 * when parent Desktop component updates but this icon's props haven't changed.
 */
function DesktopIconInner({
  item,
  isSelected,
  gridCellSize,
  onSelect,
  onDoubleClick,
  onContextMenu,
  onDragStart,
  onDragMove,
  onDragEnd,
  isDragging,
  dragScale = 1,
  isDropTarget,
  isCut,
  listboxOption = false,
}: DesktopIconProps) {
  const clickTimeoutRef = useRef<number | null>(null);
  const clickCountRef = useRef(0);
  const iconRef = useRef<HTMLDivElement>(null);
  // Track the pointer ID we captured so we can release it reliably
  const capturedPointerIdRef = useRef<number | null>(null);
  const dragStartClientRef = useRef<{ x: number; y: number } | null>(null);
  const dragActiveRef = useRef(false);

  // Calculate pixel position from grid position
  const pixelX = item.position.x * gridCellSize;
  const pixelY = item.position.y * gridCellSize;
  const itemExtension = getItemExtension(item);
  const defaultTypeIconVal = useAppearanceStore((s) =>
    getDefaultTypeIconValue(s.appearance.designTokens, item.type)
  );
  const defaultTypeIconNode = defaultTypeIconVal
    ? renderDefaultTypeIconValue(defaultTypeIconVal, 44, item.name, styles.uploadedIcon)
    : null;

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return; // Only left click

      e.preventDefault();
      e.stopPropagation();

      // Handle selection (shift-click for multi-select)
      const addToSelection = e.shiftKey || e.metaKey || e.ctrlKey;
      onSelect(item.id, addToSelection);

      // Start drag (if handler provided)
      if (onDragStart && iconRef.current) {
        dragStartClientRef.current = { x: e.clientX, y: e.clientY };
        dragActiveRef.current = true;
        onDragStart(item.id, e);
        // Capture pointer on the icon element (not e.target which could be a child)
        iconRef.current.setPointerCapture(e.pointerId);
        capturedPointerIdRef.current = e.pointerId;
      }
    },
    [item.id, onSelect, onDragStart]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (isDragging && dragStartClientRef.current && iconRef.current) {
        const deltaX = e.clientX - dragStartClientRef.current.x;
        const deltaY = e.clientY - dragStartClientRef.current.y;
        iconRef.current.style.transform = `translate3d(${deltaX}px, ${deltaY}px, 0)`;
      }

      if (onDragMove) {
        onDragMove(e);
      }
    },
    [isDragging, onDragMove]
  );

  const finishDrag = useCallback((e: React.PointerEvent) => {
    if (!dragActiveRef.current) {
      return;
    }

    dragActiveRef.current = false;

    if (onDragEnd) {
      onDragEnd(e);
    }

    if (iconRef.current) {
      iconRef.current.style.transform = '';
    }
    dragStartClientRef.current = null;

    if (iconRef.current && capturedPointerIdRef.current !== null) {
      try {
        if (iconRef.current.hasPointerCapture(capturedPointerIdRef.current)) {
          iconRef.current.releasePointerCapture(capturedPointerIdRef.current);
        }
      } catch {
        // Ignore - pointer may already be released
      }
    }
    capturedPointerIdRef.current = null;
  }, [onDragEnd]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    finishDrag(e);
  }, [finishDrag]);

  const handlePointerCancel = useCallback((e: React.PointerEvent) => {
    finishDrag(e);
  }, [finishDrag]);

  const handleLostPointerCapture = useCallback((e: React.PointerEvent) => {
    finishDrag(e);
  }, [finishDrag]);

  // Clean up pointer capture if component unmounts during drag
  useEffect(() => {
    const iconElement = iconRef.current;
    return () => {
      if (iconElement) {
        iconElement.style.transform = '';
      }
      dragActiveRef.current = false;
      if (iconElement && capturedPointerIdRef.current !== null) {
        try {
          if (iconElement.hasPointerCapture(capturedPointerIdRef.current)) {
            iconElement.releasePointerCapture(capturedPointerIdRef.current);
          }
        } catch {
          // Ignore - pointer may already be released
        }
        capturedPointerIdRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isDragging && iconRef.current) {
      iconRef.current.style.transform = '';
    }
  }, [isDragging]);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();

      clickCountRef.current += 1;

      if (clickCountRef.current === 1) {
        // First click - wait for potential second click
        clickTimeoutRef.current = window.setTimeout(() => {
          clickCountRef.current = 0;
          // Single click - selection already handled in pointerdown
        }, 250);
      } else if (clickCountRef.current === 2) {
        // Double click
        if (clickTimeoutRef.current) {
          clearTimeout(clickTimeoutRef.current);
        }
        clickCountRef.current = 0;
        onDoubleClick(item);
      }
    },
    [item, onDoubleClick]
  );

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => onContextMenu?.(item, e),
    [item, onContextMenu]
  );

  const iconClasses = [
    styles.desktopIcon,
    'desktopIcon', // Plain class for user custom CSS targeting
    isSelected && styles.selected,
    isDragging && styles.dragging,
    isDropTarget && styles.dropTarget,
    isCut && styles.cut,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={iconRef}
      className={iconClasses}
      data-item-id={item.id}
      {...(listboxOption
        ? { id: desktopIconDomId(item.id), role: 'option', 'aria-selected': isSelected }
        : {})}
      data-item-type={item.type}
      data-selected={isSelected ? 'true' : undefined}
      eos-name={slugify(item.name)}
      eos-type={item.type}
      {...(itemExtension ? { 'eos-extension': itemExtension } : {})}
      style={{
        left: pixelX,
        top: pixelY,
        width: gridCellSize,
        minHeight: gridCellSize,
        touchAction: 'none', // Prevent browser handling of touch gestures during drag
        ...(dragScale < 1
          ? {
              transform: `scale(${dragScale})`,
              transformOrigin: 'center center',
              transition: 'transform 60ms linear',
            }
          : undefined),
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handleLostPointerCapture}
      onClick={handleClick}
      onContextMenu={onContextMenu ? handleContextMenu : undefined}
    >
      <div className={styles.iconImage} eos-part="icon" style={{ position: 'relative' }}>
        {!item.isPublic && (
          <div className={styles.privateBadge} title="Private">
            <svg width="9" height="9" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <rect x="2" y="5.2" width="8" height="5.8" rx="1.6" fill="currentColor" />
              <path d="M4 5.2V3.8a2 2 0 1 1 4 0v1.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" fill="none" />
            </svg>
          </div>
        )}
        {/* Custom icon takes precedence if set */}
        {item.customIcon ? (
          // Check if it's an uploaded icon (starts with "upload:") or a library icon
          item.customIcon.startsWith('upload:') ? (
            <img
              src={getCustomIconUrl(item.customIcon)}
              alt={item.name}
              width={44}
              height={44}
              className={styles.uploadedIcon}
            />
          ) : CUSTOM_ICON_LIBRARY[item.customIcon as CustomIconId] ? (
            renderCustomIcon(item.customIcon, 44)
          ) : null
        ) : defaultTypeIconNode ? (
          defaultTypeIconNode
        ) : (
          <>
            {item.type === 'folder' && <FolderIcon size={44} />}
            {item.type === 'text' && (
              <TextFileIcon
                size={44}
                variant={
                  itemExtension === 'md' || itemExtension === 'markdown'
                    ? 'markdown'
                    : itemExtension === 'css' || itemExtension === 'json' || itemExtension === 'js' || itemExtension === 'ts' || itemExtension === 'html'
                      ? 'code'
                      : 'text'
                }
              />
            )}
            {/* Images with r2Key show crisp gallery thumbnail preview */}
            {item.type === 'image' && item.r2Key ? (
              <ThumbnailIcon
                r2Key={item.r2Key}
                thumbnailKey={item.thumbnailKey}
                alt={item.name}
                size={44}
                isSelected={isSelected}
              />
            ) : item.type === 'image' ? (
              <ImageFileIcon size={44} />
            ) : null}
            {item.type === 'link' && <LinkIcon size={44} />}
            {item.type === 'audio' && <AudioFileIcon size={44} />}
            {item.type === 'video' && <VideoFileIcon size={44} />}
            {item.type === 'pdf' && <PDFFileIcon size={44} />}
            {item.type === 'widget' && <WidgetIcon size={44} />}
            {item.type === 'app' && <AppIcon size={44} />}
            {/* Cartridges show their bazaar cover art when available */}
            {item.type === 'cartridge' && (item.cartridgeRef?.coverUrl ? (
              <img
                src={item.cartridgeRef.coverUrl.startsWith('/') ? getApiUrl(item.cartridgeRef.coverUrl) : item.cartridgeRef.coverUrl}
                alt={item.name}
                width={44}
                height={44}
                className={styles.uploadedIcon}
                style={{ background: '#000' }}
              />
            ) : (
              <AppIcon size={44} />
            ))}
          </>
        )}
      </div>
      <div
        className={`${styles.iconLabel} iconLabel ${isSelected ? styles.labelSelected : ''}`}
        eos-part="label"
        data-selected={isSelected ? 'true' : undefined}
        style={
          dragScale < 0.75
            ? {
                opacity: Math.max(0, (dragScale - 0.35) / 0.4),
                transition: 'opacity 60ms linear',
              }
            : undefined
        }
      >
        <span>{item.name}</span>
      </div>
    </div>
  );
}

/**
 * Memoized DesktopIcon - only re-renders when its props change.
 * Shallow comparison: `item` by reference (the store replaces an item
 * object whenever any of its fields change, so every visible field —
 * isPublic, customIcon, cartridge art... — re-renders), and callbacks by
 * identity (the Desktop passes stable ones, so this never goes stale).
 */
export const DesktopIcon = memo(DesktopIconInner);
