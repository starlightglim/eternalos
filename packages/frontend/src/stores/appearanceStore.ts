/**
 * Appearance Store for EternalOS
 *
 * Manages all custom appearance settings via a design token system.
 *
 * Architecture:
 *   CustomAppearance → resolveTokens → compileTokensToCSS → applyCompiledTokens → DOM
 *   Profile fields ↔ CustomAppearance via profileToAppearance / appearanceToProfileFields
 *   TOKEN_REGISTRY (tokenSchema.ts) is the single source of truth for all properties.
 */

import { create } from 'zustand';
import { updateProfile, isApiConfigured } from '../services/api';
import { useUndoStore } from './undoStore';
import { sanitizeCustomCSS } from '../utils/cssSanitizer';
import { normalizeCSSSelectorAliases } from '../utils/cssSelectorAliases';
import {
  compileTokensToCSS,
  applyCompiledTokens,
  clearCompiledTokens,
  resolveTokensFromAppearance,
} from '../tokens/tokenCompiler';
import { findTokenDefinition } from '../tokens/tokenSchema';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CustomAppearance {
  // Colors
  accentColor?: string;
  desktopColor?: string;
  windowBgColor?: string;
  titleBarBgColor?: string;
  titleBarTextColor?: string;
  windowBorderColor?: string;
  buttonBgColor?: string;
  buttonTextColor?: string;
  buttonBorderColor?: string;
  labelColor?: string;
  // Typography
  systemFont?: string;
  bodyFont?: string;
  monoFont?: string;
  fontSmoothing?: boolean;
  // Shape
  windowBorderRadius?: number;
  controlBorderRadius?: number;
  windowShadow?: number;
  windowOpacity?: number;
  // Custom CSS
  customCSS?: string;
  // Extended design tokens (for new properties beyond legacy fields)
  designTokens?: Record<string, string | number | boolean>;
  // Variant selections per slot (e.g. { 'window.chrome': 'flat', 'window.titleBar': 'gradient' })
  variants?: Record<string, string>;
}

// ---------------------------------------------------------------------------
// Profile ↔ Appearance helpers
// ---------------------------------------------------------------------------

/** All legacy appearance field names that map to flat UserProfile fields. */
export const APPEARANCE_PROFILE_KEYS: (keyof CustomAppearance)[] = [
  'accentColor', 'desktopColor', 'windowBgColor',
  'titleBarBgColor', 'titleBarTextColor', 'windowBorderColor',
  'buttonBgColor', 'buttonTextColor', 'buttonBorderColor',
  'labelColor',
  'systemFont', 'bodyFont', 'monoFont', 'fontSmoothing',
  'windowBorderRadius', 'controlBorderRadius', 'windowShadow', 'windowOpacity',
  'customCSS',
];

/**
 * Extract a CustomAppearance from any object that has matching keys
 * (e.g., a UserProfile from the API). Only includes defined values.
 */
export function profileToAppearance(profile: Record<string, unknown>): CustomAppearance {
  const appearance: Record<string, unknown> = {};
  for (const key of APPEARANCE_PROFILE_KEYS) {
    if (profile[key] !== undefined) {
      appearance[key] = profile[key];
    }
  }
  // Also carry over designTokens blob if present
  if (profile['designTokens'] !== undefined) {
    appearance['designTokens'] = profile['designTokens'];
  }
  // Carry over variant selections
  if (profile['variants'] !== undefined) {
    appearance['variants'] = profile['variants'];
  }
  return appearance as CustomAppearance;
}

/**
 * Convert a CustomAppearance into a flat object suitable for updateProfile().
 *
 * A key that is PRESENT with an `undefined` value is an explicit local clear
 * (Appearance "Reset", a preset switch away from a themed rice, or a
 * per-control reset button all set fields to undefined). It is sent as
 * `null`, which the server treats as "remove this saved field" — otherwise
 * previously saved fields would survive the reset and come back on reload.
 * Keys that are simply absent are left out, as before.
 */
export function appearanceToProfileFields(appearance: CustomAppearance): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const key of APPEARANCE_PROFILE_KEYS) {
    const value = appearance[key];
    if (value !== undefined) {
      fields[key] = value;
    } else if (key in appearance) {
      fields[key] = null;
    }
  }
  if (appearance.designTokens && Object.keys(appearance.designTokens).length > 0) {
    fields['designTokens'] = appearance.designTokens;
  } else if ('designTokens' in appearance && appearance.designTokens === undefined) {
    fields['designTokens'] = null;
  }
  if (appearance.variants && Object.keys(appearance.variants).length > 0) {
    fields['variants'] = appearance.variants;
  } else if ('variants' in appearance && appearance.variants === undefined) {
    fields['variants'] = null;
  }
  return fields;
}

