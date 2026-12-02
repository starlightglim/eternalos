/**
 * StickerDragGhost — Floating peeled-vinyl sticker preview rendered while
 * dragging a sticker out of Sticker Book onto the desktop canvas.
 */

import { useEffect } from 'react';
import { useStickerBookStore } from '../../stores/stickerBookStore';
import { placeStickerOnDesktop } from './stickerPlacement';
import { getMenuBarHeight } from '../../utils/layout';

function isOverDesktopArea(clientX: number, clientY: number): boolean {
  if (clientY <= getMenuBarHeight()) return false;
  const bookWin = document.querySelector('[data-content-type="sticker-book"]');
  if (bookWin) {
    const rect = bookWin.getBoundingClientRect();
    const insideBook =
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom;
    if (insideBook) return false;
  }
  return true;
}

export function StickerDragGhost() {
  const dragging = useStickerBookStore((s) => s.dragging);
  const dragPos = useStickerBookStore((s) => s.dragPos);
  const dragOverDesktop = useStickerBookStore((s) => s.dragOverDesktop);

  useEffect(() => {
    if (!dragging) return;

    const handleMove = (e: PointerEvent) => {
      useStickerBookStore
        .getState()
        .updateDrag(e.clientX, e.clientY, isOverDesktopArea(e.clientX, e.clientY));
    };

    const handleUp = (e: PointerEvent) => {
      const state = useStickerBookStore.getState();
      const payload = state.dragging;
      const canDrop = isOverDesktopArea(e.clientX, e.clientY);
      state.endDrag();

      if (!payload || !canDrop) return;
      const desktopRect = document
        .querySelector('[data-desktop]')
        ?.getBoundingClientRect();
      const x = desktopRect ? e.clientX - desktopRect.left : e.clientX;
      const y = desktopRect ? e.clientY - desktopRect.top : e.clientY - getMenuBarHeight();
      void placeStickerOnDesktop(payload, { x, y });
    };

    const handleCancel = () => {
      useStickerBookStore.getState().endDrag();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        useStickerBookStore.getState().endDrag();
      }
    };

    window.addEventListener('pointermove', handleMove, true);
    window.addEventListener('pointerup', handleUp, true);
    window.addEventListener('pointercancel', handleCancel, true);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.removeEventListener('pointermove', handleMove, true);
      window.removeEventListener('pointerup', handleUp, true);
      window.removeEventListener('pointercancel', handleCancel, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [dragging]);

  if (!dragging) return null;

  const size = Math.max(56, Math.min(130, dragging.size));

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        left: dragPos.x,
        top: dragPos.y,
        transform: 'translate(-50%, -50%)',
        zIndex: 100000,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 6,
      }}
    >
      <img
        src={dragging.previewSrc}
        alt=""
        width={size}
        height={size}
        style={{
          width: size,
          height: size,
          objectFit: 'contain',
          transform: dragOverDesktop ? 'scale(1.1) rotate(-4deg)' : 'scale(0.95)',
          filter: dragOverDesktop
            ? 'drop-shadow(0 12px 18px rgba(0, 0, 0, 0.36))'
            : 'drop-shadow(0 4px 8px rgba(0, 0, 0, 0.25)) opacity(0.8)',
          transition: 'transform 110ms ease, filter 110ms ease',
        }}
      />
      <div
        style={{
          padding: '3px 9px',
          borderRadius: 999,
          fontSize: 11,
          fontWeight: 600,
          fontFamily: "-apple-system, BlinkMacSystemFont, 'Inter', sans-serif",
          background: dragOverDesktop ? '#111827' : 'rgba(17, 24, 39, 0.78)',
          color: dragOverDesktop ? '#86efac' : '#e5e7eb',
          border: dragOverDesktop
            ? '1px solid rgba(134, 239, 172, 0.5)'
            : '1px solid rgba(255, 255, 255, 0.2)',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.28)',
          whiteSpace: 'nowrap',
        }}
      >
        {dragOverDesktop ? 'Drop to stick on desktop' : 'Drag outside book to place'}
      </div>
    </div>
  );
}
