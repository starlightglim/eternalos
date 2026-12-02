/**
 * Sticker — Freely placed decoration image or built-in theme-adaptive stamp on the desktop.
 *
 * Owner mode:
 *   - Drag to move, 4-corner handles to resize, right-click context menu
 *   - Sleek floating mini-toolbar when selected: Rotate ±15°, Flip X, Opacity,
 *     Bring Forward / Send Back, Duplicate, and Remove.
 * Visitor mode: read-only display.
 */

import { useCallback, useRef, useState, memo } from 'react';
import type { DesktopItem, StickerConfig } from '../../types';
import { getFileUrl } from '../../services/api';
import { useFileTokenVersion } from '../../hooks/useFileToken';
import { useAppearanceStore } from '../../stores/appearanceStore';
import { getStickerArtworkUrl } from '../../utils/stickerCatalog';
import { slugify } from '../../utils/slugify';
import styles from './Sticker.module.css';

interface StickerProps {
  item: DesktopItem;
  isOwner: boolean;
  isSelected?: boolean;
  onSelect?: (id: string) => void;
  onContextMenu?: (item: DesktopItem, e: React.MouseEvent) => void;
  onMove?: (id: string, position: { x: number; y: number }) => void;
  onResize?: (id: string, config: { width: number; height: number }) => void;
  onUpdateConfig?: (id: string, patch: Partial<StickerConfig>) => void;
  onDuplicate?: (item: DesktopItem) => void;
  onDelete?: (id: string) => void;
}

type Corner = 'nw' | 'ne' | 'sw' | 'se';

