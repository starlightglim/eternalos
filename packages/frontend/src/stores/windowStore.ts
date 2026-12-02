import { create } from 'zustand';
import type { WindowState, WindowStyleOverride } from '../types';
import { useSoundStore } from './soundStore';
import { isApiConfigured, getAuthToken, saveWindowsToServer, type SavedWindowState } from '../services/api';
import { getMenuBarHeight } from '../utils/layout';

const WINDOW_STATE_KEY = 'eternalos-window-state';

// Types that require a valid desktop item to exist
const CONTENT_DEPENDENT_TYPES = ['folder', 'image', 'text', 'markdown', 'code', 'audio', 'video', 'pdf', 'get-info', 'widget'];

function migrateLegacyWindowLayout(windowState: WindowState): WindowState {
  if (windowState.contentType === 'appearance' && ((windowState.size.width === 400 && windowState.size.height === 480) || (windowState.size.width === 620 && windowState.size.height === 620))) {
    // Old defaults: the sectioned panel needs room for its sidebar.
    return { ...windowState, size: { width: 780, height: 640 } };
  }
  if (windowState.contentType === 'agent-chat' && windowState.size.width === 430 && windowState.size.height === 380) {
    return { ...windowState, size: { width: 920, height: 620 } };
  }
  if (windowState.contentType === 'preferences' && windowState.size.width === 380 && windowState.size.height === 360) {
    return { ...windowState, position: { x: 88, y: 34 }, size: { width: 520, height: 620 } };
  }
  return windowState;
}

export function clampWindowPosition(
  position: { x: number; y: number },
  size: { width: number; height: number },
  viewportWidth = window.innerWidth,
  viewportHeight = window.innerHeight,
): { x: number; y: number } {
  const menuBarHeight = getMenuBarHeight();
  const maxX = Math.max(0, viewportWidth - size.width);
  const maxY = Math.max(menuBarHeight, viewportHeight - size.height);

  return {
    x: Math.min(Math.max(0, position.x), maxX),
    y: Math.min(Math.max(menuBarHeight, position.y), maxY),
  };
}

// Debounce helper for localStorage (fast, 300ms)
let saveTimeout: ReturnType<typeof setTimeout> | null = null;
// Debounce helper for server sync (slower, 2s to avoid excessive API calls)
let serverSyncTimeout: ReturnType<typeof setTimeout> | null = null;

// Track whether we're in visitor mode to avoid persisting visitor window changes
let isVisitorMode = false;
export function setVisitorWindowMode(visitor: boolean) {
  isVisitorMode = visitor;
}

