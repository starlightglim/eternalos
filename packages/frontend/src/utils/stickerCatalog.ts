/**
 * Sticker Book Catalog — Built-in vinyl stickers & SVG artwork resolver.
 *
 * Built-in (`builtin:*`) stickers render as crisp SVG data URLs so they scale
 * cleanly at any size and appear identically on owner desktops and public
 * visitor pages.
 */

import { BUILTIN_STICKERS, getBuiltinStickerDataUrl } from './decorativeFrames';

export interface CatalogSticker {
  id: string;
  label: string;
  defaultSize?: number;
}

export const STARTER_STICKERS: CatalogSticker[] = [
  { id: 'builtin:kitty', label: 'Sweet Cat', defaultSize: 88 },
  { id: 'builtin:bow', label: 'Ribbon Bow', defaultSize: 86 },
  { id: 'builtin:heart', label: 'Pixel Heart', defaultSize: 82 },
  { id: 'builtin:star', label: 'Twin Stars', defaultSize: 88 },
  { id: 'builtin:sparkle', label: 'Sparkle', defaultSize: 82 },
  { id: 'builtin:cherry', label: 'Cherries', defaultSize: 84 },
  { id: 'builtin:butterfly', label: 'Butterfly', defaultSize: 88 },
  { id: 'builtin:strawberry', label: 'Strawberry', defaultSize: 84 },
  { id: 'builtin:flower', label: 'Daisy', defaultSize: 86 },
  { id: 'builtin:cd', label: 'CD Disc', defaultSize: 88 },
  { id: 'builtin:cassette', label: 'Cassette', defaultSize: 94 },
  { id: 'builtin:floppy', label: 'Floppy Disk', defaultSize: 86 },
  { id: 'builtin:gameboy', label: 'Pocket Console', defaultSize: 88 },
  { id: 'builtin:vinyl', label: 'Vinyl Record', defaultSize: 90 },
  { id: 'builtin:moon', label: 'Crescent Moon', defaultSize: 88 },
  { id: 'builtin:cloud', label: 'Cloud', defaultSize: 92 },
  { id: 'builtin:rainbow', label: 'Rainbow', defaultSize: 96 },
  { id: 'builtin:coffee', label: 'Iced Matcha', defaultSize: 86 },
  { id: 'builtin:ghost', label: 'Ghost', defaultSize: 86 },
  { id: 'builtin:headphones', label: 'Headphones', defaultSize: 90 },
];

function safeHex(color: unknown, fallback: string): string {
  if (typeof color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(color.trim())) {
    return color.trim();
  }
  return fallback;
}

function encodeSvg(svg: string): string {
  const compact = svg.replace(/\s+/g, ' ').replace(/> </g, '><').trim();
  return `data:image/svg+xml,${encodeURIComponent(compact)}`;
}

/**
 * Artwork resolver for any `builtin:*` sticker ID.
 */