/**
 * Check whether a profile has any appearance settings at all.
 */
export function profileHasAppearance(profile: Record<string, unknown>): boolean {
  if (APPEARANCE_PROFILE_KEYS.some((key) => profile[key] !== undefined)) return true;
  const dt = profile['designTokens'];
  if (dt && typeof dt === 'object' && Object.keys(dt as Record<string, unknown>).length > 0) return true;
  const variants = profile['variants'];
  if (variants && typeof variants === 'object' && Object.keys(variants as Record<string, unknown>).length > 0) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Apply / Clear — delegates to the token compiler
// ---------------------------------------------------------------------------

/**
 * Apply custom appearance settings to the document.
 * Exported for use in visitor mode (to apply owner's appearance).
 */
export function applyAppearance(appearance: CustomAppearance) {
  // Resolve flat appearance fields to token map
  const tokens = resolveTokensFromAppearance(appearance as Record<string, unknown>);

  // Compile tokens → CSS (pure function, no DOM)
  // Pass active variants so conditional tokens are filtered correctly
  const compiled = compileTokensToCSS(tokens, appearance.variants);

  // Apply to DOM (CSS vars + structured rules + body styles)
  applyCompiledTokens(compiled);

  // Apply custom CSS (separate pipeline: scoping + sanitization)
  applyCustomCSS(appearance.customCSS);
}

/**
 * Clear all custom appearance settings from the document.
 * Used when leaving visitor mode to restore the user's own appearance.
 */
export function clearAppearance() {
  lastAppliedCustomCSS = undefined;
  clearCompiledTokens();
}

/**
 * Apply the profile returned by a CSS-history revert
 * (POST /api/css-history/:versionId/revert) to the appearance store.
 *
 * The revert endpoint responds with the FULL updated profile, not just the
 * restored customCSS. The restore must therefore flow through
 * profileToAppearance: a hand-rolled field list here previously dropped
 * typography (systemFont/bodyFont/monoFont), windowOpacity, designTokens, and
 * variants — wiping them from the session (and localStorage) until the next
 * full desktop sync.
 */
export function applyCSSRevertProfile(profile: Record<string, unknown>): void {
  useAppearanceStore.getState().loadAppearance(profileToAppearance(profile));
}

/**
 * Update a design token by its path. Routes to the correct storage location:
 * - Tokens with profileKey → flat fields on CustomAppearance
 * - Tokens without profileKey → designTokens blob
 *
 * Uses findTokenDefinition so variant-registered conditional tokens (the
 * sprite/skin system — chrome.sprite.*, buttons.sprite.*, …) route through
 * the same pipeline as registry tokens; unknown paths still no-op.
 */
export function buildTokenUpdate(
  path: string,
  value: string | number | boolean | undefined,
  currentAppearance: CustomAppearance
): Partial<CustomAppearance> {
  const token = findTokenDefinition(path);
  if (!token) return {};

  if (token.profileKey) {
    // Legacy flat field
    return { [token.profileKey]: value };
  } else {
    // Extended token → designTokens blob
    const dt = { ...(currentAppearance.designTokens || {}) };
    if (value === undefined || value === '' || value === token.defaultValue) {
      delete dt[path];
    } else {
      dt[path] = value;
    }
    return { designTokens: Object.keys(dt).length > 0 ? dt : undefined };
  }
}

/**
 * Read a token value from a CustomAppearance by path.
 */
export function getTokenValue(
  path: string,
  appearance: CustomAppearance
): string | number | boolean | undefined {
  const token = findTokenDefinition(path);
  if (!token) return undefined;

  if (token.profileKey) {
    return (appearance as Record<string, unknown>)[token.profileKey] as string | number | boolean | undefined;
  } else {
    return appearance.designTokens?.[path];
  }
}

// ---------------------------------------------------------------------------
// Custom CSS injection
// ---------------------------------------------------------------------------
// The security-critical scoping + sanitization transform lives in
// `utils/cssSanitizer.ts` (pure, unit-tested). This is only the DOM wrapper.

let lastAppliedCustomCSS: string | undefined = undefined;

export function applyCustomCSS(css: string | undefined) {
  if (typeof document === 'undefined') return;
  const normalized = css ?? '';
  let style = document.getElementById('eternalos-custom-css') as HTMLStyleElement | null;
  if (normalized === lastAppliedCustomCSS && (normalized === '' ? !style : Boolean(style))) {
    return;
  }
  lastAppliedCustomCSS = normalized;

  const scopedCSS = sanitizeCustomCSS(css);
  if (!scopedCSS) {
    style?.remove();
    return;
  }

  if (!style) {
    style = document.createElement('style');
    style.id = 'eternalos-custom-css';
    document.head.appendChild(style);
  }
  if (style.textContent !== scopedCSS) {
    style.textContent = scopedCSS;
  }
}

// ---------------------------------------------------------------------------
// Local persistence
// ---------------------------------------------------------------------------

const APPEARANCE_STORAGE_KEY = 'eternalos-appearance';

// Bumped whenever the local look is committed (save acked, explicit load,
// reset). A server snapshot fetched before the latest commit is older than
// what the user has and must not repaint it.
let appearanceCommitSeq = 0;

/** Stamp to capture before fetching a server appearance snapshot. */
export function currentAppearanceCommitSeq(): number {
  return appearanceCommitSeq;
}

function loadSavedAppearance(): CustomAppearance {
  try {
    const saved = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (saved) return JSON.parse(saved);
  } catch {
    // Ignore
  }
  return {};
}

function saveLocalAppearance(appearance: CustomAppearance) {
  try {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(appearance));
  } catch {
    // Ignore
  }
}

