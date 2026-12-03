/**
 * Default Icons by Item Type — Single source of truth for per-type default icon
 * designTokens (`icon.default.folder`, `icon.default.text`, ...).
 *
 * Used by:
 *   - Appearance → Icons (`IconsSettings.tsx`) for customizing defaults per type
 *   - Bazaar Icon Pack publisher & one-click installer (`BazaarWindow.tsx`)
 *   - `DesktopIcon`, `FolderView`, `MobileBrowser`, and `MobileHomeGrid`
 */

import type React from 'react';
import { getCSSAssetUrl } from '../../services/api';
import {
  renderCustomIcon,
  CUSTOM_ICON_LIBRARY,
  type CustomIconId,
} from './customIconUtils';
import {
  FolderIcon,
  TextFileIcon,
  ImageFileIcon,
  AudioFileIcon,
  VideoFileIcon,
  PDFFileIcon,
  LinkIcon,
  WidgetIcon,
  AppIcon,
} from './PixelIcons';

export type DefaultIconItemType =
  | 'folder'
  | 'text'
  | 'image'
  | 'audio'
  | 'video'
  | 'pdf'
  | 'link'
  | 'widget'
  | 'app';

export interface DefaultIconSlotDef {
  type: DefaultIconItemType;
  tokenKey: string;
  label: string;
}

export const DEFAULT_ICON_SLOTS: DefaultIconSlotDef[] = [
  { type: 'folder', tokenKey: 'icon.default.folder', label: 'Folders' },
  { type: 'text', tokenKey: 'icon.default.text', label: 'Notes & Text' },
  { type: 'image', tokenKey: 'icon.default.image', label: 'Images' },
  { type: 'audio', tokenKey: 'icon.default.audio', label: 'Audio' },
  { type: 'video', tokenKey: 'icon.default.video', label: 'Video' },
  { type: 'pdf', tokenKey: 'icon.default.pdf', label: 'PDFs' },
  { type: 'link', tokenKey: 'icon.default.link', label: 'Links' },
  { type: 'widget', tokenKey: 'icon.default.widget', label: 'Widgets' },
  { type: 'app', tokenKey: 'icon.default.app', label: 'Apps' },
];

export function defaultIconTokenKey(type: string): string | null {
  const slot = DEFAULT_ICON_SLOTS.find((s) => s.type === type);
  return slot ? slot.tokenKey : null;
}

export function getDefaultTypeIconValue(
  tokens: Record<string, string | number | boolean> | undefined,
  type: string
): string {
  const key = defaultIconTokenKey(type);
  if (!key || !tokens) return '';
  const raw = tokens[key];
  return typeof raw === 'string' ? raw.trim() : '';
}

/**
 * Resolve a custom default type icon value (first-party asset URL or `lib:<id>`)
 * into a React element, or `null` when the item should fall back to the active
 * icon pack's built-in SVG.
 */
export function renderDefaultTypeIconValue(
  value: string,
  size: number,
  alt = '',
  className?: string
): React.ReactNode | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('lib:')) {
    const libId = trimmed.slice(4) as CustomIconId;
    if (CUSTOM_ICON_LIBRARY[libId]) {
      return renderCustomIcon(libId, size);
    }
    return null;
  }

  if (CUSTOM_ICON_LIBRARY[trimmed as CustomIconId]) {
    return renderCustomIcon(trimmed, size);
  }

  if (
    trimmed.startsWith('/api/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    const src = trimmed.startsWith('/api/') ? getCSSAssetUrl(trimmed) : trimmed;
    return (
      <img
        src={src}
        alt={alt}
        width={size}
        height={size}
        className={className}
        style={
          className
            ? undefined
            : { width: size, height: size, objectFit: 'contain', display: 'block' }
        }
        draggable={false}
      />
    );
  }

  return null;
}

/**
 * Render the built-in pack SVG for a given `DefaultIconItemType` (used as fallback
 * preview in Settings and Bazaar Icon Pack publisher).
 */
export function renderBuiltinTypeFallbackIcon(
  type: DefaultIconItemType,
  size: number
): React.ReactNode {
  switch (type) {
    case 'folder':
      return <FolderIcon size={size} />;
    case 'text':
      return <TextFileIcon size={size} />;
    case 'image':
      return <ImageFileIcon size={size} />;
    case 'audio':
      return <AudioFileIcon size={size} />;
    case 'video':
      return <VideoFileIcon size={size} />;
    case 'pdf':
      return <PDFFileIcon size={size} />;
    case 'link':
      return <LinkIcon size={size} />;
    case 'widget':
      return <WidgetIcon size={size} />;
    case 'app':
      return <AppIcon size={size} />;
  }
}
