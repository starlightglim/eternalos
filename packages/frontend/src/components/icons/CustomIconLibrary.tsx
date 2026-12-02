/**
 * Custom Icon Library for EternalOS
 * Cohesive minimal architectural duotone icons that automatically harmonize
 * with the active theme, custom icon tint, and selected icon pack.
 */

import type { ReactNode } from 'react';
import { StyledFolderIcon, type FolderColorOverrides, type IconProps } from './PixelIcons';
import { useIconPack } from './iconPack';

// =============================================================================
// EDITORIAL COLORED FOLDERS (respects icon.pack: tinted / line / pixel / glass)
// =============================================================================

function makeFolderPalette(hex: string): FolderColorOverrides {
  return {
    accent: hex,
    fill: `color-mix(in srgb, ${hex} 32%, var(--surface, #ffffff))`,
    back: `color-mix(in srgb, ${hex} 48%, var(--surface, #ffffff))`,
    stroke: `color-mix(in srgb, ${hex} 72%, var(--desktop-text-color, var(--text, #1c1e26)) 28%)`,
  };
}

const RED_FOLDER = makeFolderPalette('#e05d6f');
const BLUE_FOLDER = makeFolderPalette('#4c8bf5');
const GREEN_FOLDER = makeFolderPalette('#3ca87a');
const PURPLE_FOLDER = makeFolderPalette('#8b6cf6');
const ORANGE_FOLDER = makeFolderPalette('#e68a3e');
const PINK_FOLDER = makeFolderPalette('#dc6ca4');

export function RedFolderIcon(props: IconProps) {
  return <StyledFolderIcon {...props} colors={RED_FOLDER} />;
}
export function BlueFolderIcon(props: IconProps) {
  return <StyledFolderIcon {...props} colors={BLUE_FOLDER} />;
}
export function GreenFolderIcon(props: IconProps) {
  return <StyledFolderIcon {...props} colors={GREEN_FOLDER} />;
}
export function PurpleFolderIcon(props: IconProps) {
  return <StyledFolderIcon {...props} colors={PURPLE_FOLDER} />;
}
export function OrangeFolderIcon(props: IconProps) {
  return <StyledFolderIcon {...props} colors={ORANGE_FOLDER} />;
}
export function PinkFolderIcon(props: IconProps) {
  return <StyledFolderIcon {...props} colors={PINK_FOLDER} />;
}
export function FolderBadgeIcon({
  badgeColor = '#e05d6f',
  ...props
}: IconProps & { badgeColor?: string }) {
  return <StyledFolderIcon {...props} badgeColor={badgeColor} />;
}

// =============================================================================
// SHARED THEME-ADAPTIVE GLYPH SHELL FOR ALL 31 CUSTOM ICONS
// =============================================================================

const C = {
  accent: 'var(--eos-icon-tint, var(--accent, #5b8af5))',
  fillSoft: 'color-mix(in srgb, var(--eos-icon-tint, var(--accent, #5b8af5)) 17%, var(--surface, #ffffff))',
  fillMid: 'color-mix(in srgb, var(--eos-icon-tint, var(--accent, #5b8af5)) 30%, var(--surface, #ffffff))',
  stroke: 'color-mix(in srgb, var(--eos-icon-tint, var(--accent, #5b8af5)) 46%, var(--desktop-text-color, var(--text, #1c1e26)) 54%)',
  lineInk: 'var(--eos-icon-tint, var(--desktop-text-color, var(--text, #1c1e26)))',
  glassBg: 'color-mix(in srgb, var(--eos-icon-tint, var(--accent, #5b8af5)) 18%, color-mix(in srgb, var(--surface, #ffffff) 32%, transparent))',
  glassBorder: 'color-mix(in srgb, #ffffff 42%, var(--eos-icon-tint, var(--accent, #5b8af5)) 32%)',
  glassGlyph: 'color-mix(in srgb, var(--desktop-text-color, var(--text, #1c1e26)) 82%, var(--eos-icon-tint, var(--accent, #5b8af5)) 18%)',
} as const;

