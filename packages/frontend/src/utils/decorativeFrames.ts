/**
 * Decorative Window Frames, Titlebar Motifs, Corner Stickers, and Built-in Charms
 *
 * Generates theme-colored 9-slice SVG `border-image` data URIs and crisp corner
 * stickers so any user can build scrapbook / kawaii / Y2K / zine / editorial
 * framed windows directly from the Appearance panel — zero CSS required.
 */

export type WindowFramePattern =
  | 'none'
  | 'hearts'
  | 'bows'
  | 'stars'
  | 'lace'
  | 'checker'
  | 'sparkles';

export type TitleBarMotif = 'none' | 'hearts' | 'bows' | 'stars' | 'lace' | 'sparkles';

export type BuiltinStickerId =
  | 'builtin:bow'
  | 'builtin:heart'
  | 'builtin:star'
  | 'builtin:sparkle'
  | 'builtin:cherry'
  | 'builtin:kitty'
  | 'builtin:butterfly'
  | 'builtin:cd'
  | 'builtin:cassette'
  | 'builtin:cloud'
  | 'builtin:strawberry'
  | 'builtin:moon';

export const WINDOW_FRAME_PATTERNS: Array<{ id: WindowFramePattern; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'hearts', label: 'Pixel Hearts' },
  { id: 'bows', label: 'Ribbons & Bows' },
  { id: 'stars', label: 'Stars' },
  { id: 'lace', label: 'Scallop Lace' },
  { id: 'checker', label: 'Checkerboard' },
  { id: 'sparkles', label: 'Sparkles' },
];

export const TITLEBAR_MOTIFS: Array<{ id: TitleBarMotif; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'hearts', label: 'Hearts' },
  { id: 'bows', label: 'Bows' },
  { id: 'stars', label: 'Stars' },
  { id: 'sparkles', label: 'Sparkles' },
  { id: 'lace', label: 'Lace Dots' },
];

export const BUILTIN_STICKERS: Array<{ id: BuiltinStickerId; label: string }> = [
  { id: 'builtin:bow', label: 'Ribbon Bow' },
  { id: 'builtin:heart', label: 'Pixel Heart' },
  { id: 'builtin:kitty', label: 'Sweet Cat' },
  { id: 'builtin:star', label: 'Twin Stars' },
  { id: 'builtin:sparkle', label: 'Sparkle' },
  { id: 'builtin:cherry', label: 'Cherries' },
  { id: 'builtin:butterfly', label: 'Butterfly' },
  { id: 'builtin:cd', label: 'CD Disc' },
  { id: 'builtin:cassette', label: 'Cassette' },
  { id: 'builtin:cloud', label: 'Dream Cloud' },
  { id: 'builtin:strawberry', label: 'Strawberry' },
  { id: 'builtin:moon', label: 'Crescent Moon' },
];

function safeHexOrFallback(color: unknown, fallback: string): string {
  if (typeof color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(color.trim())) {
    return color.trim();
  }
  return fallback;
}

function toDataUri(svg: string): string {
  const compact = svg.replace(/\s+/g, ' ').replace(/> </g, '><').trim();
  return `url("data:image/svg+xml,${encodeURIComponent(compact)}")`;
}

/**
 * 16x16 motif cell centered at (ox, oy) inside a 48x48 9-slice SVG grid.
 */
