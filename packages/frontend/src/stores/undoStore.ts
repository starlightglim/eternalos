/**
 * Unified Undo / Redo command stack for EternalOS (Ctrl+Z / Cmd+Z, Ctrl+Shift+Z / Cmd+Shift+Z / Ctrl+Y).
 *
 * Records reversible desktop actions (moving icons/stickers, trashing/restoring,
 * renaming, sorting/clean-up, creating items, appearance changes) in one
 * chronological timeline so Undo works predictably everywhere outside text fields.
 */

import { create } from 'zustand';

const MAX_HISTORY = 40;
const TOAST_MS = 1800;

export interface UndoEntry {
  label: string;
  undo: () => void | Promise<void>;
  redo: () => void | Promise<void>;
  timestamp: number;
  coalesceKey?: string;
}

export interface RecordUndoInput {
  label: string;
  undo: () => void | Promise<void>;
  redo: () => void | Promise<void>;
  coalesceKey?: string;
  coalesceMs?: number;
}

interface UndoToastState {
  id: number;
  text: string;
}

interface UndoState {
  past: UndoEntry[];
  future: UndoEntry[];
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  isApplying: boolean;
  toast: UndoToastState | null;

  record: (entry: RecordUndoInput) => void;
  undo: () => Promise<boolean>;
  redo: () => Promise<boolean>;
  clear: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;
let toastSeq = 0;

function deriveFlags(past: UndoEntry[], future: UndoEntry[]) {
  return {
    past,
    future,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undoLabel: past.length > 0 ? past[past.length - 1].label : null,
    redoLabel: future.length > 0 ? future[future.length - 1].label : null,
  };
}

export const useUndoStore = create<UndoState>((set, get) => {
  const showToast = (text: string) => {
    if (toastTimer) clearTimeout(toastTimer);
    const id = ++toastSeq;
    set({ toast: { id, text } });
    toastTimer = setTimeout(() => {
      toastTimer = null;
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, TOAST_MS);
  };

  return {
    past: [],
    future: [],
    canUndo: false,
    canRedo: false,
    undoLabel: null,
    redoLabel: null,
    isApplying: false,
    toast: null,

    record: (input) => {
      if (get().isApplying) return;
      const now = Date.now();
      const { past } = get();
      const coalesceMs = input.coalesceMs ?? 600;
      const top = past[past.length - 1];

      if (
        input.coalesceKey &&
        top?.coalesceKey === input.coalesceKey &&
        now - top.timestamp < coalesceMs
      ) {
        // Merge rapid successive edits (e.g. slider drags) into one step:
        // preserve the original `undo` target and advance `redo` to the latest.
        const merged: UndoEntry = {
          ...top,
          label: input.label,
          redo: input.redo,
          timestamp: now,
        };
        const nextPast = [...past.slice(0, -1), merged];
        set(deriveFlags(nextPast, []));
        return;
      }

      const nextEntry: UndoEntry = {
        label: input.label,
        undo: input.undo,
        redo: input.redo,
        timestamp: now,
        coalesceKey: input.coalesceKey,
      };
      const nextPast = [...past, nextEntry].slice(-MAX_HISTORY);
      set(deriveFlags(nextPast, []));
    },

    undo: async () => {
      const { past, future, isApplying } = get();
      if (isApplying || past.length === 0) return false;

      const entry = past[past.length - 1];
      const nextPast = past.slice(0, -1);
      const nextFuture = [...future, entry].slice(-MAX_HISTORY);

      set({ ...deriveFlags(nextPast, nextFuture), isApplying: true });
      try {
        await entry.undo();
        showToast(`↶ Undid: ${entry.label}`);
        return true;
      } catch (err) {
        console.error('Undo failed:', err);
        return false;
      } finally {
        set({ isApplying: false });
      }
    },

    redo: async () => {
      const { past, future, isApplying } = get();
      if (isApplying || future.length === 0) return false;

      const entry = future[future.length - 1];
      const nextFuture = future.slice(0, -1);
      const nextPast = [...past, entry].slice(-MAX_HISTORY);

      set({ ...deriveFlags(nextPast, nextFuture), isApplying: true });
      try {
        await entry.redo();
        showToast(`↷ Redid: ${entry.label}`);
        return true;
      } catch (err) {
        console.error('Redo failed:', err);
        return false;
      } finally {
        set({ isApplying: false });
      }
    },

    clear: () => {
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }
      set({
        ...deriveFlags([], []),
        isApplying: false,
        toast: null,
      });
    },
  };
});