interface GlyphRenderCtx {
  fill: string;
  fillAlt: string;
  stroke: string;
  accent: string;
}

function CustomGlyph({
  className,
  size = 40,
  pack: packOverride,
  render,
}: IconProps & { render: (ctx: GlyphRenderCtx) => ReactNode }) {
  const pack = useIconPack(packOverride);

  if (pack === 'glass') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <rect x="3" y="3" width="34" height="34" rx="9" fill={C.glassBg} stroke={C.glassBorder} strokeWidth="1.25" />
        <path d="M9 4.4H31" stroke="rgba(255,255,255,0.52)" strokeWidth="1.1" strokeLinecap="round" />
        <path
          d="M4.2 12C4.2 7.5 7.5 4.2 12 4.2H28C32.5 4.2 35.8 7.5 35.8 12V17.5C28 20 12 20 4.2 17.5V12Z"
          fill="rgba(255,255,255,0.2)"
        />
        <g transform="translate(6 6) scale(0.7)">
          {render({
            fill: 'color-mix(in srgb, var(--eos-icon-tint, var(--accent, #5b8af5)) 26%, transparent)',
            fillAlt: 'color-mix(in srgb, var(--eos-icon-tint, var(--accent, #5b8af5)) 42%, transparent)',
            stroke: C.glassGlyph,
            accent: C.accent,
          })}
        </g>
      </svg>
    );
  }

  const isLine = pack === 'line';
  const ctx: GlyphRenderCtx = isLine
    ? { fill: 'none', fillAlt: 'none', stroke: C.lineInk, accent: C.accent }
    : { fill: C.fillSoft, fillAlt: C.fillMid, stroke: C.stroke, accent: C.accent };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      shapeRendering={pack === 'pixel' ? 'crispEdges' : undefined}
      className={className}
      aria-hidden="true"
    >
      {render(ctx)}
    </svg>
  );
}

// =============================================================================
// SYMBOLS, MEDIA, OBJECTS, NATURE & TECH
// =============================================================================

export function StarIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke }) => (
        <path
          d="M20 5.5L24.3 14.3L34 15.7L27 22.5L28.6 32.2L20 27.6L11.4 32.2L13 22.5L6 15.7L15.7 14.3L20 5.5Z"
          fill={fillAlt}
          stroke={stroke}
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
      )}
    />
  );
}

export function HeartIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke }) => (
        <path
          d="M20 33.5C20 33.5 6.5 25.2 6.5 15.2C6.5 10.6 10 7.5 14.2 7.5C16.9 7.5 19 9 20 11.2C21 9 23.1 7.5 25.8 7.5C30 7.5 33.5 10.6 33.5 15.2C33.5 25.2 20 33.5 20 33.5Z"
          fill={fillAlt}
          stroke={stroke}
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
      )}
    />
  );
}

export function MusicNoteIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke, accent }) => (
        <>
          <path d="M15.5 27.5V11.5L30.5 8.5V24.5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M15.5 15.5L30.5 12.5" stroke={accent} strokeWidth="1.35" />
          <ellipse cx="12.2" cy="28" rx="3.8" ry="2.8" fill={fillAlt} stroke={stroke} strokeWidth="1.45" />
          <ellipse cx="27.2" cy="25" rx="3.8" ry="2.8" fill={fillAlt} stroke={stroke} strokeWidth="1.45" />
        </>
      )}
    />
  );
}

export function CameraIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, fillAlt, stroke, accent }) => (
        <>
          <path d="M13.5 12L15.4 8.5H24.6L26.5 12H32C33.66 12 35 13.34 35 15V29C35 30.66 33.66 32 32 32H8C6.34 32 5 30.66 5 29V15C5 13.34 6.34 12 8 12H13.5Z" fill={fill} stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
          <circle cx="20" cy="22" r="6" fill={fillAlt} stroke={stroke} strokeWidth="1.4" />
          <circle cx="20" cy="22" r="2.2" fill={accent} />
          <circle cx="30" cy="16.2" r="1.2" fill={accent} />
        </>
      )}
    />
  );
}

