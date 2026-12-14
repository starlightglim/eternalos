/**
 * Shared pointer-drag state bridging MobileFilesPalette (both the Desktop Studio
 * sidebar and the Phone compact bottom tray) with MobileBoard's 4-column snap grid.
 *
 * Uses window Pointer Events so drag-and-drop works identically with mouse on
 * desktop AND touch on iOS/Android.
 */

import type { DesktopItem } from '../../types';

export type MobilePaletteDragPayload =
  | {
      kind: 'item';
      item: DesktopItem;
      colSpan: 1 | 2 | 3 | 4;
      rowSpan: 1 | 2 | 3 | 4;
      label: string;
      thumbSrc?: string;
    }
  | {
      kind: 'music-deck';
      colSpan: 3;
      rowSpan: 2;
      label: string;
    }
  | {
      kind: 'status';
      colSpan: 1;
      rowSpan: 2;
      label: string;
    }
  | {
      kind: 'heading';
      colSpan: 4;
      rowSpan: 1;
      label: string;
    }
  | {
      kind: 'embed';
      colSpan: 4;
      rowSpan: 2;
      label: string;
    }
  | {
      kind: 'new-folder';
      colSpan: 2;
      rowSpan: 2;
      label: string;
    }
  | {
      kind: 'new-note';
      colSpan: 2;
      rowSpan: 2;
      label: string;
    }
  | {
      kind: 'new-link';
      colSpan: 2;
      rowSpan: 1;
      label: string;
    }
  | {
      kind: 'new-tree';
      colSpan: 2;
      rowSpan: 2;
      label: string;
    }
  | {
      kind: 'new-guestbook';
      colSpan: 4;
      rowSpan: 2;
      label: string;
    }
  | {
      kind: 'sticker';
      src: string;
      previewUrl: string;
      label: string;
    };

export interface ActivePaletteDrag {
  payload: MobilePaletteDragPayload;
  clientX: number;
  clientY: number;
}

type MoveListener = (drag: ActivePaletteDrag | null) => void;
type DropListener = (drag: ActivePaletteDrag) => boolean;

const moveListeners = new Set<MoveListener>();
const dropListeners = new Set<DropListener>();
let currentDrag: ActivePaletteDrag | null = null;

function emitMove(next: ActivePaletteDrag | null) {
  currentDrag = next;
  for (const fn of moveListeners) {
    fn(next);
  }
}

export function subscribePaletteDrag(
  onMove: MoveListener,
  onDrop?: DropListener
): () => void {
  moveListeners.add(onMove);
  if (onDrop) dropListeners.add(onDrop);
  onMove(currentDrag);
  return () => {
    moveListeners.delete(onMove);
    if (onDrop) dropListeners.delete(onDrop);
  };
}

/**
 * Begin tracking a pointer press on a draggable Files / Modules / Stickers tile.
 * - Moving > 7px activates the global drag ghost and notifies MobileBoard to show
 *   a live snapped drop cell.
 * - Releasing without moving > 7px invokes `onTap` for quick click/tap placement.
 */
export function startPalettePointerGesture(
  e: React.PointerEvent,
  payload: MobilePaletteDragPayload,
  onTap: () => void
): void {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  const startX = e.clientX;
  const startY = e.clientY;
  const pointerId = e.pointerId;
  let dragging = false;

  const handleMove = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (!dragging) {
      if (Math.hypot(dx, dy) < 7) return;
      dragging = true;
    }
    ev.preventDefault();
    emitMove({ payload, clientX: ev.clientX, clientY: ev.clientY });
  };

  const cleanup = () => {
    window.removeEventListener('pointermove', handleMove);
    window.removeEventListener('pointerup', handleUp);
    window.removeEventListener('pointercancel', handleCancel);
  };

  const handleUp = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    cleanup();
    if (dragging) {
      const finalDrag: ActivePaletteDrag = {
        payload,
        clientX: ev.clientX,
        clientY: ev.clientY,
      };
      for (const fn of dropListeners) {
        if (fn(finalDrag)) break;
      }
      emitMove(null);
    } else {
      onTap();
    }
  };

  const handleCancel = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    cleanup();
    if (dragging) {
      emitMove(null);
    }
  };

  window.addEventListener('pointermove', handleMove, { passive: false });
  window.addEventListener('pointerup', handleUp);
  window.addEventListener('pointercancel', handleCancel);
}
