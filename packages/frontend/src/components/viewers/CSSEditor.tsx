/**
 * CSSEditor — EternalOS Custom CSS Studio
 *
 * Full-featured live stylesheet studio for customizing desktop surfaces,
 * windows, menu bar, dock, icons, and stickers:
 *   - Syntax-highlighted code editor with synchronized line-number gutter
 *   - Live-as-you-type preview unified on `sanitizeCustomCSS` / `applyCustomCSS`
 *   - Real-time validation with clickable line-numbered errors & warnings
 *   - Tab/Shift+Tab indent, Enter auto-indent, ⌘S save, ⌘/ comment toggle, Format
 *   - Dock Right / Float drawer toggle for side-by-side live editing
 *   - Pick Element integration (targets menu bar, dock, titlebars, eos-name, etc.)
 *   - Curated verified Snippets, searchable Selectors & Live Theme Vars, Assets, History
 *   - Import / Export `.css` files + live loading from desktop `.css` files
 */

import {
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useId,
} from 'react';
import { Highlight, themes } from 'prism-react-renderer';
import { listCSSVersions, revertCSSVersion } from '../../services/api';
import type { CustomCSSVersion } from '../../services/api';
import {
  useAppearanceStore,
  applyCustomCSS,
  applyCSSRevertProfile,
} from '../../stores/appearanceStore';
import { useWindowStore } from '../../stores/windowStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { useCSSPickerStore } from '../../stores/cssPickerStore';
import {
  MAX_CUSTOM_CSS_BYTES,
  validateCustomCSS,
  formatCustomCSS,
  sanitizeCustomCSS,
  inspectCustomCSSRules,
} from '../../utils/cssSanitizer';
import { CSS_EDITOR_LOAD_EVENT } from '../../utils/openCSSEditor';
import { getMenuBarHeight } from '../../utils/layout';
import { findNextGridPosition } from '../../utils/onboardingPresets';
import { slugify } from '../../utils/slugify';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard';
import { CSSAssetPanel } from './CSSAssetPanel';
import { CSSQuickBuilder } from './CSSQuickBuilder';
import {
  getCSSAutocompleteContext,
  getCSSAutocompleteSuggestions,
  type AutocompleteContext,
  type AutocompleteItem,
} from './cssAutocomplete';
import {
  CSS_SELECTOR_CATALOG,
  CSS_SNIPPETS,
  THEME_VAR_DEFINITIONS,
  type SnippetCategory,
} from './cssStudioCatalog';
import styles from './CSSEditor.module.css';

type DrawerTab = 'builder' | 'snippets' | 'inspect' | 'assets' | 'history';
type SaveState = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

const DRAWER_TABS: Array<{ id: DrawerTab; label: string }> = [
  { id: 'builder', label: 'Quick Style' },
  { id: 'snippets', label: 'Snippets' },
  { id: 'inspect', label: 'Inspect & Vars' },
  { id: 'assets', label: 'Assets' },
  { id: 'history', label: 'History' },
];

const SNIPPET_CATEGORIES: Array<{ id: SnippetCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'windows', label: 'Windows' },
  { id: 'bars', label: 'Bar & Dock' },
  { id: 'icons', label: 'Icons' },
  { id: 'effects', label: 'Effects' },
  { id: 'vibes', label: 'Full Vibes' },
];

const PLACEHOLDER_CSS = `/* Write live Custom CSS for your desktop — changes preview automatically!

.menu-bar {
  background: rgba(18, 22, 34, 0.86);
  color: #f4f7ff;
}

.window {
  border-radius: 12px;
  overflow: hidden;
}

.desktop-icon:hover {
  transform: translateY(-3px);
}
*/`;

const hasNativeFocusGroup =
  typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype;

interface ResolvedThemeVar {
  name: string;
  label: string;
  category: 'Core' | 'Chrome' | 'Bars & Icons';
  value: string;
  isColor: boolean;
}

function readLiveThemeVars(): ResolvedThemeVar[] {
  if (typeof document === 'undefined' || typeof getComputedStyle === 'undefined') {
    return [];
  }
  const desktopEl = document.querySelector('.user-desktop') ?? document.documentElement;
  const rootStyle = getComputedStyle(document.documentElement);
  const desktopStyle = getComputedStyle(desktopEl);

  return THEME_VAR_DEFINITIONS.map((def) => {
    const fromDesktop = desktopStyle.getPropertyValue(def.name).trim();
    const fromRoot = rootStyle.getPropertyValue(def.name).trim();
    const value = fromDesktop || fromRoot || 'unset';
    return {
      name: def.name,
      label: def.label,
      category: def.category,
      value,
      isColor: Boolean(def.isColor && value !== 'unset'),
    };
  });
}

function computeCursorLineCol(text: string, selectionStart: number): { line: number; col: number } {
  const before = text.slice(0, selectionStart);
  const lastNewline = before.lastIndexOf('\n');
  let line = 1;
  for (let i = 0; i < before.length; i++) {
    if (before.charCodeAt(i) === 10) line++;
  }
  const col = lastNewline === -1 ? selectionStart + 1 : selectionStart - lastNewline;
  return { line, col };
}