export function BookIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, fillAlt, stroke, accent }) => (
        <>
          <path d="M8.5 8.5C8.5 6.84 9.84 5.5 11.5 5.5H30.5C31.6 5.5 32.5 6.4 32.5 7.5V29.5H12C10.07 29.5 8.5 31.07 8.5 33V8.5Z" fill={fill} stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
          <path d="M32.5 29.5V33.5H12C10.07 33.5 8.5 32.2 8.5 30.5" stroke={stroke} strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="13.5" y1="6" x2="13.5" y2="29" stroke={stroke} strokeWidth="1.2" strokeOpacity="0.45" />
          <rect x="17" y="12" width="11" height="2.4" rx="1.2" fill={accent} opacity="0.85" />
          <rect x="17" y="17.5" width="9" height="1.8" rx="0.9" fill={fillAlt} />
        </>
      )}
    />
  );
}

export function GameControllerIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, stroke, accent }) => (
        <>
          <path
            d="M11 12.5H29C32.4 12.5 35 15.2 35.4 18.6L36 25.4C36.4 28.9 33.7 31.5 30.4 31.5C28.4 31.5 26.6 30.4 25.6 28.6L24 25.8H16L14.4 28.6C13.4 30.4 11.6 31.5 9.6 31.5C6.3 31.5 3.6 28.9 4 25.4L4.6 18.6C5 15.2 7.6 12.5 11 12.5Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <path d="M12.5 16.5V22.5M9.5 19.5H15.5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="27.5" cy="18" r="1.4" fill={accent} />
          <circle cx="30.5" cy="21" r="1.4" fill={accent} />
        </>
      )}
    />
  );
}

export function CoffeeIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, stroke, accent }) => (
        <>
          <path d="M14 10.5C13.3 9 14.7 7.8 14 6.5M19 10.5C18.3 9 19.7 7.8 19 6.5M24 10.5C23.3 9 24.7 7.8 24 6.5" stroke={accent} strokeWidth="1.35" strokeLinecap="round" />
          <path d="M8.5 14.5H29.5V25.5C29.5 30.2 25.7 34 21 34H17C12.3 34 8.5 30.2 8.5 25.5V14.5Z" fill={fill} stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
          <path d="M29.5 17H32.2C34.3 17 36 18.7 36 20.8C36 22.9 34.3 24.6 32.2 24.6H29.5" stroke={stroke} strokeWidth="1.45" strokeLinecap="round" />
        </>
      )}
    />
  );
}

export function PlanetIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke, accent }) => (
        <>
          <circle cx="20" cy="20" r="10" fill={fillAlt} stroke={stroke} strokeWidth="1.45" />
          <ellipse cx="20" cy="20" rx="16.5" ry="5" transform="rotate(-18 20 20)" stroke={accent} strokeWidth="1.6" />
        </>
      )}
    />
  );
}

export function LightningIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke }) => (
        <path d="M22.5 5L9.5 21.5H19L16.5 35L30.5 18H20.8L22.5 5Z" fill={fillAlt} stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
      )}
    />
  );
}

export function FireIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, fillAlt, stroke }) => (
        <>
          <path d="M21 5.5C21 5.5 28.5 11.2 28.5 18.2C28.5 20.2 27.9 21.8 27 23C29 21.5 30.2 19.2 30.2 16.8C32.2 19.6 33 22.8 33 25.5C33 31.6 27.5 35.5 20 35.5C12.5 35.5 7 31.6 7 25.5C7 20.2 11.2 16 13.5 13.5C13.2 15.5 14 17.5 15.5 18.6C14.8 14 17 9 21 5.5Z" fill={fill} stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
          <path d="M20 20C20 20 24.5 23.8 24.5 28C24.5 31 22.5 33 20 33C17.5 33 15.5 31 15.5 28C15.5 24.5 18 22 20 20Z" fill={fillAlt} />
        </>
      )}
    />
  );
}