function StickerInner({
  item,
  isOwner,
  isSelected,
  onSelect,
  onContextMenu,
  onMove,
  onResize,
  onUpdateConfig,
  onDuplicate,
  onDelete,
}: StickerProps) {
  const config: StickerConfig = item.stickerConfig || { width: 120, height: 120, rotation: 0, opacity: 1 };
  const accentColor = useAppearanceStore((s) => s.appearance.accentColor);
  const borderColor = useAppearanceStore((s) => s.appearance.windowBorderColor);

  // Drag state
  const [isDragging, setIsDragging] = useState(false);
  const dragStartMouse = useRef({ x: 0, y: 0 });
  const [dragStartPos, setDragStartPos] = useState({ x: item.position.x, y: item.position.y });
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(null);
  const capturedElementRef = useRef<HTMLElement | null>(null);
  const capturedPointerIdRef = useRef<number | null>(null);
  const dragActiveRef = useRef(false);

  // Resize state
  const isResizing = useRef<Corner | null>(null);
  const resizeStartMouse = useRef({ x: 0, y: 0 });
  const resizeStartSize = useRef({ width: 0, height: 0 });

  useFileTokenVersion();
  const imageUrl = (() => {
    if (item.r2Key) return getFileUrl(item.r2Key);
    if (
      typeof item.customIcon === 'string' &&
      (item.customIcon.startsWith('builtin:') || item.customIcon.startsWith('badge:'))
    ) {
      return getStickerArtworkUrl(item.customIcon, accentColor, borderColor) ?? '';
    }
    return '';
  })();

  // --- Drag handlers (owner only) ---
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (!isOwner) return;
    if (e.button !== 0) return;

    e.stopPropagation();
    e.preventDefault();

    onSelect?.(item.id);

    setIsDragging(true);
    dragStartMouse.current = { x: e.clientX, y: e.clientY };
    setDragStartPos({ x: item.position.x, y: item.position.y });
    setDragOffset(null);

    const element = e.currentTarget as HTMLElement;
    element.setPointerCapture(e.pointerId);
    capturedElementRef.current = element;
    capturedPointerIdRef.current = e.pointerId;
    dragActiveRef.current = true;
  }, [isOwner, item.id, item.position, onSelect]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (isDragging) {
      const dx = e.clientX - dragStartMouse.current.x;
      const dy = e.clientY - dragStartMouse.current.y;
      setDragOffset({ x: dx, y: dy });
    }
  }, [isDragging]);

  const finishDrag = useCallback(() => {
    if (!dragActiveRef.current && !isDragging) return;
    dragActiveRef.current = false;

    if (isDragging && dragOffset) {
      const newX = Math.max(0, dragStartPos.x + dragOffset.x);
      const newY = Math.max(0, dragStartPos.y + dragOffset.y);
      onMove?.(item.id, { x: newX, y: newY });
    }
    setIsDragging(false);
    setDragOffset(null);

    if (capturedElementRef.current && capturedPointerIdRef.current !== null) {
      try {
        if (capturedElementRef.current.hasPointerCapture(capturedPointerIdRef.current)) {
          capturedElementRef.current.releasePointerCapture(capturedPointerIdRef.current);
        }
      } catch {
        // Ignore
      }
    }
    capturedElementRef.current = null;
    capturedPointerIdRef.current = null;
  }, [item.id, dragOffset, dragStartPos, isDragging, onMove]);

  const handlePointerUp = useCallback(() => finishDrag(), [finishDrag]);
  const handlePointerCancel = useCallback(() => finishDrag(), [finishDrag]);
  const handleLostPointerCapture = useCallback(() => finishDrag(), [finishDrag]);

  // --- 4-Corner Resize handlers ---
  const handleResizeStart = useCallback(
    (corner: Corner) => (e: React.PointerEvent) => {
      if (!isOwner) return;
      e.stopPropagation();
      e.preventDefault();

      isResizing.current = corner;
      resizeStartMouse.current = { x: e.clientX, y: e.clientY };
      resizeStartSize.current = { width: config.width, height: config.height };

      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    },
    [isOwner, config.width, config.height]
  );

  const handleResizeMove = useCallback(
    (e: React.PointerEvent) => {
      const corner = isResizing.current;
      if (!corner) return;

      const rawDx = e.clientX - resizeStartMouse.current.x;
      const rawDy = e.clientY - resizeStartMouse.current.y;
      const dx = corner === 'nw' || corner === 'sw' ? -rawDx : rawDx;
      const dy = corner === 'nw' || corner === 'ne' ? -rawDy : rawDy;
      const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
      const newWidth = Math.max(36, Math.round(resizeStartSize.current.width + delta));
      const newHeight = Math.max(36, Math.round(resizeStartSize.current.height + delta));

      onResize?.(item.id, { width: newWidth, height: newHeight });
    },
    [item.id, onResize]
  );

  const handleResizeEnd = useCallback((e: React.PointerEvent) => {
    isResizing.current = null;
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  }, []);

  // --- Context menu ---
  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (!isOwner) return;
      e.preventDefault();
      e.stopPropagation();
      onContextMenu?.(item, e);
    },
    [isOwner, item, onContextMenu]
  );

  const x = dragOffset ? dragStartPos.x + dragOffset.x : item.position.x;
  const y = dragOffset ? dragStartPos.y + dragOffset.y : item.position.y;
  // Keep stickers cleanly layered between icons (2) and open windows (101+)
  const clampedZ = Math.max(3, Math.min(90, config.zIndex ?? 10));
  const zIndex = isDragging ? 95 : isSelected ? 92 : clampedZ;

  const className = [
    styles.sticker,
    'sticker',
    isOwner && styles.stickerOwner,
    isDragging && dragOffset && styles.stickerDragging,
    isSelected && styles.stickerSelected,
  ]
    .filter(Boolean)
    .join(' ');

  const imgTransform = [
    config.rotation ? `rotate(${config.rotation}deg)` : '',
    config.flipX ? 'scaleX(-1)' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const rotateBy = (delta: number) => {
    const next = (((config.rotation || 0) + delta + 180) % 360) - 180;
    onUpdateConfig?.(item.id, { rotation: Math.max(-360, Math.min(360, next)) });
  };

  return (
    <div
      className={className}
      eos-name={slugify(item.name)}
      eos-type="sticker"
      style={{
        left: x,
        top: y,
        width: config.width,
        height: config.height,
        zIndex,
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handleLostPointerCapture}
      onContextMenu={handleContextMenu}
    >
      {imageUrl && (
        <img
          src={imageUrl}
          alt={item.name}
          className={styles.stickerImage}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            opacity: config.opacity,
            transform: imgTransform || undefined,
          }}
          draggable={false}
        />
      )}

      {/* 4-corner resize handles (owner only) */}
      {isOwner && (
        <div className={styles.handles}>
          {(['nw', 'ne', 'sw', 'se'] as Corner[]).map((corner) => (
            <div
              key={corner}
              className={`${styles.handle} ${styles[`handle${corner.toUpperCase()}`]}`}
              onPointerDown={handleResizeStart(corner)}
              onPointerMove={handleResizeMove}
              onPointerUp={handleResizeEnd}
            />
          ))}
        </div>
      )}

      {/* Floating Sticker Studio Mini-Toolbar when selected (owner only) */}
      {isOwner && isSelected && !isDragging && (
        <div
          className={styles.floatingToolbar}
          data-theme-immune
          role="toolbar"
          aria-label="Sticker controls"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className={styles.tbBtn}
            title="Rotate left 15°"
            onClick={() => rotateBy(-15)}
          >
            ⟲
          </button>
          <button
            type="button"
            className={styles.tbBtn}
            title="Rotate right 15°"
            onClick={() => rotateBy(15)}
          >
            ⟳
          </button>
          <button
            type="button"
            className={`${styles.tbBtn} ${config.flipX ? styles.tbBtnActive : ''}`}
            title="Flip horizontal"
            onClick={() => onUpdateConfig?.(item.id, { flipX: !config.flipX })}
          >
            ⇄
          </button>
          <input
            type="range"
            className={styles.tbSlider}
            min={0.2}
            max={1}
            step={0.05}
            value={config.opacity}
            title={`Opacity ${Math.round(config.opacity * 100)}%`}
            aria-label="Sticker opacity"
            onChange={(e) => onUpdateConfig?.(item.id, { opacity: Number(e.target.value) })}
          />
          <button
            type="button"
            className={styles.tbBtn}
            title="Bring forward"
            onClick={() => onUpdateConfig?.(item.id, { zIndex: Math.min(90, (config.zIndex ?? 10) + 10) })}
          >
            ↑
          </button>
          <button
            type="button"
            className={styles.tbBtn}
            title="Send backward"
            onClick={() => onUpdateConfig?.(item.id, { zIndex: Math.max(3, (config.zIndex ?? 10) - 10) })}
          >
            ↓
          </button>
          {onDuplicate && (
            <button
              type="button"
              className={styles.tbBtn}
              title="Duplicate sticker"
              onClick={() => onDuplicate(item)}
            >
              ⧉
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              className={`${styles.tbBtn} ${styles.tbDanger}`}
              title="Delete sticker"
              onClick={() => onDelete(item.id)}
            >
              ✕
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export const Sticker = memo(StickerInner);