export function CSSEditor() {
  const appearance = useAppearanceStore((s) => s.appearance);
  const customCSSPreview = useAppearanceStore((s) => s.customCSSPreview);
  const customCSSPreviewSummary = useAppearanceStore((s) => s.customCSSPreviewSummary);
  const setCustomCSS = useAppearanceStore((s) => s.setCustomCSS);
  const saveAppearance = useAppearanceStore((s) => s.saveAppearance);
  const clearCustomCSSPreview = useAppearanceStore((s) => s.clearCustomCSSPreview);
  const isLoading = useAppearanceStore((s) => s.isLoading);

  const {
    isActive: pickerActive,
    activate: activatePicker,
    deactivate: deactivatePicker,
  } = useCSSPickerStore();

  const desktopItems = useDesktopStore((s) => s.items);
  const addDesktopItem = useDesktopStore((s) => s.addItem);
  const updateDesktopItem = useDesktopStore((s) => s.updateItem);

  const savedCSS = appearance.customCSS ?? '';

  // Initialize from an active preview (e.g., opened from a `.css` file or AI preview)
  const [cssDraft, setCssDraft] = useState<string | null>(() =>
    customCSSPreview !== undefined ? customCSSPreview : null
  );
  const [externalBanner, setExternalBanner] = useState<string | null>(() =>
    customCSSPreview !== undefined
      ? customCSSPreviewSummary || 'Preview active — save to keep changes'
      : null
  );
  const [livePreview, setLivePreview] = useState(true);
  const [activeDrawer, setActiveDrawer] = useState<DrawerTab | null>(null);
  const [snippetCategory, setSnippetCategory] = useState<SnippetCategory>('all');
  const [inspectQuery, setInspectQuery] = useState('');
  const [showCompiledCSS, setShowCompiledCSS] = useState(false);
  const [themeVars, setThemeVars] = useState<ResolvedThemeVar[]>(() => readLiveThemeVars());

  // Context-aware autocomplete state
  const [autocompleteCtx, setAutocompleteCtx] = useState<AutocompleteContext | null>(null);
  const [autocompleteIdx, setAutocompleteIdx] = useState(0);
  const [savingDesktopFile, setSavingDesktopFile] = useState(false);

  const [saveState, setSaveState] = useState<SaveState>(() =>
    customCSSPreview !== undefined ? 'unsaved' : 'idle'
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const [isDocked, setIsDocked] = useState(false);
  const preDockRectRef = useRef<{
    position: { x: number; y: number };
    size: { width: number; height: number };
  } | null>(null);

  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [history, setHistory] = useState<CustomCSSVersion[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(null);
  const [expandedVersionId, setExpandedVersionId] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const tablistRef = useRef<HTMLDivElement>(null);
  const saveStateTimerRef = useRef<number | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const [toolbarActiveIdx, setToolbarActiveIdx] = useState(0);

  const tabIdPrefix = useId();

  const cssInput = cssDraft !== null ? cssDraft : savedCSS;
  const hasUnsavedChanges = cssDraft !== null && cssDraft !== savedCSS;
  const hasUnsavedRef = useRef(hasUnsavedChanges);
  useEffect(() => {
    hasUnsavedRef.current = hasUnsavedChanges;
  }, [hasUnsavedChanges]);

  // Warn before reloading/closing tab while unsaved CSS edits exist
  useUnsavedGuard(hasUnsavedChanges);

  const validation = useMemo(() => validateCustomCSS(cssInput), [cssInput]);
  const lines = useMemo(() => cssInput.split('\n'), [cssInput]);

  const desktopItemSlugs = useMemo(
    () =>
      desktopItems
        .filter((item) => !item.isTrashed)
        .map((item) => ({
          slug: slugify(item.name),
          name: item.name,
          type: item.type,
        }))
        .filter((entry) => entry.slug.length > 0),
    [desktopItems]
  );

  const autocompleteItems = useMemo<AutocompleteItem[]>(() => {
    if (!autocompleteCtx) return [];
    return getCSSAutocompleteSuggestions(autocompleteCtx, desktopItemSlugs, themeVars);
  }, [autocompleteCtx, desktopItemSlugs, themeVars]);

  const compiledCSS = useMemo(() => sanitizeCustomCSS(cssInput), [cssInput]);

  const ruleMatches = useMemo(() => {
    const inspected = inspectCustomCSSRules(cssInput);
    if (typeof document === 'undefined') {
      return inspected.map((r) => ({ ...r, matchCount: -1 }));
    }
    return inspected.map((r) => {
      if (!r.probeSelector) return { ...r, matchCount: 0 };
      try {
        return { ...r, matchCount: document.querySelectorAll(r.probeSelector).length };
      } catch {
        return { ...r, matchCount: -1 };
      }
    });
  }, [cssInput]);

  const unmatchedRuleCount = useMemo(
    () => ruleMatches.filter((r) => r.matchCount === 0).length,
    [ruleMatches]
  );

  const diagnosticsByLine = useMemo(() => {
    const map = new Map<number, 'error' | 'warning'>();
    for (const d of validation.diagnostics) {
      if (!d.line) continue;
      const existing = map.get(d.line);
      if (existing !== 'error') {
        map.set(d.line, d.severity);
      }
    }
    return map;
  }, [validation.diagnostics]);

  const announce = useCallback((msg: string) => {
    setAnnouncement('');
    window.setTimeout(() => setAnnouncement(msg), 16);
  }, []);

  // Live preview effect: unified single path through `applyCustomCSS`
  useEffect(() => {
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }

    if (!livePreview) {
      applyCustomCSS(savedCSS);
      return;
    }

    if (cssDraft === null || !validation.valid) {
      return;
    }

    previewTimerRef.current = window.setTimeout(() => {
      applyCustomCSS(cssDraft);
      previewTimerRef.current = null;
    }, 110);

    return () => {
      if (previewTimerRef.current !== null) {
        window.clearTimeout(previewTimerRef.current);
        previewTimerRef.current = null;
      }
    };
  }, [cssDraft, livePreview, savedCSS, validation.valid]);

  // Listen for external stylesheet loads (e.g., CodeViewer "Edit in Custom CSS")
  useEffect(() => {
    const onExternalLoad = (event: Event) => {
      const detail = (event as CustomEvent<{ css: string; summary?: string }>).detail;
      if (typeof detail?.css !== 'string') return;
      setCssDraft(detail.css);
      setExternalBanner(detail.summary ?? 'Loaded stylesheet — live previewing (unsaved)');
      setLivePreview(true);
      setSaveState('unsaved');
      setSaveError(null);
      setConfirmClear(false);
      applyCustomCSS(detail.css);
      announce('Stylesheet loaded into editor');
    };
    window.addEventListener(CSS_EDITOR_LOAD_EVENT, onExternalLoad);
    return () => window.removeEventListener(CSS_EDITOR_LOAD_EVENT, onExternalLoad);
  }, [announce]);

  // Clean up timers, picker, and revert unsaved preview on unmount
  useEffect(() => {
    return () => {
      deactivatePicker();
      if (saveStateTimerRef.current !== null) {
        window.clearTimeout(saveStateTimerRef.current);
      }
      if (previewTimerRef.current !== null) {
        window.clearTimeout(previewTimerRef.current);
      }
      if (hasUnsavedRef.current) {
        const state = useAppearanceStore.getState();
        state.clearCustomCSSPreview();
        applyCustomCSS(state.appearance.customCSS);
      }
    };
  }, [deactivatePicker]);

  const loadHistory = useCallback(async () => {
    setIsHistoryLoading(true);
    setHistoryError(null);
    try {
      setHistory(await listCSSVersions());
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : 'Failed to load CSS history');
    } finally {
      setIsHistoryLoading(false);
    }
  }, []);

  const markDirty = useCallback((nextValue: string) => {
    if (saveStateTimerRef.current !== null) {
      window.clearTimeout(saveStateTimerRef.current);
      saveStateTimerRef.current = null;
    }
    setCssDraft(nextValue);
    setSaveState(nextValue === savedCSS ? 'idle' : 'unsaved');
    setSaveError(null);
    setConfirmClear(false);
  }, [savedCSS]);

  const updateCursorFromElement = useCallback((el: HTMLTextAreaElement) => {
    setCursor(computeCursorLineCol(el.value, el.selectionStart));
  }, []);

  const handleApply = useCallback(async () => {
    const check = validateCustomCSS(cssInput);
    if (!check.valid) {
      setSaveState('error');
      setSaveError(check.error || 'Fix CSS errors before saving');
      announce(check.error || 'Fix CSS errors before saving');
      return;
    }

    setSaveState('saving');
    setSaveError(null);
    setCustomCSS(cssInput);
    try {
      await saveAppearance();
      clearCustomCSSPreview();
      setCssDraft(null);
      setExternalBanner(null);
      setConfirmClear(false);
      setSaveState('saved');
      announce('Custom CSS saved');
      if (activeDrawer === 'history') {
        void loadHistory();
      }
      if (saveStateTimerRef.current !== null) {
        window.clearTimeout(saveStateTimerRef.current);
      }
      saveStateTimerRef.current = window.setTimeout(() => {
        setSaveState('idle');
        saveStateTimerRef.current = null;
      }, 2500);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save custom CSS';
      setSaveState('error');
      setSaveError(message);
      announce(message);
    }
  }, [
    activeDrawer,
    announce,
    clearCustomCSSPreview,
    cssInput,
    loadHistory,
    saveAppearance,
    setCustomCSS,
  ]);

  const handleDiscard = useCallback(() => {
    clearCustomCSSPreview();
    applyCustomCSS(savedCSS);
    setCssDraft(null);
    setExternalBanner(null);
    setSaveState('idle');
    setSaveError(null);
    setConfirmClear(false);
    announce('Unsaved changes discarded');
  }, [announce, clearCustomCSSPreview, savedCSS]);

  const handleConfirmClear = useCallback(() => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    markDirty('');
    if (livePreview) applyCustomCSS('');
    setConfirmClear(false);
    announce('Editor cleared');
  }, [announce, confirmClear, livePreview, markDirty]);

  const handleFormat = useCallback(() => {
    const formatted = formatCustomCSS(cssInput);
    if (formatted !== cssInput) {
      markDirty(formatted);
      announce('CSS formatted');
    } else {
      announce('CSS already formatted');
    }
  }, [announce, cssInput, markDirty]);

  const handleSaveDesktopCSSFile = useCallback(async () => {
    if (savingDesktopFile) return;
    setSavingDesktopFile(true);
    try {
      const targetName = 'Custom Style.css';
      const existing = useDesktopStore
        .getState()
        .items.find(
          (item) =>
            item.type === 'text' &&
            item.parentId === null &&
            !item.isTrashed &&
            item.name.toLowerCase() === targetName.toLowerCase()
        );
      if (existing) {
        await updateDesktopItem(existing.id, { textContent: cssInput });
        setExternalBanner(`Updated "${existing.name}" on your desktop`);
        announce(`Updated ${existing.name} on desktop`);
      } else {
        const now = Date.now();
        await addDesktopItem({
          id: `css-file-${now}`,
          type: 'text',
          name: targetName,
          parentId: null,
          position: findNextGridPosition(useDesktopStore.getState().items, null),
          isPublic: false,
          textContent: cssInput,
          createdAt: now,
          updatedAt: now,
        });
        setExternalBanner(`Saved "${targetName}" to your desktop`);
        announce(`Saved ${targetName} to desktop`);
      }
    } catch {
      announce('Failed to save CSS file to desktop');
    } finally {
      setSavingDesktopFile(false);
    }
  }, [addDesktopItem, announce, cssInput, savingDesktopFile, updateDesktopItem]);

  const applyAutocompleteItem = useCallback(
    (item: AutocompleteItem) => {
      const textarea = textareaRef.current;
      if (!textarea || !autocompleteCtx) return;
      const start = autocompleteCtx.tokenStart;
      const end = textarea.selectionEnd;
      const nextValue = cssInput.slice(0, start) + item.insertText + cssInput.slice(end);
      const nextPos = start + item.insertText.length;
      markDirty(nextValue);
      setAutocompleteCtx(null);
      setAutocompleteIdx(0);
      window.setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(nextPos, nextPos);
        setCursor(computeCursorLineCol(nextValue, nextPos));
      }, 0);
    },
    [autocompleteCtx, cssInput, markDirty]
  );

  const handleExportCSS = useCallback(() => {
    const blob = new Blob([cssInput], { type: 'text/css;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'eternalos-custom.css';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    announce('Downloaded eternalos-custom.css');
  }, [announce, cssInput]);

  const handleImportCSSFile = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        markDirty(text);
        setExternalBanner(`Imported "${file.name}" — live previewing (unsaved)`);
        setLivePreview(true);
        announce(`Imported ${file.name}`);
      };
      reader.readAsText(file);
    },
    [announce, markDirty]
  );

  const toggleDockedDrawer = useCallback(() => {
    const store = useWindowStore.getState();
    const win = store.windows.find((w) => w.contentType === 'css-editor');
    if (!win) return;

    if (!isDocked) {
      preDockRectRef.current = {
        position: { ...win.position },
        size: { ...win.size },
      };
      const drawerWidth = Math.min(440, Math.max(340, Math.round(window.innerWidth * 0.34)));
      const menuH = getMenuBarHeight();
      const drawerHeight = Math.max(420, window.innerHeight - menuH - 16);
      store.setWindowGeometries({
        [win.id]: {
          position: { x: Math.max(8, window.innerWidth - drawerWidth - 8), y: 8 },
          size: { width: drawerWidth, height: drawerHeight },
        },
      });
      setIsDocked(true);
      announce('Docked editor to right side');
    } else {
      const prev = preDockRectRef.current ?? {
        position: { x: 100, y: 40 },
        size: { width: 700, height: 560 },
      };
      store.setWindowGeometries({ [win.id]: prev });
      setIsDocked(false);
      announce('Floated editor window');
    }
  }, [announce, isDocked]);

  const insertAtCursor = useCallback(
    (snippet: string, cursorOffsetInside?: number, padNewlines = false) => {
      const textarea = textareaRef.current;
      const start = textarea ? textarea.selectionStart : cssInput.length;
      const end = textarea ? textarea.selectionEnd : cssInput.length;
      const before = cssInput.slice(0, start);
      const after = cssInput.slice(end);
      const prefix = padNewlines && before.trim().length > 0 && !before.endsWith('\n\n')
        ? before.endsWith('\n')
          ? '\n'
          : '\n\n'
        : '';
      const nextValue = before + prefix + snippet + after;
      markDirty(nextValue);

      const nextPos =
        cursorOffsetInside !== undefined
          ? start + prefix.length + cursorOffsetInside
          : start + prefix.length + snippet.length;

      window.setTimeout(() => {
        if (!textarea) return;
        textarea.focus();
        textarea.setSelectionRange(nextPos, nextPos);
        setCursor(computeCursorLineCol(nextValue, nextPos));
      }, 0);
    },
    [cssInput, markDirty]
  );

  const handleSelectorChosen = useCallback(
    (selector: string) => {
      const block = `${selector} {\n  \n}`;
      insertAtCursor(block, selector.length + 4, true);
      announce(`Inserted ${selector}`);
    },
    [announce, insertAtCursor]
  );

  const handleTogglePicker = useCallback(() => {
    if (pickerActive) {
      deactivatePicker();
    } else {
      setActiveDrawer(null);
      activatePicker(handleSelectorChosen);
    }
  }, [activatePicker, deactivatePicker, handleSelectorChosen, pickerActive]);

  const handleSelectDrawerTab = useCallback(
    (tab: DrawerTab) => {
      setActiveDrawer((prev) => {
        const next = prev === tab ? null : tab;
        if (next === 'history') {
          void loadHistory();
        } else if (next === 'inspect') {
          setThemeVars(readLiveThemeVars());
        }
        return next;
      });
    },
    [loadHistory]
  );

  const handleReplaceWithSnippet = useCallback(
    (name: string, css: string) => {
      markDirty(css);
      setExternalBanner(`Trying "${name}" — click Save to keep or Discard to revert`);
      setLivePreview(true);
      applyCustomCSS(css);
      announce(`Loaded snippet ${name}`);
    },
    [announce, markDirty]
  );

  const handleRestoreVersion = useCallback(
    async (versionId: string) => {
      setRestoringVersionId(versionId);
      setSaveState('saving');
      setSaveError(null);
      setHistoryError(null);

      try {
        const response = await revertCSSVersion(versionId);
        if (!response.profile) {
          throw new Error('Profile response missing after restore');
        }
        applyCSSRevertProfile(response.profile);
        clearCustomCSSPreview();
        setCssDraft(null);
        setExternalBanner(null);
        setSaveState('saved');
        announce('Restored saved CSS version');

        if (response.versions) {
          setHistory(response.versions);
        } else {
          await loadHistory();
        }

        if (saveStateTimerRef.current !== null) {
          window.clearTimeout(saveStateTimerRef.current);
        }
        saveStateTimerRef.current = window.setTimeout(() => {
          setSaveState('idle');
          saveStateTimerRef.current = null;
        }, 2500);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Failed to restore custom CSS version';
        setSaveState('error');
        setSaveError(message);
        setHistoryError(message);
      } finally {
        setRestoringVersionId(null);
      }
    },
    [announce, clearCustomCSSPreview, loadHistory]
  );

  const jumpToLine = useCallback(
    (lineNum: number) => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      const targetLine = Math.max(1, Math.min(lines.length, lineNum));
      let offset = 0;
      for (let i = 0; i < targetLine - 1; i++) {
        offset += lines[i].length + 1;
      }
      textarea.focus();
      textarea.setSelectionRange(offset, offset);
      setCursor({ line: targetLine, col: 1 });
    },
    [lines]
  );

  // Code editor keyboard ergonomics: Autocomplete, Tab, Shift+Tab, Enter auto-indent, ⌘S, ⌘/
  const handleTextareaKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      const textarea = e.currentTarget;
      const value = textarea.value;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;

      // Ctrl + Space → Force open autocomplete suggestions
      if (e.ctrlKey && e.code === 'Space') {
        e.preventDefault();
        setThemeVars(readLiveThemeVars());
        setAutocompleteCtx(getCSSAutocompleteContext(value, start, true));
        setAutocompleteIdx(0);
        return;
      }

      // Active autocomplete keyboard navigation
      if (autocompleteCtx && autocompleteItems.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setAutocompleteIdx((i) => (i + 1) % autocompleteItems.length);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setAutocompleteIdx((i) => (i - 1 + autocompleteItems.length) % autocompleteItems.length);
          return;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          const chosen = autocompleteItems[Math.min(autocompleteIdx, autocompleteItems.length - 1)];
          if (chosen) applyAutocompleteItem(chosen);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          setAutocompleteCtx(null);
          return;
        }
      }

      // Cmd/Ctrl + S → Save
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (hasUnsavedChanges && validation.valid && !isLoading) {
          void handleApply();
        }
        return;
      }

      // Cmd/Ctrl + / → Toggle CSS comment on current line or selection
      if ((e.metaKey || e.ctrlKey) && e.key === '/') {
        e.preventDefault();
        const lineStart = value.lastIndexOf('\n', start - 1) + 1;
        const lineEndIdx = value.indexOf('\n', end);
        const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
        const block = value.slice(lineStart, lineEnd);
        const trimmed = block.trim();
        let replacement: string;
        if (trimmed.startsWith('/*') && trimmed.endsWith('*/')) {
          replacement = block.replace(/\/\*\s?/, '').replace(/\s?\*\//, '');
        } else {
          const leading = block.match(/^\s*/)?.[0] ?? '';
          replacement = `${leading}/* ${block.slice(leading.length)} */`;
        }
        const nextValue = value.slice(0, lineStart) + replacement + value.slice(lineEnd);
        markDirty(nextValue);
        window.setTimeout(() => {
          textarea.focus();
          textarea.setSelectionRange(lineStart, lineStart + replacement.length);
          updateCursorFromElement(textarea);
        }, 0);
        return;
      }

      // Tab / Shift+Tab → 2-space indent/outdent
      if (e.key === 'Tab') {
        e.preventDefault();
        if (start === end && !e.shiftKey) {
          const nextValue = value.slice(0, start) + '  ' + value.slice(end);
          markDirty(nextValue);
          const pos = start + 2;
          window.setTimeout(() => {
            textarea.setSelectionRange(pos, pos);
            updateCursorFromElement(textarea);
          }, 0);
          return;
        }

        const lineStart = value.lastIndexOf('\n', start - 1) + 1;
        const selectedBlock = value.slice(lineStart, end);
        const blockLines = selectedBlock.split('\n');
        let deltaStart = 0;
        const transformed = blockLines.map((ln, idx) => {
          if (e.shiftKey) {
            if (ln.startsWith('  ')) {
              if (idx === 0) deltaStart = -2;
              return ln.slice(2);
            }
            if (ln.startsWith('\t') || ln.startsWith(' ')) {
              if (idx === 0) deltaStart = -1;
              return ln.slice(1);
            }
            return ln;
          }
          if (idx === 0) deltaStart = 2;
          return `  ${ln}`;
        });
        const joined = transformed.join('\n');
        const nextValue = value.slice(0, lineStart) + joined + value.slice(end);
        markDirty(nextValue);
        const newStart = Math.max(lineStart, start + deltaStart);
        const newEnd = lineStart + joined.length;
        window.setTimeout(() => {
          textarea.setSelectionRange(newStart, newEnd);
          updateCursorFromElement(textarea);
        }, 0);
        return;
      }

      // Enter → Preserve indentation & expand `{|}` cleanly
      if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const lineStart = value.lastIndexOf('\n', start - 1) + 1;
        const currentLine = value.slice(lineStart, start);
        const baseIndent = currentLine.match(/^\s*/)?.[0] ?? '';
        const prevChar = value[start - 1];
        const nextChar = value[end];

        if (prevChar === '{' && nextChar === '}') {
          e.preventDefault();
          const inserted = `\n${baseIndent}  \n${baseIndent}`;
          const nextValue = value.slice(0, start) + inserted + value.slice(end);
          const pos = start + baseIndent.length + 3;
          markDirty(nextValue);
          window.setTimeout(() => {
            textarea.setSelectionRange(pos, pos);
            updateCursorFromElement(textarea);
          }, 0);
          return;
        }

        if (prevChar === '{') {
          e.preventDefault();
          const inserted = `\n${baseIndent}  `;
          const nextValue = value.slice(0, start) + inserted + value.slice(end);
          const pos = start + inserted.length;
          markDirty(nextValue);
          window.setTimeout(() => {
            textarea.setSelectionRange(pos, pos);
            updateCursorFromElement(textarea);
          }, 0);
          return;
        }

        if (baseIndent.length > 0) {
          e.preventDefault();
          const inserted = `\n${baseIndent}`;
          const nextValue = value.slice(0, start) + inserted + value.slice(end);
          const pos = start + inserted.length;
          markDirty(nextValue);
          window.setTimeout(() => {
            textarea.setSelectionRange(pos, pos);
            updateCursorFromElement(textarea);
          }, 0);
        }
      }
    },
    [
      applyAutocompleteItem,
      autocompleteCtx,
      autocompleteItems,
      autocompleteIdx,
      handleApply,
      hasUnsavedChanges,
      isLoading,
      markDirty,
      updateCursorFromElement,
      validation.valid,
    ]
  );

  // Roving-tabindex keyboard fallback for role="toolbar" when native focusgroup is unsupported
  const handleToolbarKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (hasNativeFocusGroup) return;
    const bar = toolbarRef.current;
    if (!bar) return;
    const buttons = Array.from(bar.querySelectorAll<HTMLButtonElement>('button'));
    const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (currentIndex === -1) return;

    const rtl = getComputedStyle(bar).direction === 'rtl';
    let nextIndex = -1;
    if (e.key === 'ArrowRight') nextIndex = (currentIndex + (rtl ? -1 : 1) + buttons.length) % buttons.length;
    else if (e.key === 'ArrowLeft') nextIndex = (currentIndex + (rtl ? 1 : -1) + buttons.length) % buttons.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = buttons.length - 1;

    if (nextIndex !== -1) {
      e.preventDefault();
      setToolbarActiveIdx(nextIndex);
      buttons[nextIndex].focus();
    }
  }, []);

  // Roving-tabindex keyboard fallback for role="tablist"
  const handleTablistKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (hasNativeFocusGroup) return;
    const list = tablistRef.current;
    if (!list) return;
    const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const currentIndex = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (currentIndex === -1) return;

    let nextIndex = -1;
    if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = tabs.length - 1;

    if (nextIndex !== -1) {
      e.preventDefault();
      tabs[nextIndex].focus();
      tabs[nextIndex].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, []);

  const filteredSnippets = useMemo(
    () =>
      snippetCategory === 'all'
        ? CSS_SNIPPETS
        : CSS_SNIPPETS.filter((s) => s.category === snippetCategory),
    [snippetCategory]
  );

  const normalizedQuery = inspectQuery.trim().toLowerCase();
  const filteredSelectors = useMemo(
    () =>
      !normalizedQuery
        ? CSS_SELECTOR_CATALOG
        : CSS_SELECTOR_CATALOG.filter(
            (s) =>
              s.selector.toLowerCase().includes(normalizedQuery) ||
              s.description.toLowerCase().includes(normalizedQuery) ||
              s.group.toLowerCase().includes(normalizedQuery)
          ),
    [normalizedQuery]
  );

  const filteredVars = useMemo(
    () =>
      !normalizedQuery
        ? themeVars
        : themeVars.filter(
            (v) =>
              v.name.toLowerCase().includes(normalizedQuery) ||
              v.label.toLowerCase().includes(normalizedQuery) ||
              v.value.toLowerCase().includes(normalizedQuery)
          ),
    [normalizedQuery, themeVars]
  );

  const byteRatio = Math.min(100, Math.round((cssInput.length / MAX_CUSTOM_CSS_BYTES) * 100));
  const errorCount = validation.diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = validation.diagnostics.filter((d) => d.severity === 'warning').length;

  const statusText =
    saveState === 'saving'
      ? 'Saving…'
      : saveState === 'saved'
        ? 'Saved to profile'
        : saveState === 'error'
          ? saveError || 'Save failed'
          : hasUnsavedChanges
            ? livePreview
              ? 'Live previewing · unsaved'
              : 'Preview paused · unsaved'
            : 'Synced';

  const tbTabIndex = (idx: number) => (hasNativeFocusGroup ? undefined : toolbarActiveIdx === idx ? 0 : -1);

  return (
    <div className={styles.studio} data-theme-immune="true" data-no-drag="true">
      <input
        ref={importInputRef}
        type="file"
        accept=".css,text/css"
        className={styles.hiddenInput}
        onChange={handleImportCSSFile}
      />

      {/* Primary Action Toolbar */}
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="Custom CSS tools"
        onKeyDown={handleToolbarKeyDown}
        onFocus={(e) => {
          if (hasNativeFocusGroup || !toolbarRef.current) return;
          if (!(e.target instanceof HTMLButtonElement)) return;
          const buttons = Array.from(toolbarRef.current.querySelectorAll<HTMLButtonElement>('button'));
          const idx = buttons.indexOf(e.target);
          if (idx !== -1) setToolbarActiveIdx(idx);
        }}
        className={styles.toolbar}
        {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
      >
        <div role="group" aria-label="Authoring actions" className={styles.toolGroup}>
          <button
            type="button"
            className={styles.toolBtn}
            aria-pressed={pickerActive}
            tabIndex={tbTabIndex(0)}
            onClick={handleTogglePicker}
            title="Pick any element on your desktop to insert its CSS selector"
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="8" cy="8" r="4.5" />
              <path d="M8 1.5v2.2M8 12.3v2.2M1.5 8h2.2M12.3 8h2.2" />
            </svg>
            Pick
          </button>
          <button
            type="button"
            className={styles.toolBtn}
            tabIndex={tbTabIndex(1)}
            onClick={handleFormat}
            title="Auto-indent and tidy CSS formatting"
          >
            Format
          </button>
          <button
            type="button"
            className={styles.toolBtn}
            tabIndex={tbTabIndex(2)}
            onClick={() => importInputRef.current?.click()}
            title="Import a local .css file"
          >
            Import
          </button>
          <button
            type="button"
            className={styles.toolBtn}
            tabIndex={tbTabIndex(3)}
            onClick={handleExportCSS}
            title="Download your stylesheet as eternalos-custom.css"
          >
            Export
          </button>
          <button
            type="button"
            className={styles.toolBtn}
            tabIndex={tbTabIndex(4)}
            aria-disabled={savingDesktopFile || !cssInput ? 'true' : undefined}
            onClick={() => {
              if (!savingDesktopFile && cssInput) {
                void handleSaveDesktopCSSFile();
              }
            }}
            title="Save a copy of this stylesheet as Custom Style.css on your desktop"
          >
            {savingDesktopFile ? 'Saving…' : 'To Desktop'}
          </button>
        </div>

        <span role="separator" aria-orientation="vertical" className={styles.toolbarSeparator} />

        <div role="group" aria-label="Preview and window layout" className={styles.toolGroup}>
          <button
            type="button"
            className={styles.liveBtn}
            aria-pressed={livePreview}
            tabIndex={tbTabIndex(5)}
            onClick={() => {
              const next = !livePreview;
              setLivePreview(next);
              announce(next ? 'Live preview enabled' : 'Live preview paused');
            }}
            title="Toggle instant live preview on your desktop"
          >
            <span className={styles.liveDot} aria-hidden="true" />
            Live
          </button>
          <button
            type="button"
            className={styles.toolBtn}
            aria-pressed={isDocked}
            tabIndex={tbTabIndex(6)}
            onClick={toggleDockedDrawer}
            title={isDocked ? 'Restore floating window' : 'Dock to right side so you can watch your desktop update live'}
          >
            {isDocked ? '❐ Float' : '◫ Dock'}
          </button>
        </div>
      </div>

      {/* Collapsible Drawer Tab Bar */}
      <div className={styles.drawerBar}>
        <div
          ref={tablistRef}
          role="tablist"
          aria-label="Studio tools"
          className={styles.tablist}
          onKeyDown={handleTablistKeyDown}
          {...({ focusgroup: 'tablist nomemory' } as Record<string, string>)}
        >
          {DRAWER_TABS.map((tab, idx) => {
            const isSelected = activeDrawer === tab.id;
            const tabIndexVal = hasNativeFocusGroup
              ? undefined
              : activeDrawer
                ? isSelected
                  ? 0
                  : -1
                : idx === 0
                  ? 0
                  : -1;
            return (
              <button
                key={tab.id}
                type="button"
                id={`${tabIdPrefix}-tab-${tab.id}`}
                role="tab"
                aria-selected={isSelected}
                tabIndex={tabIndexVal}
                className={styles.drawerTab}
                onClick={() => handleSelectDrawerTab(tab.id)}
                {...(isSelected ? ({ focusgroupstart: '' } as Record<string, string>) : {})}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        {activeDrawer && (
          <button
            type="button"
            className={styles.drawerCollapseBtn}
            onClick={() => setActiveDrawer(null)}
            aria-label="Collapse tool drawer"
            title="Collapse drawer"
          >
            Hide ▲
          </button>
        )}
      </div>

      {/* Collapsible Tool Drawer Content */}
      {activeDrawer && (
        <div
          role="tabpanel"
          aria-labelledby={`${tabIdPrefix}-tab-${activeDrawer}`}
          className={styles.drawerPanel}
        >
          <div className={styles.drawerInner}>
            {activeDrawer === 'builder' && (
              <CSSQuickBuilder
                onInsertCSS={(css) => {
                  insertAtCursor(css, undefined, true);
                  announce('Added Quick Style rule to stylesheet');
                }}
              />
            )}

            {activeDrawer === 'snippets' && (
              <div className={styles.snippetsPane}>
                <div className={styles.pillRow}>
                  {SNIPPET_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className={styles.filterPill}
                      aria-pressed={snippetCategory === cat.id}
                      onClick={() => setSnippetCategory(cat.id)}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <div className={styles.snippetGrid}>
                  {filteredSnippets.map((snippet) => (
                    <div key={snippet.id} className={styles.snippetCard}>
                      <div className={styles.snippetHeader}>
                        <span className={styles.snippetTitle}>{snippet.name}</span>
                        <div className={styles.snippetActions}>
                          <button
                            type="button"
                            className={styles.miniBtn}
                            onClick={() => {
                              insertAtCursor(snippet.css, undefined, true);
                              announce(`Inserted ${snippet.name}`);
                            }}
                            title="Append snippet at cursor"
                          >
                            + Insert
                          </button>
                          <button
                            type="button"
                            className={styles.miniBtnAccent}
                            onClick={() => handleReplaceWithSnippet(snippet.name, snippet.css)}
                            title="Replace draft and live-preview immediately"
                          >
                            Try
                          </button>
                        </div>
                      </div>
                      <p className={styles.snippetDesc}>{snippet.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeDrawer === 'inspect' && (
              <div className={styles.inspectPane}>
                <div className={styles.searchRow}>
                  <input
                    type="search"
                    value={inspectQuery}
                    onChange={(e) => setInspectQuery(e.target.value)}
                    placeholder="Filter selectors or --theme-vars…"
                    aria-label="Filter selectors and theme variables"
                    className={styles.searchInput}
                  />
                  <button
                    type="button"
                    className={styles.miniBtn}
                    onClick={() => setThemeVars(readLiveThemeVars())}
                    title="Re-read live computed theme variables"
                  >
                    ↻ Refresh
                  </button>
                  <button
                    type="button"
                    className={showCompiledCSS ? styles.miniBtnAccent : styles.miniBtn}
                    aria-pressed={showCompiledCSS}
                    onClick={() => setShowCompiledCSS((prev) => !prev)}
                    title="View exact sanitized & scoped CSS injected into the DOM"
                  >
                    Compiled
                  </button>
                </div>

                {showCompiledCSS && (
                  <pre className={styles.historyPreview}>
                    {compiledCSS || '/* No compiled rules active */'}
                  </pre>
                )}

                {ruleMatches.length > 0 && !normalizedQuery && (
                  <>
                    <div className={styles.inspectSectionTitle}>
                      Active Rules ({ruleMatches.length})
                    </div>
                    <div className={styles.matchList}>
                      {ruleMatches.map((rule, idx) => (
                        <div key={`${rule.selector}-${idx}`} className={styles.matchRow}>
                          <code className={styles.selectorCode}>{rule.selector}</code>
                          <span
                            className={
                              rule.matchCount === 0
                                ? styles.matchBadgeZero
                                : styles.matchBadgeOk
                            }
                            title={`Scoped as: ${rule.scopedSelector}`}
                          >
                            {rule.matchCount < 0
                              ? 'checked'
                              : rule.matchCount === 0
                                ? '0 matched'
                                : `${rule.matchCount} matched`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                <div className={styles.inspectSectionTitle}>
                  Selectors (click to insert rule block)
                </div>
                <div className={styles.selectorList}>
                  {filteredSelectors.map((entry) => (
                    <button
                      key={entry.selector}
                      type="button"
                      className={styles.selectorRow}
                      onClick={() => {
                        const block = `${entry.selector} {\n  \n}`;
                        insertAtCursor(block, entry.selector.length + 4, true);
                        announce(`Inserted ${entry.selector}`);
                      }}
                    >
                      <code className={styles.selectorCode}>{entry.selector}</code>
                      <span className={styles.selectorDesc}>{entry.description}</span>
                    </button>
                  ))}
                </div>

                <div className={styles.inspectSectionTitle}>
                  Live Theme Variables
                </div>
                <div className={styles.varList}>
                  {filteredVars.map((v) => (
                    <div key={v.name} className={styles.varRow}>
                      <div className={styles.varMain}>
                        {v.isColor && (
                          <span
                            className={styles.varSwatch}
                            style={{ background: v.value }}
                            aria-hidden="true"
                          />
                        )}
                        <code className={styles.varName}>{v.name}</code>
                        <span className={styles.varValue} title={v.value}>
                          {v.value}
                        </span>
                      </div>
                      <div className={styles.varActions}>
                        <button
                          type="button"
                          className={styles.miniBtn}
                          onClick={() => {
                            insertAtCursor(`var(${v.name})`);
                            announce(`Inserted var(${v.name})`);
                          }}
                          title={`Insert var(${v.name})`}
                        >
                          var()
                        </button>
                        <button
                          type="button"
                          className={styles.miniBtn}
                          onClick={() => {
                            const val = v.value !== 'unset' ? v.value : '#ffffff';
                            const target = v.name.startsWith('--eos-menubar-') ? '.menu-bar' : ':root';
                            const block = `${target} {\n  ${v.name}: ${val};\n}`;
                            insertAtCursor(block, undefined, true);
                            announce(`Inserted override for ${v.name}`);
                          }}
                          title={`Insert override for ${v.name}`}
                        >
                          Override
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className={styles.scopeHint}>
                  All rules scope cleanly to your desktop (and <code>.menu-bar</code> / <code>.desktop-dock</code> work directly!). First-party <code>/api/css-assets/...</code> URLs are allowed; external URLs and <code>@import</code> are blocked.
                </div>
              </div>
            )}

            {activeDrawer === 'assets' && (
              <CSSAssetPanel
                onInsertUrl={(urlPath) => {
                  insertAtCursor(`url('${urlPath}')`);
                  announce('Inserted asset URL');
                }}
              />
            )}

            {activeDrawer === 'history' && (
              <div className={styles.historyPane}>
                {isHistoryLoading && <div className={styles.historyMeta}>Loading saved versions…</div>}
                {!isHistoryLoading && historyError && (
                  <div className={styles.historyError} role="alert">
                    {historyError}
                  </div>
                )}
                {!isHistoryLoading && !historyError && history.length === 0 && (
                  <div className={styles.historyMeta}>
                    No saved CSS versions yet. Saving creates automatic restore points.
                  </div>
                )}
                {!isHistoryLoading && !historyError && history.length > 0 && (
                  <div className={styles.historyList}>
                    {history.map((version, idx) => {
                      const isExpanded = expandedVersionId === version.id;
                      return (
                        <div key={version.id} className={styles.historyCard}>
                          <div className={styles.historyTop}>
                            <div className={styles.historyInfo}>
                              <div className={styles.historyTitle}>
                                {version.summary || `Version ${history.length - idx}`}
                              </div>
                              <div className={styles.historyMeta}>
                                {new Date(version.createdAt).toLocaleString()} · {version.source}
                              </div>
                            </div>
                            <div className={styles.historyBtns}>
                              <button
                                type="button"
                                className={styles.miniBtn}
                                onClick={() =>
                                  setExpandedVersionId(isExpanded ? null : version.id)
                                }
                              >
                                {isExpanded ? 'Hide' : 'Code'}
                              </button>
                              <button
                                type="button"
                                className={styles.miniBtn}
                                onClick={() => {
                                  markDirty(version.css);
                                  setExternalBanner(
                                    `Loaded "${version.summary || `Version ${history.length - idx}`}" into draft`
                                  );
                                  setLivePreview(true);
                                  applyCustomCSS(version.css);
                                  announce('Loaded version into draft');
                                }}
                              >
                                Load
                              </button>
                              <button
                                type="button"
                                className={styles.miniBtnAccent}
                                disabled={restoringVersionId === version.id}
                                onClick={() => void handleRestoreVersion(version.id)}
                              >
                                {restoringVersionId === version.id ? 'Restoring…' : 'Restore'}
                              </button>
                            </div>
                          </div>
                          {isExpanded && (
                            <pre className={styles.historyPreview}>
                              {version.css || '/* Empty stylesheet */'}
                            </pre>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* External load / preview banner */}
      {externalBanner && (
        <div className={styles.previewBanner}>
          <span>✦ {externalBanner}</span>
          <button
            type="button"
            className={styles.bannerDismiss}
            onClick={() => setExternalBanner(null)}
            aria-label="Dismiss banner"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Syntax-Highlighted Code Surface */}
      <div className={styles.codeScroll}>
        <div className={styles.gutter} aria-hidden="true">
          {lines.map((_, idx) => {
            const lineNum = idx + 1;
            const diag = diagnosticsByLine.get(lineNum);
            const isActive = cursor.line === lineNum;
            return (
              <div
                key={lineNum}
                className={`${styles.gutterLine} ${isActive ? styles.gutterLineActive : ''} ${
                  diag === 'error'
                    ? styles.gutterLineError
                    : diag === 'warning'
                      ? styles.gutterLineWarning
                      : ''
                }`}
              >
                {lineNum}
              </div>
            );
          })}
        </div>

        <div className={styles.codeStage}>
          <Highlight theme={themes.vsDark} code={cssInput || ' '} language="css">
            {({ tokens, getLineProps, getTokenProps }) => (
              <pre className={styles.highlightLayer} aria-hidden="true">
                {cssInput.length === 0 ? (
                  <span className={styles.placeholderGhost}>{PLACEHOLDER_CSS}</span>
                ) : (
                  tokens.map((line, i) => (
                    <div key={i} {...getLineProps({ line })} className={styles.codeLine}>
                      {line.length === 0 || (line.length === 1 && line[0].empty) ? (
                        '\u200b'
                      ) : (
                        line.map((token, key) => (
                          <span key={key} {...getTokenProps({ token })} />
                        ))
                      )}
                    </div>
                  ))
                )}
              </pre>
            )}
          </Highlight>

          <textarea
            ref={textareaRef}
            aria-label="Custom CSS code editor"
            className={styles.codeTextarea}
            value={cssInput}
            onChange={(e) => {
              const nextVal = e.target.value;
              markDirty(nextVal);
              updateCursorFromElement(e.target);
              const ctx = getCSSAutocompleteContext(nextVal, e.target.selectionStart);
              setAutocompleteCtx(ctx);
              setAutocompleteIdx(0);
            }}
            onKeyDown={handleTextareaKeyDown}
            onKeyUp={(e) => updateCursorFromElement(e.currentTarget)}
            onClick={(e) => {
              updateCursorFromElement(e.currentTarget);
              setAutocompleteCtx(null);
            }}
            onBlur={() => {
              window.setTimeout(() => setAutocompleteCtx(null), 140);
            }}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            wrap="off"
          />
        </div>
      </div>

      {/* Context-aware Autocomplete Popover */}
      {autocompleteCtx && autocompleteItems.length > 0 && (
        <div
          className={styles.autocompleteBox}
          role="listbox"
          aria-label="CSS suggestions"
        >
          <div className={styles.autocompleteHeader}>
            <span>
              {autocompleteCtx.mode === 'class'
                ? 'EternalOS Selectors'
                : autocompleteCtx.mode === 'attr'
                  ? 'Elements & Attributes'
                  : 'Theme Variables'}
            </span>
            <span className={styles.autocompleteKeys}>↑↓ · Tab/Enter · Esc</span>
          </div>
          <div className={styles.autocompleteList}>
            {autocompleteItems.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === autocompleteIdx}
                className={styles.autocompleteItem}
                onMouseDown={(e) => {
                  e.preventDefault();
                  applyAutocompleteItem(item);
                }}
              >
                <span className={styles.autocompleteLeft}>
                  {item.swatch && (
                    <span
                      className={styles.varSwatch}
                      style={{ background: item.swatch }}
                      aria-hidden="true"
                    />
                  )}
                  <code className={styles.autocompleteLabel}>{item.label}</code>
                </span>
                <span className={styles.autocompleteDetail}>{item.detail}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Diagnostics Strip (clickable line jump!) */}
      {validation.diagnostics.length > 0 && (
        <div className={styles.diagnosticsBar} role="region" aria-label="CSS diagnostics">
          {validation.diagnostics.slice(0, 3).map((d, idx) => (
            <div
              key={`${d.line ?? 'g'}-${idx}`}
              className={
                d.severity === 'error' ? styles.diagError : styles.diagWarning
              }
            >
              <span className={styles.diagIcon} aria-hidden="true">
                {d.severity === 'error' ? '✕' : '⚠'}
              </span>
              {d.line && (
                <button
                  type="button"
                  className={styles.diagLineBtn}
                  onClick={() => jumpToLine(d.line!)}
                >
                  Ln {d.line}
                </button>
              )}
              <span className={styles.diagMessage}>{d.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* Editor Meta Bar */}
      <div className={styles.metaBar}>
        <div className={styles.metaLeft}>
          <span>
            Ln {cursor.line}, Col {cursor.col}
          </span>
          <span className={styles.metaDot} aria-hidden="true">·</span>
          <span>
            {validation.ruleCount} {validation.ruleCount === 1 ? 'rule' : 'rules'}
          </span>
          {unmatchedRuleCount > 0 && (
            <>
              <span className={styles.metaDot} aria-hidden="true">·</span>
              <button
                type="button"
                className={styles.metaWarnBtn}
                onClick={() => {
                  setThemeVars(readLiveThemeVars());
                  setActiveDrawer('inspect');
                }}
                title="Click to inspect which selectors matched 0 elements on screen"
              >
                {unmatchedRuleCount} unmatched
              </button>
            </>
          )}
          {(errorCount > 0 || warningCount > 0) && (
            <>
              <span className={styles.metaDot} aria-hidden="true">·</span>
              <span className={errorCount > 0 ? styles.metaErr : styles.metaWarn}>
                {errorCount > 0 ? `${errorCount} error${errorCount > 1 ? 's' : ''}` : ''}
                {errorCount > 0 && warningCount > 0 ? ', ' : ''}
                {warningCount > 0 ? `${warningCount} warning${warningCount > 1 ? 's' : ''}` : ''}
              </span>
            </>
          )}
        </div>
        <div className={styles.metaRight} data-warning={byteRatio > 80}>
          {(cssInput.length / 1024).toFixed(1)} / {MAX_CUSTOM_CSS_BYTES / 1024}KB
        </div>
      </div>

      {/* Footer Actions */}
      <div className={styles.footer}>
        <div className={styles.footerLeft}>
          {!confirmClear ? (
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={handleConfirmClear}
              disabled={isLoading || !cssInput}
            >
              Clear
            </button>
          ) : (
            <div className={styles.confirmGroup}>
              <button
                type="button"
                className={styles.dangerBtn}
                onClick={handleConfirmClear}
              >
                Confirm Clear
              </button>
              <button
                type="button"
                className={styles.ghostBtn}
                onClick={() => setConfirmClear(false)}
              >
                Cancel
              </button>
            </div>
          )}

          {hasUnsavedChanges && (
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={handleDiscard}
              disabled={isLoading}
            >
              Discard
            </button>
          )}

          <span
            className={`${styles.statusText} ${
              saveState === 'saved'
                ? styles.statusSaved
                : saveState === 'error'
                  ? styles.statusError
                  : hasUnsavedChanges
                    ? styles.statusUnsaved
                    : ''
            }`}
          >
            {statusText}
          </span>
        </div>

        <button
          type="button"
          className={styles.saveBtn}
          onClick={() => void handleApply()}
          disabled={isLoading || !validation.valid || !hasUnsavedChanges}
          title="Save Custom CSS to your desktop profile (⌘S)"
        >
          {saveState === 'saving' || isLoading ? 'Saving…' : 'Save ⌘S'}
        </button>
      </div>

      {/* Accessible live region outside toolbar for action announcements */}
      <span role="status" className={styles.srOnly}>
        {announcement}
      </span>
    </div>
  );
}