// ---------------------------------------------------------------------------
// Zustand Store
// ---------------------------------------------------------------------------

const MAX_HISTORY_STEPS = 40;
const HISTORY_COALESCE_MS = 350;

function cloneAppearance(a: CustomAppearance): CustomAppearance {
  return {
    ...a,
    ...(a.designTokens ? { designTokens: { ...a.designTokens } } : {}),
    ...(a.variants ? { variants: { ...a.variants } } : {}),
  };
}

interface AppearanceStore {
  appearance: CustomAppearance;
  originalAppearance: CustomAppearance;
  customCSSPreview?: string;
  customCSSPreviewSummary?: string;
  isLoading: boolean;
  hasUnsavedChanges: boolean;
  undoStack: CustomAppearance[];
  redoStack: CustomAppearance[];
  canUndo: boolean;
  canRedo: boolean;

  updateAppearance: (updates: Partial<CustomAppearance>) => void;
  setAccentColor: (color: string) => void;
  setDesktopColor: (color: string) => void;
  setWindowBgColor: (color: string) => void;
  setFontSmoothing: (enabled: boolean) => void;
  setCustomCSS: (css: string) => void;
  setCustomCSSPreview: (css: string, summary?: string) => void;
  clearCustomCSSPreview: () => void;
  resetAppearance: () => void;
  /** Step backward through recent customization edits (coalesces rapid drags). */
  undoAppearance: () => void;
  /** Step forward through undone customization edits. */
  redoAppearance: () => void;
  /** Throw away unsaved edits: back to the last saved look. */
  discardChanges: () => void;
  saveAppearance: () => Promise<void>;
  loadAppearance: (appearance: CustomAppearance) => void;
  /**
   * Restore an exact appearance snapshot — the .estheme preview Revert path.
   * Unlike loadAppearance this NEVER persists: the restored state is whatever
   * the user had before the preview (saved or not), so localStorage keeps the
   * last-saved mirror and the unsaved flag is whatever the snapshot carried.
   */
  restoreAppearanceSnapshot: (appearance: CustomAppearance, wasUnsaved: boolean) => void;
  /**
   * Reconcile with the appearance the server holds (desktop sync, refresh
   * after an assistant turn). Always runs — an empty appearance is a reset to
   * defaults and must clear the old look. The server copy becomes the saved
   * baseline (and the localStorage mirror), but while the user has unsaved
   * edits or a CSS preview open, their preview stays on screen: a background
   * refresh must never clobber work in progress. Discard then lands on the
   * server copy.
   */
  syncFromServer: (appearance: CustomAppearance, fetchedAtSeq?: number) => void;
  /** Forget the current account's look entirely (logout / session expiry). */
  reset: () => void;
}