export function SparkleIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke, accent }) => (
        <>
          <path d="M18.5 6L21.5 15.5L31 18.5L21.5 21.5L18.5 31L15.5 21.5L6 18.5L15.5 15.5L18.5 6Z" fill={fillAlt} stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
          <path d="M30.5 7L31.7 10.8L35.5 12L31.7 13.2L30.5 17L29.3 13.2L25.5 12L29.3 10.8L30.5 7Z" fill={accent} />
        </>
      )}
    />
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, stroke, accent }) => (
        <>
          <circle cx="20" cy="20" r="14" fill={fill} stroke={stroke} strokeWidth="1.45" />
          <path d="M20 12.5V20L25.5 22.5" stroke={stroke} strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="20" cy="20" r="1.8" fill={accent} />
        </>
      )}
    />
  );
}

export function MailIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, stroke, accent }) => (
        <>
          <rect x="5" y="9" width="30" height="22" rx="4" fill={fill} stroke={stroke} strokeWidth="1.45" />
          <path d="M6.5 11.5L20 22L33.5 11.5" stroke={accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    />
  );
}

export function KeyIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke }) => (
        <>
          <circle cx="13.5" cy="20" r="7" fill={fillAlt} stroke={stroke} strokeWidth="1.45" />
          <circle cx="12.5" cy="20" r="2.2" fill="none" stroke={stroke} strokeWidth="1.35" />
          <path d="M20.5 20H34.5V24.5M29 20V23.5" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    />
  );
}

export function LockIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke, accent }) => (
        <>
          <path d="M13.5 17.5V13C13.5 9.4 16.4 6.5 20 6.5C23.6 6.5 26.5 9.4 26.5 13V17.5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <rect x="8.5" y="17.5" width="23" height="16.5" rx="4" fill={fillAlt} stroke={stroke} strokeWidth="1.45" />
          <circle cx="20" cy="25" r="2" fill={accent} />
          <line x1="20" y1="27" x2="20" y2="30" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
    />
  );
}

export function GiftIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, fillAlt, stroke, accent }) => (
        <>
          <rect x="7.5" y="17.5" width="25" height="16.5" rx="3" fill={fill} stroke={stroke} strokeWidth="1.45" />
          <rect x="5.5" y="12" width="29" height="6" rx="2" fill={fillAlt} stroke={stroke} strokeWidth="1.45" />
          <line x1="20" y1="12" x2="20" y2="34" stroke={accent} strokeWidth="1.8" />
          <path d="M20 12C20 12 13 11.5 13 8.5C13 6.8 14.5 6 16 6C18.5 6 20 9.2 20 12ZM20 12C20 12 27 11.5 27 8.5C27 6.8 25.5 6 24 6C21.5 6 20 9.2 20 12Z" stroke={accent} strokeWidth="1.45" strokeLinejoin="round" />
        </>
      )}
    />
  );
}

export function FlagIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke }) => (
        <>
          <line x1="10" y1="6.5" x2="10" y2="34.5" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M10 8C15 6.5 19.5 10 24.5 8.5C27.5 7.6 29.5 7.2 31.5 8V22C29.2 21 27 21.5 24.2 22.4C19.5 23.8 15 20.5 10 22V8Z" fill={fillAlt} stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
        </>
      )}
    />
  );
}

export function LeafIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke, accent }) => (
        <>
          <path d="M32 8C20 8 10 14 10 26C10 29 11 31 12.5 32.5C14 33.5 16 34 19 34C30 34 33 22 32 8Z" fill={fillAlt} stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
          <path d="M8.5 34.5C13.5 29.5 19 23 27.5 14" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}
    />
  );
}

