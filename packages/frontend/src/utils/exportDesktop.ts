/**
 * Export Desktop - Generates a static HTML archive of the user's desktop
 *
 * Creates a self-contained HTML file that displays the desktop items
 * with classic Mac OS styling, viewable offline without EternalOS.
 */

import type { DesktopItem } from '../types';

interface ExportOptions {
  items: DesktopItem[];
  username: string;
  wallpaper: string;
}

/**
 * Generates a static HTML file representing the desktop
 */
export function generateDesktopHTML(options: ExportOptions): string {
  const { items, username, wallpaper } = options;

  // Filter to root-level items (not in folders) and not trashed
  const rootItems = items.filter((item) => item.parentId === null && !item.isTrashed);

  // Generate icon HTML for each item
  const iconsHTML = rootItems
    .map((item) => {
      const left = item.position.x * 80;
      const top = item.position.y * 80 + 20; // Account for menu bar

      const iconSvg = getIconSVG(item.type);
      const displayName = item.name.length > 12 ? item.name.slice(0, 10) + '...' : item.name;

      return `
      <div class="desktop-icon" style="left: ${left}px; top: ${top}px;">
        <div class="icon-image">${iconSvg}</div>
        <div class="icon-label">${escapeHtml(displayName)}</div>
      </div>`;
    })
    .join('\n');

  // Generate folder contents summary
  const folderContents = items
    .filter((item) => item.type === 'folder' && !item.isTrashed)
    .map((folder) => {
      const children = items.filter((i) => i.parentId === folder.id && !i.isTrashed);
      if (children.length === 0) return '';
      return `
      <div class="folder-summary">
        <h3>📁 ${escapeHtml(folder.name)}</h3>
        <ul>
          ${children.map((c) => `<li>${getTypeEmoji(c.type)} ${escapeHtml(c.name)}</li>`).join('\n')}
        </ul>
      </div>`;
    })
    .filter(Boolean)
    .join('\n');

  const timestamp = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(username)}'s Desktop - EternalOS Export</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: -apple-system, "Geneva", "Helvetica Neue", sans-serif;
      background-color: #C0C0C0;
      min-height: 100vh;
      overflow: hidden;
    }

    /* Menu Bar */
    .menu-bar {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      height: 20px;
      background-color: #FFFFFF;
      border-bottom: 1px solid #000000;
      display: flex;
      align-items: center;
      padding: 0 8px;
      font-size: 12px;
      z-index: 1000;
    }

    .menu-bar span {
      margin-right: 16px;
    }

    .menu-bar .clock {
      margin-left: auto;
    }

    /* Desktop Surface */
    .desktop {
      position: absolute;
      top: 20px;
      left: 0;
      right: 0;
      bottom: 0;
      background-color: #C0C0C0;
      ${getWallpaperStyle(wallpaper)}
    }

    /* Desktop Icons */
    .desktop-icon {
      position: absolute;
      width: 80px;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 4px;
      cursor: default;
    }

    .icon-image {
      width: 32px;
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .icon-image svg {
      width: 32px;
      height: 32px;
    }

    .icon-label {
      font-size: 9px;
      text-align: center;
      margin-top: 2px;
      max-width: 72px;
      word-break: break-word;
      line-height: 1.2;
    }

    /* Export Info */
    .export-info {
      position: fixed;
      bottom: 80px;
      right: 20px;
      background: white;
      border: 2px solid black;
      padding: 12px 16px;
      font-size: 11px;
      max-width: 300px;
      box-shadow:
        2px 2px 0 #808080,
        inset -1px -1px 0 #808080,
        inset 1px 1px 0 #DFDFDF;
    }

    .export-info h2 {
      font-size: 12px;
      margin-bottom: 8px;
      border-bottom: 1px solid #808080;
      padding-bottom: 4px;
    }

    .export-info p {
      margin: 4px 0;
      color: #333;
    }

    /* Folder Summaries */
    .folder-summaries {
      position: fixed;
      top: 40px;
      right: 20px;
      max-height: calc(100vh - 160px);
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .folder-summary {
      background: white;
      border: 2px solid black;
      padding: 8px;
      font-size: 10px;
      min-width: 150px;
      box-shadow:
        2px 2px 0 #808080,
        inset -1px -1px 0 #808080,
        inset 1px 1px 0 #DFDFDF;
    }

    .folder-summary h3 {
      font-size: 11px;
      margin-bottom: 4px;
      border-bottom: 1px solid #C0C0C0;
      padding-bottom: 2px;
    }

    .folder-summary ul {
      list-style: none;
      margin-left: 8px;
    }

    .folder-summary li {
      margin: 2px 0;
    }
  </style>
</head>
<body>
  <!-- Menu Bar -->
  <div class="menu-bar">
    <span><strong>🍎</strong></span>
    <span>File</span>
    <span>Edit</span>
    <span>View</span>
    <span>Special</span>
    <span class="clock">${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>
  </div>

  <!-- Desktop Surface -->
  <div class="desktop">
    ${iconsHTML}
  </div>

  <!-- Folder Contents Summaries -->
  ${folderContents ? `<div class="folder-summaries">${folderContents}</div>` : ''}

  <!-- Export Info -->
  <div class="export-info">
    <h2>📋 Desktop Archive</h2>
    <p><strong>User:</strong> ${escapeHtml(username)}</p>
    <p><strong>Items:</strong> ${rootItems.length} on desktop</p>
    <p><strong>Exported:</strong> ${timestamp}</p>
    <p style="margin-top: 8px; color: #666; font-style: italic;">
      Generated by EternalOS
    </p>
  </div>
</body>
</html>`;
}

/**
 * Downloads the HTML file
 */
export function downloadDesktopExport(options: ExportOptions): void {
  const html = generateDesktopHTML(options);
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `${options.username}-desktop-${Date.now()}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Helper: Escape HTML entities
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Helper: Get emoji for item type
function getTypeEmoji(type: string): string {
  switch (type) {
    case 'folder':
      return '📁';
    case 'image':
      return '🖼️';
    case 'text':
      return '📄';
    case 'audio':
      return '🎵';
    case 'video':
      return '🎬';
    case 'pdf':
      return '📕';
    case 'link':
      return '🔗';
    default:
      return '📄';
  }
}

// Helper: Get SVG icon for item type
function getIconSVG(type: string): string {
  switch (type) {
    case 'folder':
      return `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M5.5 12.5C5.5 10.3 7.3 8.5 9.5 8.5H18.1C19.4 8.5 20.5 9.1 21.3 10.1L23.2 12.7H38.5C40.7 12.7 42.5 14.5 42.5 16.7V25H5.5V12.5Z" fill="#D97706"/>
        <rect x="9.5" y="14" width="29" height="8" rx="2" fill="#FFFFFF"/>
        <rect x="4" y="16.5" width="40" height="24.5" rx="4.8" fill="#FBBF24" stroke="rgba(120,53,15,0.42)" stroke-width="1.2"/>
        <path d="M8.5 17.8H39.5" stroke="rgba(255,255,255,0.65)" stroke-width="1.2" stroke-linecap="round"/>
      </svg>`;
    case 'image':
      return `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="5" y="7" width="38" height="34" rx="5.5" fill="#FFFFFF" stroke="rgba(51,65,85,0.34)" stroke-width="1.2"/>
        <rect x="8.5" y="10.5" width="31" height="23.5" rx="3" fill="#38BDF8"/>
        <circle cx="31.5" cy="17.5" r="3.2" fill="#FEF08A"/>
        <path d="M8.5 34L19 20.5L29 30.5L34 25.5L39.5 34H8.5Z" fill="#0F766E"/>
      </svg>`;
    case 'text':
      return `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M9 7C9 5.34 10.34 4 12 4H29.5L39 13.5V41C39 42.66 37.66 44 36 44H12C10.34 44 9 42.66 9 41V7Z" fill="#FFFFFF" stroke="rgba(51,65,85,0.34)" stroke-width="1.2"/>
        <path d="M29.5 4V11C29.5 12.38 30.62 13.5 32 13.5H39L29.5 4Z" fill="#CBD5E1"/>
        <rect x="14" y="14" width="12.5" height="3.2" rx="1.6" fill="#0EA5E9"/>
        <rect x="14" y="21" width="20" height="2.2" rx="1.1" fill="#64748B"/>
        <rect x="14" y="26" width="18" height="2.2" rx="1.1" fill="#94A3B8"/>
        <rect x="14" y="31" width="20" height="2.2" rx="1.1" fill="#94A3B8"/>
      </svg>`;
    case 'audio':
      return `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="30.5" cy="24" r="13.5" fill="#0F172A"/>
        <circle cx="30.5" cy="24" r="4.8" fill="#F43F5E"/>
        <rect x="4" y="8" width="27" height="32" rx="4.2" fill="#6366F1"/>
        <path d="M15.5 28.5V17.8L24.5 15.8V26.2" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
        <ellipse cx="13.4" cy="29" rx="2.7" ry="2.1" fill="#FFFFFF"/>
        <ellipse cx="22.4" cy="26.7" rx="2.7" ry="2.1" fill="#FFFFFF"/>
      </svg>`;
    case 'video':
      return `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="4" y="8" width="40" height="32" rx="6" fill="#1E293B"/>
        <rect x="8" y="13.5" width="32" height="21" rx="3.2" fill="#6366F1"/>
        <circle cx="24" cy="24" r="6.8" fill="rgba(255,255,255,0.92)"/>
        <path d="M22.2 20.8L27.8 24L22.2 27.2V20.8Z" fill="#312E81"/>
      </svg>`;
    case 'pdf':
      return `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M10 7C10 5.34 11.34 4 13 4H29.5L39 13.5V41C39 42.66 37.66 44 36 44H13C11.34 44 10 42.66 10 41V7Z" fill="#FFFFFF" stroke="rgba(51,65,85,0.34)" stroke-width="1.2"/>
        <rect x="5.5" y="22.5" width="27.5" height="12.5" rx="3.5" fill="#E11D48"/>
        <text x="19.2" y="31.3" text-anchor="middle" fill="#FFFFFF" font-size="8.5" font-weight="700" font-family="sans-serif">PDF</text>
      </svg>`;
    default:
      return `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M9 7C9 5.34 10.34 4 12 4H29.5L39 13.5V41C39 42.66 37.66 44 36 44H12C10.34 44 9 42.66 9 41V7Z" fill="#FFFFFF" stroke="rgba(51,65,85,0.34)" stroke-width="1.2"/>
      </svg>`;
  }
}

// Helper: Get wallpaper CSS
function getWallpaperStyle(wallpaper: string): string {
  const patterns: Record<string, string> = {
    default: '',
    stripes: `background-image: repeating-linear-gradient(
      0deg,
      #C0C0C0,
      #C0C0C0 2px,
      #A0A0A0 2px,
      #A0A0A0 4px
    );`,
    dots: `background-image: radial-gradient(#808080 1px, transparent 1px);
      background-size: 8px 8px;`,
    grid: `background-image:
      linear-gradient(#A0A0A0 1px, transparent 1px),
      linear-gradient(90deg, #A0A0A0 1px, transparent 1px);
      background-size: 16px 16px;`,
    checker: `background-image:
      linear-gradient(45deg, #A0A0A0 25%, transparent 25%),
      linear-gradient(-45deg, #A0A0A0 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, #A0A0A0 75%),
      linear-gradient(-45deg, transparent 75%, #A0A0A0 75%);
      background-size: 16px 16px;
      background-position: 0 0, 0 8px, 8px -8px, -8px 0px;`,
  };

  return patterns[wallpaper] || patterns.default;
}