function motifCell(
  pattern: Exclude<WindowFramePattern, 'none'>,
  ox: number,
  oy: number,
  primary: string,
  ink: string,
  isCorner: boolean
): string {
  if (pattern === 'hearts') {
    if (isCorner) {
      // Cute corner bow accent just like scrapbook frames
      return `<g transform="translate(${ox},${oy})">
        <path d="M2 5.5C2 4 3.5 3.5 5.5 4.8L8 6.8L10.5 4.8C12.5 3.5 14 4 14 5.5V10.5C14 12 12.5 12.5 10.5 11.2L8 9.2L5.5 11.2C3.5 12.5 2 12 2 10.5Z" fill="${primary}" stroke="${ink}" stroke-width="1"/>
        <circle cx="8" cy="8" r="2" fill="#FFFFFF" stroke="${ink}" stroke-width="0.9"/>
      </g>`;
    }
    return `<g transform="translate(${ox},${oy})">
      <path d="M8 13C8 13 2.6 9.5 2.6 6.2C2.6 4.4 4 3.2 5.6 3.2C6.7 3.2 7.5 3.8 8 4.7C8.5 3.8 9.3 3.2 10.4 3.2C12 3.2 13.4 4.4 13.4 6.2C13.4 9.5 8 13 8 13Z" fill="${primary}" stroke="${ink}" stroke-width="0.95"/>
      <rect x="4.5" y="5" width="1.8" height="1.4" rx="0.5" fill="#FFFFFF" opacity="0.7"/>
    </g>`;
  }

  if (pattern === 'bows') {
    return `<g transform="translate(${ox},${oy})">
      <path d="M2.2 5.5C2.2 4.2 3.5 3.8 5.4 5L8 6.9L10.6 5C12.5 3.8 13.8 4.2 13.8 5.5V10.5C13.8 11.8 12.5 12.2 10.6 11L8 9.1L5.4 11C3.5 12.2 2.2 11.8 2.2 10.5Z" fill="${primary}" stroke="${ink}" stroke-width="0.95"/>
      <circle cx="8" cy="8" r="1.8" fill="#FFFFFF" stroke="${ink}" stroke-width="0.85"/>
    </g>`;
  }

  if (pattern === 'stars') {
    return `<g transform="translate(${ox},${oy})">
      <polygon points="8,2 9.9,5.8 14,6.4 11,9.3 11.7,13.4 8,11.4 4.3,13.4 5,9.3 2,6.4 6.1,5.8" fill="${primary}" stroke="${ink}" stroke-width="0.9" stroke-linejoin="round"/>
    </g>`;
  }

  if (pattern === 'sparkles') {
    return `<g transform="translate(${ox},${oy})">
      <path d="M8 2L9.4 6.6L14 8L9.4 9.4L8 14L6.6 9.4L2 8L6.6 6.6Z" fill="${primary}" stroke="${ink}" stroke-width="0.85" stroke-linejoin="round"/>
    </g>`;
  }

  if (pattern === 'lace') {
    return `<g transform="translate(${ox},${oy})">
      <circle cx="8" cy="8" r="4.5" fill="#FFFFFF" stroke="${primary}" stroke-width="1.3"/>
      <circle cx="8" cy="8" r="1.7" fill="${primary}"/>
    </g>`;
  }

  // checker
  return `<g transform="translate(${ox},${oy})">
    <rect x="0" y="0" width="8" height="8" fill="${primary}"/>
    <rect x="8" y="8" width="8" height="8" fill="${primary}"/>
    <rect x="8" y="0" width="8" height="8" fill="#FFFFFF" opacity="0.85"/>
    <rect x="0" y="8" width="8" height="8" fill="#FFFFFF" opacity="0.85"/>
  </g>`;
}

/**
 * Build a 48x48 9-slice SVG border-image data URI (16px slice on all 4 sides).
 */
export function buildWindowFrameBorderImage(
  pattern: WindowFramePattern,
  colors: { accent?: unknown; border?: unknown; bg?: unknown }
): string | null {
  if (pattern === 'none') return null;

  const primary = safeHexOrFallback(colors.accent, '#f06292');
  const ink = safeHexOrFallback(colors.border, '#882b4d');
  const frameBg = safeHexOrFallback(colors.bg, '#ffd6e7');

  const cells: Array<[number, number, boolean]> = [
    [0, 0, true],
    [16, 0, false],
    [32, 0, true],
    [0, 16, false],
    [32, 16, false],
    [0, 32, true],
    [16, 32, false],
    [32, 32, true],
  ];

  const motifs = cells.map(([x, y, corner]) => motifCell(pattern, x, y, primary, ink, corner)).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
    <rect x="0" y="0" width="48" height="48" fill="${frameBg}"/>
    <rect x="0.5" y="0.5" width="47" height="47" fill="none" stroke="${ink}" stroke-width="1"/>
    <rect x="15.5" y="15.5" width="17" height="17" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.55"/>
    ${motifs}
  </svg>`;

  return toDataUri(svg);
}

/**
 * Build a repeating horizontal SVG tile for the window title bar background.
 */
export function buildTitleBarMotifImage(
  motif: TitleBarMotif,
  colors: { accent?: unknown; border?: unknown }
): string | null {
  if (motif === 'none') return null;
  const primary = safeHexOrFallback(colors.accent, '#f06292');
  const ink = safeHexOrFallback(colors.border, '#882b4d');
  const cell = motifCell(motif, 2, 1, primary, ink, false);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="18" viewBox="0 0 20 18">
    <g opacity="0.52">${cell}</g>
  </svg>`;
  return toDataUri(svg);
}

/**
 * Render data URI for built-in floating corner stickers & built-in heart trash bin.
 */