export function SunIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke, accent }) => (
        <>
          <circle cx="20" cy="20" r="7.5" fill={fillAlt} stroke={stroke} strokeWidth="1.45" />
          <g stroke={accent} strokeWidth="1.65" strokeLinecap="round">
            <line x1="20" y1="5.5" x2="20" y2="8.5" />
            <line x1="20" y1="31.5" x2="20" y2="34.5" />
            <line x1="5.5" y1="20" x2="8.5" y2="20" />
            <line x1="31.5" y1="20" x2="34.5" y2="20" />
            <line x1="9.8" y1="9.8" x2="12" y2="12" />
            <line x1="28" y1="28" x2="30.2" y2="30.2" />
            <line x1="30.2" y1="9.8" x2="28" y2="12" />
            <line x1="12" y1="28" x2="9.8" y2="30.2" />
          </g>
        </>
      )}
    />
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke, accent }) => (
        <>
          <path d="M30 25.5C28 26.4 25.8 26.8 23.5 26.8C16.2 26.8 10.5 21 10.5 13.8C10.5 11.2 11.2 8.8 12.6 6.8C8.8 9.2 6.5 13.4 6.5 18.2C6.5 26 12.8 32.5 20.6 32.5C25.2 32.5 29.2 30.2 31.8 26.8C31.2 26.4 30.6 26 30 25.5Z" fill={fillAlt} stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
          <circle cx="28" cy="12" r="1.5" fill={accent} />
        </>
      )}
    />
  );
}

export function CloudIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, stroke }) => (
        <path d="M12.5 30H29C32.6 30 35.5 27.1 35.5 23.5C35.5 20.1 32.9 17.4 29.6 17C28.6 12.2 24.4 8.5 19.3 8.5C13.8 8.5 9.3 12.8 9 18.2C6.5 19.1 4.8 21.4 4.8 24.1C4.8 27.4 8.2 30 12.5 30Z" fill={fill} stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
      )}
    />
  );
}

export function RainbowIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ stroke, accent }) => (
        <>
          <path d="M6 29C6 19.6 12.3 12 20 12C27.7 12 34 19.6 34 29" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M10.5 29C10.5 22.1 14.8 16.5 20 16.5C25.2 16.5 29.5 22.1 29.5 29" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeOpacity="0.72" />
          <path d="M15 29C15 24.6 17.2 21 20 21C22.8 21 25 24.6 25 29" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.4" />
        </>
      )}
    />
  );
}

export function DiamondIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, fillAlt, stroke }) => (
        <>
          <path d="M11.5 8H28.5L35 16.5L20 34L5 16.5L11.5 8Z" fill={fill} stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
          <path d="M5 16.5H35M11.5 8L15.5 16.5L20 34L24.5 16.5L28.5 8" stroke={stroke} strokeWidth="1.15" strokeOpacity="0.55" strokeLinejoin="round" />
          <polygon points="20,8 24.5,16.5 15.5,16.5" fill={fillAlt} />
        </>
      )}
    />
  );
}

export function LightbulbIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke, accent }) => (
        <>
          <path d="M20 6C13.6 6 8.5 11.1 8.5 17.5C8.5 21.7 10.7 25.3 14 27.3C14.6 27.7 15 28.3 15 29V30H25V29C25 28.3 25.4 27.7 26 27.3C29.3 25.3 31.5 21.7 31.5 17.5C31.5 11.1 26.4 6 20 6Z" fill={fillAlt} stroke={stroke} strokeWidth="1.45" />
          <line x1="15.5" y1="33" x2="24.5" y2="33" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="17.5" y1="36" x2="22.5" y2="36" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M16 14C16.8 11.8 18.4 10.5 20.5 10.5" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}
    />
  );
}

export function RocketIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, fillAlt, stroke, accent }) => (
        <>
          <path d="M20 5.5C24.8 9.6 27 16 27 23.5L24.5 29.5H15.5L13 23.5C13 16 15.2 9.6 20 5.5Z" fill={fill} stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
          <path d="M13.5 21L7.5 28.5L14 27.5M26.5 21L32.5 28.5L26 27.5" fill={fillAlt} stroke={stroke} strokeWidth="1.35" strokeLinejoin="round" />
          <circle cx="20" cy="18" r="3" fill={accent} />
          <path d="M17.5 30L20 35.5L22.5 30" stroke={accent} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    />
  );
}