export function getStickerArtworkUrl(
  id: string,
  accentHex = '#f06292',
  inkHex = '#3b2440'
): string | null {
  if (BUILTIN_STICKERS.some((s) => s.id === id) || id === 'builtin:heart-bin') {
    return getBuiltinStickerDataUrl(id, accentHex, inkHex);
  }

  const accent = safeHex(accentHex, '#f06292');
  const ink = safeHex(inkHex, '#2d2438');

  switch (id) {
    case 'builtin:floppy':
      return encodeSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
        <path d="M10 10H46L54 18V54H10V10Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="6" stroke-linejoin="round"/>
        <path d="M10 10H46L54 18V54H10V10Z" fill="${accent}" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/>
        <rect x="18" y="10" width="22" height="16" rx="1.5" fill="#E2E8F0" stroke="${ink}" stroke-width="2.2"/>
        <rect x="31" y="13" width="5" height="10" rx="1" fill="${ink}"/>
        <rect x="16" y="33" width="32" height="17" rx="2.5" fill="#FFFDF7" stroke="${ink}" stroke-width="2.2"/>
        <line x1="21" y1="39" x2="43" y2="39" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="21" y1="44.5" x2="36" y2="44.5" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"/>
      </svg>`);

    case 'builtin:gameboy':
      return encodeSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
        <rect x="14" y="6" width="36" height="52" rx="7" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="5"/>
        <rect x="14" y="6" width="36" height="52" rx="7" fill="#EAE6DF" stroke="${ink}" stroke-width="2.6"/>
        <rect x="20" y="12" width="24" height="18" rx="3" fill="#4B5563" stroke="${ink}" stroke-width="2"/>
        <rect x="23.5" y="15" width="17" height="12" rx="1.5" fill="#A3D977"/>
        <path d="M22 39H26V35H29V39H33V42H29V46H26V42H22V39Z" fill="${ink}"/>
        <circle cx="42" cy="39" r="3" fill="${accent}" stroke="${ink}" stroke-width="1.6"/>
        <circle cx="37" cy="44" r="3" fill="${accent}" stroke="${ink}" stroke-width="1.6"/>
        <line x1="27" y1="51" x2="32" y2="51" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>
        <line x1="35" y1="51" x2="40" y2="51" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>
      </svg>`);

    case 'builtin:vinyl':
      return encodeSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
        <circle cx="32" cy="32" r="25" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="5"/>
        <circle cx="32" cy="32" r="24" fill="#1E202B" stroke="${ink}" stroke-width="2.5"/>
        <circle cx="32" cy="32" r="18" stroke="#3B4256" stroke-width="1.5"/>
        <circle cx="32" cy="32" r="13" stroke="#3B4256" stroke-width="1.2"/>
        <path d="M16 17A22 22 0 0 1 32 10" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" opacity="0.4"/>
        <circle cx="32" cy="32" r="9.5" fill="${accent}" stroke="${ink}" stroke-width="2"/>
        <circle cx="32" cy="32" r="3" fill="#FFFDF7" stroke="${ink}" stroke-width="1.5"/>
      </svg>`);

    case 'builtin:flower':
      return encodeSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
        <g stroke="#FFFFFF" stroke-width="5">
          <circle cx="32" cy="14" r="9" fill="#FFFFFF"/>
          <circle cx="48" cy="24" r="9" fill="#FFFFFF"/>
          <circle cx="44" cy="43" r="9" fill="#FFFFFF"/>
          <circle cx="20" cy="43" r="9" fill="#FFFFFF"/>
          <circle cx="16" cy="24" r="9" fill="#FFFFFF"/>
        </g>
        <circle cx="32" cy="15" r="8.5" fill="#FFFDF7" stroke="${ink}" stroke-width="2.2"/>
        <circle cx="47" cy="25" r="8.5" fill="#FFFDF7" stroke="${ink}" stroke-width="2.2"/>
        <circle cx="43" cy="43" r="8.5" fill="#FFFDF7" stroke="${ink}" stroke-width="2.2"/>
        <circle cx="21" cy="43" r="8.5" fill="#FFFDF7" stroke="${ink}" stroke-width="2.2"/>
        <circle cx="17" cy="25" r="8.5" fill="#FFFDF7" stroke="${ink}" stroke-width="2.2"/>
        <circle cx="32" cy="31" r="11" fill="#FDE047" stroke="${ink}" stroke-width="2.3"/>
        <circle cx="28.5" cy="29.5" r="1.7" fill="${ink}"/>
        <circle cx="35.5" cy="29.5" r="1.7" fill="${ink}"/>
        <path d="M28.5 34C30.2 36 33.8 36 35.5 34" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`);

    case 'builtin:rainbow':
      return encodeSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
        <path d="M10 44A22 22 0 0 1 54 44" stroke="#FFFFFF" stroke-width="20" stroke-linecap="round"/>
        <path d="M12 44A20 20 0 0 1 52 44" stroke="#FB7185" stroke-width="5.5" stroke-linecap="round"/>
        <path d="M17.5 44A14.5 14.5 0 0 1 46.5 44" stroke="#FBBF24" stroke-width="5.5" stroke-linecap="round"/>
        <path d="M23 44A9 9 0 0 1 41 44" stroke="#34D399" stroke-width="5.5" stroke-linecap="round"/>
        <path d="M28 44A4 4 0 0 1 36 44" stroke="#60A5FA" stroke-width="4.5" stroke-linecap="round"/>
        <circle cx="14" cy="45" r="6" fill="#FFFFFF" stroke="${ink}" stroke-width="2"/>
        <circle cx="50" cy="45" r="6" fill="#FFFFFF" stroke="${ink}" stroke-width="2"/>
      </svg>`);

    case 'builtin:coffee':
      return encodeSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
        <path d="M36 6L33 20H18L22 54H42L46 20H37L40 6H36Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="6" stroke-linejoin="round"/>
        <path d="M37 7L34 22" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>
        <path d="M18 22H46L42.5 54H21.5L18 22Z" fill="#A7F3D0" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M20 35H44L42.5 54H21.5L20 35Z" fill="#34D399"/>
        <path d="M16 21C16 17.5 23 15 32 15C41 15 48 17.5 48 21H16Z" fill="#FFFDF7" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
        <rect x="25" y="26" width="6" height="6" rx="1.2" fill="#FFFFFF" opacity="0.7" transform="rotate(-10 25 26)"/>
        <rect x="34" y="28" width="6" height="6" rx="1.2" fill="#FFFFFF" opacity="0.7" transform="rotate(14 34 28)"/>
      </svg>`);

    case 'builtin:ghost':
      return encodeSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
        <path d="M16 30C16 18 22 10 32 10C42 10 48 18 48 30V52L42 47L36 52L32 47L28 52L22 47L16 52V30Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="6" stroke-linejoin="round"/>
        <path d="M16 30C16 18 22 10 32 10C42 10 48 18 48 30V52L42 47L36 52L32 47L28 52L22 47L16 52V30Z" fill="#F8FAFC" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/>
        <circle cx="26" cy="29" r="2.6" fill="${ink}"/>
        <circle cx="38" cy="29" r="2.6" fill="${ink}"/>
        <ellipse cx="22" cy="34" rx="2.8" ry="1.6" fill="${accent}" opacity="0.6"/>
        <ellipse cx="42" cy="34" rx="2.8" ry="1.6" fill="${accent}" opacity="0.6"/>
        <path d="M29.5 34.5C31 36.2 33 36.2 34.5 34.5" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`);

    case 'builtin:headphones':
      return encodeSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
        <path d="M14 36V30C14 19.5 22 12 32 12C42 12 50 19.5 50 30V36" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round"/>
        <path d="M14 36V30C14 19.5 22 12 32 12C42 12 50 19.5 50 30V36" stroke="${ink}" stroke-width="4.5" stroke-linecap="round"/>
        <rect x="9" y="33" width="11" height="19" rx="5" fill="${accent}" stroke="${ink}" stroke-width="2.4"/>
        <rect x="44" y="33" width="11" height="19" rx="5" fill="${accent}" stroke="${ink}" stroke-width="2.4"/>
        <rect x="17" y="36" width="4" height="13" rx="2" fill="#FFFDF7" stroke="${ink}" stroke-width="1.6"/>
        <rect x="43" y="36" width="4" height="13" rx="2" fill="#FFFDF7" stroke="${ink}" stroke-width="1.6"/>
      </svg>`);

    default:
      return null;
  }
}
