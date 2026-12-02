/**
 * Open or focus the Custom CSS Studio window, optionally preloading a stylesheet
 * (for example, when opening a `.css` file from the desktop into live Custom CSS).
 */

import { useWindowStore } from '../stores/windowStore';
import { useAppearanceStore } from '../stores/appearanceStore';

export const CSS_EDITOR_LOAD_EVENT = 'eternalos:css-editor-load';

export interface OpenCSSEditorOptions {
  /** Optional CSS source to load as a live preview draft in the editor */
  loadCSS?: string;
  /** Short banner description when loading external CSS */
  summary?: string;
}

export function openCSSEditor(options?: OpenCSSEditorOptions): void {
  if (options?.loadCSS !== undefined) {
    const summary = options.summary ?? 'Loaded stylesheet — previewing live (unsaved)';
    useAppearanceStore.getState().setCustomCSSPreview(options.loadCSS, summary);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(CSS_EDITOR_LOAD_EVENT, {
          detail: { css: options.loadCSS, summary },
        })
      );
    }
  }

  const store = useWindowStore.getState();
  const existing = store.windows.find(
    (w) => w.id === 'css-editor' || w.contentType === 'css-editor'
  );
  if (existing) {
    if (existing.minimized) store.restoreWindow(existing.id);
    store.focusWindow(existing.id);
    return;
  }

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const width = Math.min(720, Math.max(540, Math.round(vw * 0.56)));
  const height = Math.min(580, Math.max(460, vh - 110));

  store.openWindow({
    id: 'css-editor',
    title: 'Custom CSS Studio',
    position: { x: Math.max(24, Math.round((vw - width) / 2)), y: 36 },
    size: { width, height },
    minimized: false,
    maximized: false,
    contentType: 'css-editor',
  });
}