export const useAppearanceStore = create<AppearanceStore>((set, get) => {
  const initialAppearance = loadSavedAppearance();
  let lastHistoryPushAt = 0;

  const pushHistory = (current: CustomAppearance, existingStack: CustomAppearance[]): CustomAppearance[] => {
    const now = Date.now();
    // Coalesce continuous slider / color-picker drags into one undo step
    if (existingStack.length > 0 && now - lastHistoryPushAt < HISTORY_COALESCE_MS) {
      lastHistoryPushAt = now;
      return existingStack;
    }
    lastHistoryPushAt = now;
    const next = [...existingStack, cloneAppearance(current)];
    return next.length > MAX_HISTORY_STEPS ? next.slice(next.length - MAX_HISTORY_STEPS) : next;
  };

  // Apply saved appearance once the store is created. Guard on `document` so
  // importing the store without a DOM (SSR, unit tests) can't throw an
  // unhandled rejection from the microtask — there is nothing to paint anyway.
  if (typeof document !== 'undefined') {
    queueMicrotask(() => {
      applyAppearance(initialAppearance);
    });
  }

  return {
    appearance: initialAppearance,
    originalAppearance: initialAppearance,
    customCSSPreview: undefined,
    customCSSPreviewSummary: undefined,
    isLoading: false,
    hasUnsavedChanges: false,
    undoStack: [],
    redoStack: [],
    canUndo: false,
    canRedo: false,

    updateAppearance: (updates: Partial<CustomAppearance>) => {
      const prev = get().appearance;
      const undoStack = pushHistory(prev, get().undoStack);
      const newAppearance = { ...prev, ...updates };
      applyAppearance(newAppearance);
      set({
        appearance: newAppearance,
        hasUnsavedChanges: true,
        undoStack,
        redoStack: [],
        canUndo: undoStack.length > 0,
        canRedo: false,
      });
      useUndoStore.getState().record({
        label: 'Appearance change',
        coalesceKey: 'appearance',
        coalesceMs: 650,
        undo: () => get().undoAppearance(),
        redo: () => get().redoAppearance(),
      });
    },

    setAccentColor: (color: string) => {
      get().updateAppearance({ accentColor: color });
    },

    setDesktopColor: (color: string) => {
      get().updateAppearance({ desktopColor: color });
    },

    setWindowBgColor: (color: string) => {
      get().updateAppearance({ windowBgColor: color });
    },

    setFontSmoothing: (enabled: boolean) => {
      get().updateAppearance({ fontSmoothing: enabled });
    },

    setCustomCSS: (css: string) => {
      const normalizedCSS = normalizeCSSSelectorAliases(css);
      const prev = get().appearance;
      const undoStack = pushHistory(prev, get().undoStack);
      const newAppearance = { ...prev, customCSS: normalizedCSS };
      applyCustomCSS(normalizedCSS);
      set({
        appearance: newAppearance,
        customCSSPreview: undefined,
        customCSSPreviewSummary: undefined,
        hasUnsavedChanges: true,
        undoStack,
        redoStack: [],
        canUndo: undoStack.length > 0,
        canRedo: false,
      });
      useUndoStore.getState().record({
        label: 'Custom CSS change',
        coalesceKey: 'appearance-css',
        coalesceMs: 650,
        undo: () => get().undoAppearance(),
        redo: () => get().redoAppearance(),
      });
    },

    setCustomCSSPreview: (css: string, summary?: string) => {
      const normalizedCSS = normalizeCSSSelectorAliases(css);
      applyCustomCSS(normalizedCSS);
      set({ customCSSPreview: normalizedCSS, customCSSPreviewSummary: summary });
    },

    clearCustomCSSPreview: () => {
      applyCustomCSS(get().appearance.customCSS);
      set({ customCSSPreview: undefined, customCSSPreviewSummary: undefined });
    },

    resetAppearance: () => {
      const prev = get().appearance;
      lastHistoryPushAt = 0; // Always make a full reset its own undoable step
      const undoStack = pushHistory(prev, get().undoStack);
      clearAppearance();
      // Mark every resettable field as explicitly cleared (present but
      // undefined). The next save turns these into `null` tombstones in the
      // PATCH payload (see appearanceToProfileFields), so the server REMOVES
      // the saved fields instead of keeping them around to resurface on the
      // next reload.
      const cleared: Record<string, unknown> = {};
      for (const key of APPEARANCE_PROFILE_KEYS) {
        cleared[key] = undefined;
      }
      cleared['designTokens'] = undefined;
      cleared['variants'] = undefined;
      set({
        appearance: cleared as CustomAppearance,
        customCSSPreview: undefined,
        customCSSPreviewSummary: undefined,
        hasUnsavedChanges: true,
        undoStack,
        redoStack: [],
        canUndo: undoStack.length > 0,
        canRedo: false,
      });
      useUndoStore.getState().record({
        label: 'Reset appearance',
        undo: () => get().undoAppearance(),
        redo: () => get().redoAppearance(),
      });
    },

    undoAppearance: () => {
      const { undoStack, redoStack, appearance } = get();
      if (undoStack.length === 0) return;
      lastHistoryPushAt = 0;
      const previous = undoStack[undoStack.length - 1];
      const nextUndo = undoStack.slice(0, -1);
      const nextRedo = [...redoStack, cloneAppearance(appearance)].slice(-MAX_HISTORY_STEPS);
      applyAppearance(previous);
      set({
        appearance: previous,
        hasUnsavedChanges: true,
        undoStack: nextUndo,
        redoStack: nextRedo,
        canUndo: nextUndo.length > 0,
        canRedo: nextRedo.length > 0,
      });
    },

    redoAppearance: () => {
      const { undoStack, redoStack, appearance } = get();
      if (redoStack.length === 0) return;
      lastHistoryPushAt = 0;
      const next = redoStack[redoStack.length - 1];
      const nextRedo = redoStack.slice(0, -1);
      const nextUndo = [...undoStack, cloneAppearance(appearance)].slice(-MAX_HISTORY_STEPS);
      applyAppearance(next);
      set({
        appearance: next,
        hasUnsavedChanges: true,
        undoStack: nextUndo,
        redoStack: nextRedo,
        canUndo: nextUndo.length > 0,
        canRedo: nextRedo.length > 0,
      });
    },

    discardChanges: () => {
      lastHistoryPushAt = 0;
      get().restoreAppearanceSnapshot(get().originalAppearance, false);
      set({
        customCSSPreview: undefined,
        customCSSPreviewSummary: undefined,
        undoStack: [],
        redoStack: [],
        canUndo: false,
        canRedo: false,
      });
    },

    saveAppearance: async () => {
      const { appearance } = get();
      set({ isLoading: true });

      try {
        if (isApiConfigured) {
          await updateProfile(appearanceToProfileFields(appearance) as Parameters<typeof updateProfile>[0]);
        }
        saveLocalAppearance(appearance);
        appearanceCommitSeq++;

        set({
          originalAppearance: appearance,
          customCSSPreview: undefined,
          customCSSPreviewSummary: undefined,
          hasUnsavedChanges: false,
          isLoading: false,
        });
      } catch (error) {
        console.error('Failed to save appearance:', error);
        set({ isLoading: false });
        throw error;
      }
    },

    loadAppearance: (appearance: CustomAppearance) => {
      appearanceCommitSeq++;
      lastHistoryPushAt = 0;
      applyAppearance(appearance);
      saveLocalAppearance(appearance);
      set({
        appearance,
        originalAppearance: appearance,
        customCSSPreview: undefined,
        customCSSPreviewSummary: undefined,
        hasUnsavedChanges: false,
        undoStack: [],
        redoStack: [],
        canUndo: false,
        canRedo: false,
      });
    },

    restoreAppearanceSnapshot: (appearance: CustomAppearance, wasUnsaved: boolean) => {
      lastHistoryPushAt = 0;
      applyAppearance(appearance);
      set({
        appearance,
        hasUnsavedChanges: wasUnsaved,
        undoStack: [],
        redoStack: [],
        canUndo: false,
        canRedo: false,
      });
    },

    syncFromServer: (appearance: CustomAppearance, fetchedAtSeq?: number) => {
      // Fetched before the latest local commit: older than what we have.
      if (fetchedAtSeq !== undefined && fetchedAtSeq !== appearanceCommitSeq) return;
      saveLocalAppearance(appearance);
      const { hasUnsavedChanges, customCSSPreview } = get();
      if (hasUnsavedChanges || customCSSPreview !== undefined) {
        set({ originalAppearance: appearance });
        return;
      }
      applyAppearance(appearance);
      set({ appearance, originalAppearance: appearance });
    },

    reset: () => {
      appearanceCommitSeq++;
      clearAppearance();
      try {
        localStorage.removeItem(APPEARANCE_STORAGE_KEY);
      } catch {
        // Ignore
      }
      set({
        appearance: {},
        originalAppearance: {},
        customCSSPreview: undefined,
        customCSSPreviewSummary: undefined,
        isLoading: false,
        hasUnsavedChanges: false,
      });
    },
  };
});