export function PaletteIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, stroke, accent }) => (
        <>
          <path d="M20 6.5C11.4 6.5 4.5 12.8 4.5 20.5C4.5 28.2 11.4 33.8 20 33.8C22.6 33.8 24.5 32.2 24.5 30C24.5 28.8 24 27.8 23.3 27.1C22.7 26.5 23.2 25.4 24.1 25.4H26.8C31.6 25.4 35.5 21.8 35.5 17.3C35.5 11.2 28.6 6.5 20 6.5Z" fill={fill} stroke={stroke} strokeWidth="1.45" />
          <circle cx="12.5" cy="18.5" r="2.2" fill={accent} />
          <circle cx="16.5" cy="12.5" r="2" fill={stroke} opacity="0.65" />
          <circle cx="24" cy="12.5" r="2" fill={stroke} opacity="0.65" />
          <circle cx="29" cy="17.5" r="2" fill={accent} opacity="0.7" />
        </>
      )}
    />
  );
}

export function PencilIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke, accent }) => (
        <>
          <path d="M27.5 7.5L32.5 12.5L14.5 30.5L7.5 32.5L9.5 25.5L27.5 7.5Z" fill={fillAlt} stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
          <line x1="23.5" y1="11.5" x2="28.5" y2="16.5" stroke={accent} strokeWidth="1.5" />
        </>
      )}
    />
  );
}

export function TerminalIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, stroke, accent }) => (
        <>
          <rect x="4.5" y="7" width="31" height="26" rx="4.5" fill={fill} stroke={stroke} strokeWidth="1.45" />
          <path d="M11 16L16 20L11 24" stroke={accent} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="19" y1="24" x2="28" y2="24" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
        </>
      )}
    />
  );
}

export function PhotoIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, fillAlt, stroke, accent }) => (
        <>
          <rect x="7" y="5" width="26" height="30" rx="3.4" fill={fill} stroke={stroke} strokeWidth="1.45" />
          <rect x="10.2" y="8.2" width="19.6" height="17.5" rx="1.6" fill={fillAlt} stroke={stroke} strokeWidth="1.1" strokeOpacity="0.45" />
          <circle cx="24.5" cy="13" r="2" fill={accent} />
          <path d="M11 25.5L16.5 18.5L21 23L24 20L29 25.5" stroke={stroke} strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    />
  );
}

export function HeadphonesIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fillAlt, stroke }) => (
        <>
          <path d="M8.5 22V19.5C8.5 13 13.6 7.8 20 7.8C26.4 7.8 31.5 13 31.5 19.5V22" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <rect x="5.5" y="20" width="6.5" height="11.5" rx="3" fill={fillAlt} stroke={stroke} strokeWidth="1.45" />
          <rect x="28" y="20" width="6.5" height="11.5" rx="3" fill={fillAlt} stroke={stroke} strokeWidth="1.45" />
        </>
      )}
    />
  );
}

export function HomeIcon(props: IconProps) {
  return (
    <CustomGlyph
      {...props}
      render={({ fill, fillAlt, stroke, accent }) => (
        <>
          <path d="M6.5 19L20 7.5L33.5 19" stroke={stroke} strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10 17V31.5C10 32.6 10.9 33.5 12 33.5H28C29.1 33.5 30 32.6 30 31.5V17" fill={fill} stroke={stroke} strokeWidth="1.45" strokeLinejoin="round" />
          <path d="M16.5 33.5V24.5C16.5 23.4 17.4 22.5 18.5 22.5H21.5C22.6 22.5 23.5 23.4 23.5 24.5V33.5" fill={fillAlt} stroke={accent} strokeWidth="1.35" />
        </>
      )}
    />
  );
}