export function getBuiltinStickerDataUrl(id: string, accentHex = '#f06292', inkHex = '#6d1f3c'): string | null {
  const accent = safeHexOrFallback(accentHex, '#f06292');
  const ink = safeHexOrFallback(inkHex, '#6d1f3c');

  switch (id) {
    case 'builtin:bow':
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
        <path d="M18 28L12 41L21 36L24 29Z" fill="${accent}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M30 28L36 41L27 36L24 29Z" fill="${accent}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M6 16C6 10 12 8 18 14L24 20L30 14C36 8 42 10 42 16V26C42 32 36 34 30 28L24 23L18 28C12 34 6 32 6 26Z" fill="${accent}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
        <circle cx="24" cy="21.5" r="5" fill="#FFF0F6" stroke="${ink}" stroke-width="2"/>
      </svg>`)}`;

    case 'builtin:heart':
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
        <path d="M24 41C24 41 6 30 6 17.5C6 11.4 10.6 7 16 7C19.5 7 22.4 9 24 11.8C25.6 9 28.5 7 32 7C37.4 7 42 11.4 42 17.5C42 30 24 41 24 41Z" fill="${accent}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
        <ellipse cx="15" cy="15" rx="3.8" ry="2.2" transform="rotate(-24 15 15)" fill="#FFFFFF" opacity="0.72"/>
      </svg>`)}`;

    case 'builtin:kitty':
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
        <path d="M11 20L9 8L19 14H29L39 8L37 20C40 23 41 27 41 31C41 38 34 42 24 42C14 42 7 38 7 31C7 27 8 23 11 20Z" fill="#FFFFFF" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
        <circle cx="17" cy="29" r="2.2" fill="${ink}"/>
        <circle cx="31" cy="29" r="2.2" fill="${ink}"/>
        <ellipse cx="24" cy="32.5" rx="2.6" ry="1.8" fill="#FBBF24" stroke="${ink}" stroke-width="1.3"/>
        <path d="M4 28H10M4 33H10M38 28H44M38 33H44" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M29 10C32 7 36 8 37 12C39 11 42 13 40 16C38 18 34 17 32 15C30 17 27 16 28 13C27 11 28 10 29 10Z" fill="${accent}" stroke="${ink}" stroke-width="1.6"/>
        <circle cx="34" cy="13.5" r="2" fill="#FFF0F6" stroke="${ink}" stroke-width="1.2"/>
      </svg>`)}`;

    case 'builtin:star':
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
        <polygon points="21,6 25.5,16 36.5,17.2 28.2,24.6 30.5,35.5 21,30 11.5,35.5 13.8,24.6 5.5,17.2 16.5,16" fill="#FDE047" stroke="${ink}" stroke-width="2.1" stroke-linejoin="round"/>
        <polygon points="38,24 40,28.5 45,29 41.2,32.5 42.2,37.5 38,35 33.8,37.5 34.8,32.5 31,29 36,28.5" fill="${accent}" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
      </svg>`)}`;

    case 'builtin:sparkle':
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
        <path d="M21 5L24.8 17.2L37 21L24.8 24.8L21 37L17.2 24.8L5 21L17.2 17.2Z" fill="${accent}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M36 6L37.5 11L42.5 12.5L37.5 14L36 19L34.5 14L29.5 12.5L34.5 11Z" fill="#FFFFFF" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>
      </svg>`)}`;

    case 'builtin:cherry':
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
        <path d="M16 30C18 19 24 12 30 8C29 17 31 24 34 30" stroke="#15803D" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M30 8C35 8 39 11 39 15C34 15 31 12 30 8Z" fill="#4ADE80" stroke="${ink}" stroke-width="1.6"/>
        <circle cx="15" cy="33" r="8" fill="${accent}" stroke="${ink}" stroke-width="2.2"/>
        <circle cx="33" cy="34" r="8" fill="${accent}" stroke="${ink}" stroke-width="2.2"/>
        <circle cx="12.5" cy="30.5" r="2" fill="#FFFFFF" opacity="0.75"/>
        <circle cx="30.5" cy="31.5" r="2" fill="#FFFFFF" opacity="0.75"/>
      </svg>`)}`;

    case 'builtin:butterfly':
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
        <path d="M24 22C18 10 6 8 7 19C8 26 15 27 21 25C14 28 11 35 16 39C21 42 24 35 24 29Z" fill="${accent}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M24 22C30 10 42 8 41 19C40 26 33 27 27 25C34 28 37 35 32 39C27 42 24 35 24 29Z" fill="${accent}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="15" cy="18" r="2.6" fill="#FFFFFF" opacity="0.72"/>
        <circle cx="33" cy="18" r="2.6" fill="#FFFFFF" opacity="0.72"/>
        <rect x="22.3" y="15" width="3.4" height="19" rx="1.7" fill="${ink}"/>
        <path d="M23 15C21 10 18 9 16 9M25 15C27 10 30 9 32 9" stroke="${ink}" stroke-width="1.7" stroke-linecap="round"/>
      </svg>`)}`;

    case 'builtin:cd':
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
        <circle cx="24" cy="24" r="19" fill="#E2E8F0" stroke="${ink}" stroke-width="2.2"/>
        <path d="M24 5A19 19 0 0 1 43 24L24 24Z" fill="${accent}" opacity="0.45"/>
        <path d="M24 43A19 19 0 0 1 5 24L24 24Z" fill="#38BDF8" opacity="0.4"/>
        <path d="M11 11L37 37" stroke="#FFFFFF" stroke-width="3" opacity="0.55"/>
        <circle cx="24" cy="24" r="6.5" fill="#FFFFFF" stroke="${ink}" stroke-width="1.8"/>
        <circle cx="24" cy="24" r="2.4" fill="${ink}" opacity="0.25"/>
      </svg>`)}`;

    case 'builtin:cassette':
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
        <rect x="4" y="10" width="40" height="28" rx="4" fill="${accent}" stroke="${ink}" stroke-width="2.2"/>
        <rect x="8" y="14" width="32" height="15" rx="2" fill="#FFFDF8" stroke="${ink}" stroke-width="1.6"/>
        <circle cx="16.5" cy="21.5" r="3.6" fill="#FFFFFF" stroke="${ink}" stroke-width="1.8"/>
        <circle cx="31.5" cy="21.5" r="3.6" fill="#FFFFFF" stroke="${ink}" stroke-width="1.8"/>
        <line x1="20" y1="21.5" x2="28" y2="21.5" stroke="${ink}" stroke-width="1.8"/>
        <path d="M13 38L16 32H32L35 38Z" fill="#E2E8F0" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>
      </svg>`)}`;

    case 'builtin:cloud':
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
        <path d="M13 36H35C40 36 43 32.5 43 28.5C43 24.8 40.3 21.8 36.7 21.3C35.7 15.2 30.5 11 24.4 11C18.5 11 13.7 15.3 12.8 21C8.8 21.6 6 24.8 6 28.8C6 32.9 9 36 13 36Z" fill="#FFFFFF" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
        <circle cx="19" cy="26" r="1.6" fill="${ink}"/>
        <circle cx="29" cy="26" r="1.6" fill="${ink}"/>
        <path d="M21.5 29.5C23 31 25 31 26.5 29.5" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"/>
        <circle cx="15.5" cy="28.5" r="2" fill="${accent}" opacity="0.55"/>
        <circle cx="32.5" cy="28.5" r="2" fill="${accent}" opacity="0.55"/>
      </svg>`)}`;

    case 'builtin:strawberry':
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
        <path d="M24 42C16 42 10 31 11 21C11.7 15 17 13 24 13C31 13 36.3 15 37 21C38 31 32 42 24 42Z" fill="${accent}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M16 14C19 9 29 9 32 14C29 16 26 15 24 17C22 15 19 16 16 14Z" fill="#4ADE80" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M24 12V7" stroke="#15803D" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="18" cy="23" r="1.3" fill="#FFF7ED"/>
        <circle cx="24" cy="21" r="1.3" fill="#FFF7ED"/>
        <circle cx="30" cy="23" r="1.3" fill="#FFF7ED"/>
        <circle cx="21" cy="30" r="1.3" fill="#FFF7ED"/>
        <circle cx="27" cy="30" r="1.3" fill="#FFF7ED"/>
        <circle cx="24" cy="36" r="1.3" fill="#FFF7ED"/>
      </svg>`)}`;

    case 'builtin:moon':
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
        <path d="M31 8C20 8 11 16.5 11 26.5C11 35 18 41 27 41C33.5 41 38.8 37.5 41 32C37.8 33.4 34 33.3 30.8 31.3C25.2 27.8 23.7 20.5 27.2 15C28.3 13.2 29.7 11.7 31.4 10.6C31.3 9.7 31.2 8.8 31 8Z" fill="#FEF08A" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M36 11L37.4 15L41.4 16.4L37.4 17.8L36 21.8L34.6 17.8L30.6 16.4L34.6 15Z" fill="${accent}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>
      </svg>`)}`;

    case 'builtin:heart-bin':
      return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none">
        <rect x="17" y="4" width="14" height="5" rx="2.5" fill="#FFF0F6" stroke="${ink}" stroke-width="2"/>
        <rect x="9" y="9" width="30" height="5.5" rx="2.5" fill="${accent}" stroke="${ink}" stroke-width="2"/>
        <path d="M12 14.5H36L33.5 41.5C33.3 43 32 44 30.5 44H17.5C16 44 14.7 43 14.5 41.5L12 14.5Z" fill="#FFE4F0" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M24 34.5C24 34.5 16.5 29.8 16.5 24.5C16.5 21.8 18.6 20 20.8 20C22.3 20 23.4 20.9 24 22.1C24.6 20.9 25.7 20 27.2 20C29.4 20 31.5 21.8 31.5 24.5C31.5 29.8 24 34.5 24 34.5Z" fill="${accent}" stroke="${ink}" stroke-width="1.5"/>
      </svg>`)}`;

    default:
      return null;
  }
}