function debouncedSave(windows: WindowState[], nextZIndex: number, immediateSync = false) {
  // Don't persist visitor window changes to localStorage or server
  if (isVisitorMode) return;

  if (saveTimeout) {
    clearTimeout(saveTimeout);
  }
  saveTimeout = setTimeout(() => {
    try {
      const state = { windows, nextZIndex };
      localStorage.setItem(WINDOW_STATE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Failed to save window state:', e);
    }
  }, 300); // 300ms debounce

  // Sync to server — immediate for open/close, debounced for move/resize
  if (immediateSync) {
    immediateServerSync(windows);
  } else {
    debouncedServerSync(windows);
  }
}

function toSavedWindows(windows: WindowState[]): SavedWindowState[] {
  return windows.map((w) => ({
    id: w.id,
    title: w.title,
    position: w.position,
    size: w.size,
    zIndex: w.zIndex,
    minimized: w.minimized,
    maximized: w.maximized,
    collapsed: w.collapsed,
    contentType: w.contentType,
    contentId: w.contentId,
    ...(w.styleOverride ? { styleOverride: w.styleOverride } : {}),
  }));
}

function immediateServerSync(windows: WindowState[]) {
  if (!isApiConfigured) return;
  if (!getAuthToken()) return;

  // Cancel any pending debounced sync to avoid double-send
  if (serverSyncTimeout) {
    clearTimeout(serverSyncTimeout);
    serverSyncTimeout = null;
  }

  saveWindowsToServer(toSavedWindows(windows)).catch((e) => {
    console.warn('Failed to sync window state to server:', e);
  });
}

function debouncedServerSync(windows: WindowState[]) {
  if (!isApiConfigured) return;
  // Don't sync visitor windows to the server — only the owner's
  if (!getAuthToken()) return;

  if (serverSyncTimeout) {
    clearTimeout(serverSyncTimeout);
  }
  serverSyncTimeout = setTimeout(() => {
    saveWindowsToServer(toSavedWindows(windows)).catch((e) => {
      console.warn('Failed to sync window state to server:', e);
    });
  }, 2000); // 2s debounce
}

interface WindowStore {
  windows: WindowState[];
  nextZIndex: number;

  // Actions
  openWindow: (window: Omit<WindowState, 'zIndex'>) => void;
  closeWindow: (id: string) => void;
  focusWindow: (id: string) => void;
  moveWindow: (id: string, position: { x: number; y: number }) => void;
  resizeWindow: (id: string, size: { width: number; height: number }) => void;
  /** Move/resize several windows in one update (tiling layouts). */
  setWindowGeometries: (updates: Record<string, { position: { x: number; y: number }; size: { width: number; height: number } }>) => void;
  minimizeWindow: (id: string) => void;
  restoreWindow: (id: string) => void;
  toggleCollapse: (id: string) => void;
  toggleMaximize: (id: string) => void;
  updateWindowTitle: (id: string, title: string) => void;
  setWindowStyleOverride: (id: string, patch: Partial<WindowStyleOverride> | null) => void;
  getTopWindow: () => WindowState | undefined;

  // Persistence
  loadWindowState: (validItemIds?: Set<string>, serverWindows?: SavedWindowState[]) => void;
  loadVisitorWindows: (windows: SavedWindowState[], validItemIds: Set<string>) => void;
  clearWindowState: () => void;
  // Wipe in-memory state AND the localStorage cache (logout / user switch).
  resetOnLogout: () => void;
}

export const useWindowStore = create<WindowStore>((set, get) => ({
  windows: [],
  nextZIndex: 1,

  openWindow: (windowData) => {
    const { nextZIndex, windows } = get();
    const existingWindow = windows.find((w) => w.id === windowData.id);

    if (existingWindow) {
      // If window already exists, just focus it and uncollapse it
      get().focusWindow(windowData.id);
      if (existingWindow.collapsed) {
        get().toggleCollapse(windowData.id);
      }
      return;
    }

    const newWindow: WindowState = {
      ...windowData,
      position: clampWindowPosition(windowData.position, windowData.size),
      zIndex: nextZIndex,
      collapsed: false,
    };

    const newWindows = [...windows, newWindow];
    const newNextZIndex = nextZIndex + 1;

    set({
      windows: newWindows,
      nextZIndex: newNextZIndex,
    });

    // Play window open sound
    useSoundStore.getState().playSound('windowOpen');

    // Save to localStorage + immediate server sync for live visitor updates
    debouncedSave(newWindows, newNextZIndex, true);
  },

  closeWindow: (id) => {
    // Play window close sound
    useSoundStore.getState().playSound('windowClose');

    const newWindows = get().windows.filter((w) => w.id !== id);

    set({ windows: newWindows });

    // Save to localStorage + immediate server sync for live visitor updates
    debouncedSave(newWindows, get().nextZIndex, true);
  },

  focusWindow: (id) => {
    const { windows, nextZIndex } = get();
    const windowToFocus = windows.find((w) => w.id === id);

    if (!windowToFocus) return;

    // Check if already the top window
    const maxZ = Math.max(...windows.map((w) => w.zIndex));
    if (windowToFocus.zIndex === maxZ) return;

    const newWindows = windows.map((w) =>
      w.id === id ? { ...w, zIndex: nextZIndex } : w
    );
    const newNextZIndex = nextZIndex + 1;

    set({
      windows: newWindows,
      nextZIndex: newNextZIndex,
    });

    // Save to localStorage (debounced)
    debouncedSave(newWindows, newNextZIndex);
  },

  moveWindow: (id, position) => {
    const newWindows = get().windows.map((w) =>
      w.id === id ? { ...w, position } : w
    );

    set({ windows: newWindows });

    // Save to localStorage (debounced)
    debouncedSave(newWindows, get().nextZIndex);
  },

  resizeWindow: (id, size) => {
    // Enforce minimum size constraints
    const constrainedSize = {
      width: Math.max(size.width, 200),
      height: Math.max(size.height, 150),
    };

    const newWindows = get().windows.map((w) =>
      w.id === id ? { ...w, size: constrainedSize } : w
    );

    set({ windows: newWindows });

    // Save to localStorage (debounced)
    debouncedSave(newWindows, get().nextZIndex);
  },

  setWindowGeometries: (updates) => {
    const newWindows = get().windows.map((w) => {
      const next = updates[w.id];
      return next ? { ...w, position: next.position, size: { width: Math.max(next.size.width, 200), height: Math.max(next.size.height, 150) } } : w;
    });
    set({ windows: newWindows });
    debouncedSave(newWindows, get().nextZIndex);
  },

  minimizeWindow: (id) => {
    const newWindows = get().windows.map((w) =>
      w.id === id ? { ...w, minimized: true } : w
    );

    set({ windows: newWindows });

    // Save to localStorage (debounced)
    debouncedSave(newWindows, get().nextZIndex);
  },

  restoreWindow: (id) => {
    const newWindows = get().windows.map((w) =>
      w.id === id ? { ...w, minimized: false } : w
    );

    set({ windows: newWindows });

    // Save to localStorage (debounced)
    debouncedSave(newWindows, get().nextZIndex);
  },

  toggleCollapse: (id) => {
    const newWindows = get().windows.map((w) =>
      w.id === id ? { ...w, collapsed: !w.collapsed } : w
    );

    set({ windows: newWindows });

    // Save to localStorage (debounced)
    debouncedSave(newWindows, get().nextZIndex);
  },

  toggleMaximize: (id) => {
    const newWindows = get().windows.map((w) => {
      if (w.id !== id) return w;

      if (w.maximized) {
        // Restore to pre-maximized state
        return {
          ...w,
          maximized: false,
          position: w.preMaximizedPosition || w.position,
          size: w.preMaximizedSize || w.size,
          preMaximizedPosition: undefined,
          preMaximizedSize: undefined,
        };
      } else {
        // Maximize - fill screen below menu bar (20px)
        const menuBarHeight = getMenuBarHeight();
        return {
          ...w,
          maximized: true,
          preMaximizedPosition: w.position,
          preMaximizedSize: w.size,
          position: { x: 0, y: menuBarHeight },
          size: {
            width: window.innerWidth,
            height: window.innerHeight - menuBarHeight,
          },
        };
      }
    });

    set({ windows: newWindows });

    // Save to localStorage (debounced)
    debouncedSave(newWindows, get().nextZIndex);
  },

  updateWindowTitle: (id, title) => {
    const newWindows = get().windows.map((w) =>
      w.id === id ? { ...w, title } : w
    );

    set({ windows: newWindows });

    // Save to localStorage (debounced)
    debouncedSave(newWindows, get().nextZIndex);
  },

  getTopWindow: () => {
    const { windows } = get();
    if (windows.length === 0) return undefined;

    const visibleWindows = windows.filter((w) => !w.minimized);
    if (visibleWindows.length === 0) return undefined;

    return visibleWindows.reduce((top, w) =>
      w.zIndex > top.zIndex ? w : top
    );
  },

  setWindowStyleOverride: (id, patch) => {
    const newWindows = get().windows.map((w) => {
      if (w.id !== id) return w;
      if (patch === null) {
        const { styleOverride: _removed, ...rest } = w;
        void _removed;
        return rest;
      }
      const merged: WindowStyleOverride = { ...(w.styleOverride ?? {}), ...patch };
      if (merged.frame === 'default') delete merged.frame;
      if (merged.sticker === 'default') delete merged.sticker;
      if (merged.tilt === 0) delete merged.tilt;
      if (Object.keys(merged).length === 0) {
        const { styleOverride: _removed, ...rest } = w;
        void _removed;
        return rest;
      }
      return { ...w, styleOverride: merged };
    });
    set({ windows: newWindows });
    debouncedSave(newWindows, get().nextZIndex, true);
  },

  loadWindowState: (validItemIds?: Set<string>, serverWindows?: SavedWindowState[]) => {
    try {
      // Try localStorage first (fast, has full WindowState with collapsed etc.)
      let windows: WindowState[] | null = null;
      let nextZIndex = 1;

      const saved = localStorage.getItem(WINDOW_STATE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Validate shape: must have windows array and numeric nextZIndex
        if (
          parsed &&
          typeof parsed === 'object' &&
          Array.isArray(parsed.windows) &&
          typeof parsed.nextZIndex === 'number'
        ) {
          windows = parsed.windows as WindowState[];
          nextZIndex = parsed.nextZIndex;
        } else {
          // Corrupted shape — discard
          console.warn('Invalid window state shape in localStorage, discarding');
          localStorage.removeItem(WINDOW_STATE_KEY);
        }
      }

      // Fall back to server windows if localStorage is empty
      // (happens after logout/login, new device, cleared cache, etc.)
      if ((!windows || windows.length === 0) && serverWindows && serverWindows.length > 0) {
        windows = serverWindows.map((w, i) => ({
          id: w.id,
          title: w.title,
          position: w.position,
          size: w.size,
          zIndex: w.zIndex || (i + 1),
          minimized: w.minimized,
          maximized: w.maximized,
          collapsed: w.collapsed,
          contentType: w.contentType as WindowState['contentType'],
          contentId: w.contentId,
          ...(w.styleOverride ? { styleOverride: w.styleOverride } : {}),
        }));
        nextZIndex = windows.length + 1;
      }

      if (!windows || windows.length === 0) return;

      // Filter out windows that depend on items that no longer exist
      const validWindows = windows.filter((w) => {
        // Content-dependent windows need their item to still exist
        if (CONTENT_DEPENDENT_TYPES.includes(w.contentType)) {
          if (!w.contentId) return false;
          if (validItemIds && !validItemIds.has(w.contentId)) return false;
        }
        return true;
      });

      // Adjust positions if viewport has changed
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const menuBarHeight = getMenuBarHeight();

      const adjustedWindows = validWindows.map((windowState) => {
        const w = migrateLegacyWindowLayout(windowState);
        let { position } = w;
        const size = w.size;

        // Ensure window is not off-screen
        if (position.x < 0) position = { ...position, x: 0 };
        if (position.y < menuBarHeight) position = { ...position, y: menuBarHeight };
        if (position.x + size.width > viewportWidth) {
          position = { ...position, x: Math.max(0, viewportWidth - size.width) };
        }
        if (position.y + size.height > viewportHeight) {
          position = { ...position, y: Math.max(menuBarHeight, viewportHeight - size.height) };
        }

        // If maximized, recalculate to current viewport size
        if (w.maximized) {
          return {
            ...w,
            position: { x: 0, y: menuBarHeight },
            size: {
              width: viewportWidth,
              height: viewportHeight - menuBarHeight,
            },
          };
        }

        return { ...w, position };
      });

      set({
        windows: adjustedWindows,
        nextZIndex: Math.max(nextZIndex, adjustedWindows.length + 1),
      });
    } catch (e) {
      console.warn('Failed to load window state:', e);
      // Clear corrupted state
      localStorage.removeItem(WINDOW_STATE_KEY);
    }
  },

  loadVisitorWindows: (serverWindows: SavedWindowState[], validItemIds: Set<string>) => {
    try {
      if (!serverWindows || serverWindows.length === 0) return;

      // Only restore visitor-safe window types (never owner-only tools like
      // Appearance, Bazaar, Custom CSS, Preferences, Trash, or Share).
      const VISITOR_SAFE_TYPES = new Set<string>([
        'folder',
        'image',
        'text',
        'markdown',
        'code',
        'audio',
        'video',
        'pdf',
        'link',
        'widget',
        'clock',
        'calculator',
        'profile',
        'fetch',
        'app',
        'console-player',
      ]);

      // Filter windows that are visitor-safe and reference valid public items
      const validWindows = serverWindows.filter((w) => {
        if (!VISITOR_SAFE_TYPES.has(w.contentType)) return false;
        if (CONTENT_DEPENDENT_TYPES.includes(w.contentType)) {
          if (!w.contentId) return false;
          if (!validItemIds.has(w.contentId)) return false;
        }
        return true;
      });

      if (validWindows.length === 0) return;

      // Map server windows to WindowState, adding visitor- prefix to IDs
      // so they match the visitor double-click behavior
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const menuBarHeight = getMenuBarHeight();

      const windowStates: WindowState[] = validWindows.map((w, i) => {
        // Build the visitor-style ID based on contentType
        const visitorId = w.contentId
          ? `visitor-${w.contentType}-${w.contentId}`
          : w.id;

        let position = { ...w.position };
        const size = { ...w.size };

        // Ensure window is not off-screen
        if (position.x < 0) position = { ...position, x: 0 };
        if (position.y < menuBarHeight) position = { ...position, y: menuBarHeight };
        if (position.x + size.width > viewportWidth) {
          position = { ...position, x: Math.max(0, viewportWidth - size.width) };
        }
        if (position.y + size.height > viewportHeight) {
          position = { ...position, y: Math.max(menuBarHeight, viewportHeight - size.height) };
        }

        // If maximized, recalculate to visitor's viewport
        if (w.maximized) {
          position = { x: 0, y: menuBarHeight };
          size.width = viewportWidth;
          size.height = viewportHeight - menuBarHeight;
        }

        return {
          id: visitorId,
          title: w.title,
          position,
          size,
          zIndex: w.zIndex || (i + 1),
          minimized: w.minimized,
          maximized: w.maximized,
          collapsed: w.collapsed,
          contentType: w.contentType as WindowState['contentType'],
          contentId: w.contentId,
          ...(w.styleOverride ? { styleOverride: w.styleOverride } : {}),
        };
      });

      set({
        windows: windowStates,
        nextZIndex: Math.max(1, ...windowStates.map((w) => w.zIndex)) + 1,
      });
    } catch (e) {
      console.warn('Failed to load visitor windows:', e);
    }
  },

  clearWindowState: () => {
    // Only clear in-memory state (for clean UI after logout).
    // Keep localStorage intact — it serves as a fast cache for next login.
    // The server is the source of truth; loadWindowState() falls back to
    // server windows when localStorage doesn't match.
    set({ windows: [], nextZIndex: 1 });
  },

  resetOnLogout: () => {
    // Cancel any pending debounced writes so they can't re-populate
    // localStorage after we clear.
    if (saveTimeout) {
      clearTimeout(saveTimeout);
      saveTimeout = null;
    }
    if (serverSyncTimeout) {
      clearTimeout(serverSyncTimeout);
      serverSyncTimeout = null;
    }
    try {
      localStorage.removeItem(WINDOW_STATE_KEY);
    } catch {
      // Ignore
    }
    set({ windows: [], nextZIndex: 1 });
  },
}));

// ============================================
// Constrain windows to viewport on resize
// ============================================
let resizeTimer: ReturnType<typeof setTimeout> | null = null;
window.addEventListener('resize', () => {
  // Debounce to avoid excessive updates during resize
  if (resizeTimer) clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const { windows } = useWindowStore.getState();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let changed = false;

    const adjusted = windows.map((w) => {
      if (w.minimized) return w;
      const position = clampWindowPosition(w.position, w.size, vw, vh);
      if (position.x === w.position.x && position.y === w.position.y) return w;
      changed = true;
      return { ...w, position };
    });

    if (changed) {
      useWindowStore.setState({ windows: adjusted });
    }
  }, 200);
});
