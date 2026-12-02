/**
 * Customizable Core Desktop Icons for EternalOS
 *
 * Supports 4 cohesive, theme-adaptive icon packs controlled by `icon.pack`
 * and `icon.tint` tokens (with optional per-component `pack` prop for previews):
 *  - `tinted` (default): Theme-tinted architectural duotone — harmonizes with any palette
 *  - `line`:   Ultra-clean minimal monochrome/accent architectural linework
 *  - `pixel`:  Authentic 16×16 integer-grid pixel art (`crispEdges`)
 *  - `glass`:  Translucent frosted-glass tiles with luminous glyphs
 */

import type { ReactNode } from 'react';
import { useIconPack, type IconPackId } from './iconPack';

export interface IconProps {
  className?: string;
  size?: number;
  pack?: IconPackId;
}

export interface FolderColorOverrides {
  accent: string;
  fill: string;
  back: string;
  stroke: string;
}

// Theme-adaptive CSS custom property palette — updates instantaneously on theme/tint changes
const T = {
  accent: 'var(--eos-icon-tint, var(--accent, #5b8af5))',
  ink: 'var(--desktop-text-color, var(--text, #1c1e26))',
  surface: 'var(--surface, #ffffff)',
  fillSoft: 'color-mix(in srgb, var(--eos-icon-tint, var(--accent, #5b8af5)) 15%, var(--surface, #ffffff))',
  fillMid: 'color-mix(in srgb, var(--eos-icon-tint, var(--accent, #5b8af5)) 28%, var(--surface, #ffffff))',
  fillDeep: 'color-mix(in srgb, var(--eos-icon-tint, var(--accent, #5b8af5)) 42%, var(--surface, #ffffff))',
  paper: 'color-mix(in srgb, var(--surface, #ffffff) 90%, var(--eos-icon-tint, var(--accent, #5b8af5)) 10%)',
  stroke: 'color-mix(in srgb, var(--eos-icon-tint, var(--accent, #5b8af5)) 46%, var(--desktop-text-color, var(--text, #1c1e26)) 54%)',
  strokeSoft: 'color-mix(in srgb, var(--desktop-text-color, var(--text, #1c1e26)) 36%, transparent)',
  lineInk: 'var(--eos-icon-tint, var(--desktop-text-color, var(--text, #1c1e26)))',
  glassBg: 'color-mix(in srgb, var(--eos-icon-tint, var(--accent, #5b8af5)) 18%, color-mix(in srgb, var(--surface, #ffffff) 32%, transparent))',
  glassBorder: 'color-mix(in srgb, #ffffff 42%, var(--eos-icon-tint, var(--accent, #5b8af5)) 32%)',
  glassSheen: 'rgba(255, 255, 255, 0.22)',
  glassGlyph: 'color-mix(in srgb, var(--desktop-text-color, var(--text, #1c1e26)) 82%, var(--eos-icon-tint, var(--accent, #5b8af5)) 18%)',
} as const;

function GlassTile({
  size,
  className,
  accent,
  children,
}: {
  size: number;
  className?: string;
  accent?: string;
  children: ReactNode;
}) {
  const tint = accent || T.accent;
  const tileBg = accent
    ? `color-mix(in srgb, ${accent} 24%, color-mix(in srgb, var(--surface, #ffffff) 26%, transparent))`
    : T.glassBg;
  const border = accent
    ? `color-mix(in srgb, #ffffff 42%, ${accent} 40%)`
    : T.glassBorder;

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="3" width="34" height="34" rx="9" fill={tileBg} stroke={border} strokeWidth="1.25" />
      <path d="M9 4.4H31" stroke="rgba(255,255,255,0.52)" strokeWidth="1.1" strokeLinecap="round" />
      <path
        d="M4.2 12C4.2 7.5 7.5 4.2 12 4.2H28C32.5 4.2 35.8 7.5 35.8 12V17.5C28 20 12 20 4.2 17.5V12Z"
        fill={T.glassSheen}
      />
      <g color={tint}>{children}</g>
    </svg>
  );
}

// =============================================================================
// FOLDER (shared by FolderIcon + all Colored Folders)
// =============================================================================

export function StyledFolderIcon({
  className,
  size = 40,
  pack: packOverride,
  colors,
  badgeColor,
}: IconProps & { colors?: FolderColorOverrides; badgeColor?: string }) {
  const pack = useIconPack(packOverride);
  const stroke = colors?.stroke ?? T.stroke;
  const fill = colors?.fill ?? T.fillMid;
  const back = colors?.back ?? T.fillDeep;
  const accent = colors?.accent ?? T.accent;

  if (pack === 'pixel') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" className={className} aria-hidden="true">
        {/* Outer silhouette */}
        <rect x="1" y="3" width="6" height="1" fill={stroke} />
        <rect x="7" y="4" width="1" height="1" fill={stroke} />
        <rect x="8" y="5" width="7" height="1" fill={stroke} />
        <rect x="1" y="4" width="1" height="9" fill={stroke} />
        <rect x="14" y="6" width="1" height="7" fill={stroke} />
        <rect x="2" y="13" width="12" height="1" fill={stroke} />
        {/* Tab fill */}
        <rect x="2" y="4" width="5" height="2" fill={back} />
        <rect x="7" y="5" width="1" height="1" fill={back} />
        {/* Front body */}
        <rect x="2" y="6" width="12" height="7" fill={fill} />
        {/* Highlight row */}
        <rect x="2" y="6" width="12" height="1" fill={accent} opacity="0.5" />
        {/* Bottom crease */}
        <rect x="2" y="12" width="12" height="1" fill={back} opacity="0.6" />
        {badgeColor && <rect x="11" y="2" width="3" height="3" fill={badgeColor} />}
      </svg>
    );
  }

  if (pack === 'glass') {
    return (
      <GlassTile size={size} className={className} accent={colors?.accent}>
        <path
          d="M10.5 14.5C10.5 13.4 11.4 12.5 12.5 12.5H17.2L19.1 14.8H27.5C28.6 14.8 29.5 15.7 29.5 16.8V25.5C29.5 26.6 28.6 27.5 27.5 27.5H12.5C11.4 27.5 10.5 26.6 10.5 25.5V14.5Z"
          fill={colors ? colors.fill : 'currentColor'}
          fillOpacity={colors ? 0.55 : 0.25}
          stroke={T.glassGlyph}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M11 18.2H29" stroke={T.glassGlyph} strokeWidth="1.15" strokeOpacity="0.55" />
      </GlassTile>
    );
  }

  if (pack === 'line') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <path
          d="M5.5 11.5C5.5 9.84 6.84 8.5 8.5 8.5H15.2C16.1 8.5 16.95 8.9 17.5 9.6L19.4 12H31.5C33.16 12 34.5 13.34 34.5 15V29C34.5 30.66 33.16 32 31.5 32H8.5C6.84 32 5.5 30.66 5.5 29V11.5Z"
          fill={colors ? colors.fill : 'none'}
          fillOpacity={colors ? 0.16 : 0}
          stroke={colors?.stroke ?? T.lineInk}
          strokeWidth="1.55"
          strokeLinejoin="round"
        />
        <path
          d="M5.5 16.5H34.5"
          stroke={colors?.stroke ?? T.lineInk}
          strokeWidth="1.25"
          strokeOpacity="0.5"
        />
        {badgeColor && <circle cx="32" cy="11" r="4" fill={badgeColor} />}
      </svg>
    );
  }

  // Default: `tinted` (Theme-tinted architectural duotone)
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      {/* Back tab plate */}
      <path
        d="M5.5 11.5C5.5 9.84 6.84 8.5 8.5 8.5H15.3C16.25 8.5 17.14 8.94 17.72 9.7L19.4 11.9H31.5C33.16 11.9 34.5 13.24 34.5 14.9V19H5.5V11.5Z"
        fill={back}
        stroke={stroke}
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      {/* Subtle tucked sheet line */}
      <rect x="9.5" y="13.4" width="21" height="4" rx="1.4" fill={T.paper} opacity="0.82" />
      {/* Sculpted front flap */}
      <rect
        x="4.5"
        y="15.2"
        width="31"
        height="17.3"
        rx="3.6"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.35"
      />
      {/* Quiet top specular rim */}
      <path d="M8.5 16.6H31.5" stroke="rgba(255,255,255,0.34)" strokeWidth="1" strokeLinecap="round" />
      {/* Minimal accent tab mark */}
      <rect x="8.5" y="27.2" width="7" height="1.8" rx="0.9" fill={accent} opacity="0.65" />
      {badgeColor && (
        <circle cx="32.5" cy="12" r="4.5" fill={badgeColor} stroke={T.surface} strokeWidth="1.4" />
      )}
    </svg>
  );
}

export function FolderIcon({ className, size = 40, pack }: IconProps) {
  return <StyledFolderIcon className={className} size={size} pack={pack} />;
}

// =============================================================================
// TEXT / MARKDOWN / CODE FILE
// =============================================================================

export function TextFileIcon({
  className,
  size = 40,
  pack: packOverride,
  variant = 'text',
}: IconProps & { variant?: 'text' | 'markdown' | 'code' }) {
  const pack = useIconPack(packOverride);

  if (pack === 'pixel') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="3" y="1" width="7" height="1" fill={T.stroke} />
        <rect x="10" y="2" width="1" height="1" fill={T.stroke} />
        <rect x="11" y="3" width="1" height="1" fill={T.stroke} />
        <rect x="12" y="4" width="1" height="10" fill={T.stroke} />
        <rect x="3" y="2" width="1" height="12" fill={T.stroke} />
        <rect x="4" y="14" width="8" height="1" fill={T.stroke} />
        {/* Paper */}
        <rect x="4" y="2" width="6" height="12" fill={T.paper} />
        <rect x="10" y="4" width="2" height="10" fill={T.paper} />
        {/* Fold */}
        <rect x="9" y="2" width="1" height="3" fill={T.stroke} opacity="0.6" />
        <rect x="9" y="4" width="3" height="1" fill={T.stroke} opacity="0.6" />
        {/* Lines */}
        <rect x="5" y="6" width="4" height="1" fill={T.accent} />
        <rect x="5" y="8" width="6" height="1" fill={T.stroke} opacity="0.55" />
        <rect x="5" y="10" width="5" height="1" fill={T.stroke} opacity="0.45" />
        <rect x="5" y="12" width="4" height="1" fill={T.stroke} opacity="0.35" />
      </svg>
    );
  }

  if (pack === 'glass') {
    return (
      <GlassTile size={size} className={className}>
        <path
          d="M13 11.5C13 10.67 13.67 10 14.5 10H22.5L27 14.5V28.5C27 29.33 26.33 30 25.5 30H14.5C13.67 30 13 29.33 13 28.5V11.5Z"
          fill="currentColor"
          fillOpacity="0.18"
          stroke={T.glassGlyph}
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        <path d="M22.2 10V14.8H27" stroke={T.glassGlyph} strokeWidth="1.25" strokeLinejoin="round" />
        <path d="M16 19H24M16 22.8H23M16 26.4H20.5" stroke={T.glassGlyph} strokeWidth="1.35" strokeLinecap="round" strokeOpacity="0.8" />
      </GlassTile>
    );
  }

  if (pack === 'line') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <path
          d="M8.5 7C8.5 5.62 9.62 4.5 11 4.5H23.5L31.5 12.5V33C31.5 34.38 30.38 35.5 29 35.5H11C9.62 35.5 8.5 34.38 8.5 33V7Z"
          stroke={T.lineInk}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M23.5 4.5V11C23.5 11.83 24.17 12.5 25 12.5H31.5" stroke={T.lineInk} strokeWidth="1.4" strokeLinejoin="round" />
        {variant === 'code' ? (
          <path d="M16.5 19.5L13.5 22.5L16.5 25.5M23.5 19.5L26.5 22.5L23.5 25.5M21.2 18.5L18.8 26.5" stroke={T.accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <g stroke={T.lineInk} strokeWidth="1.4" strokeLinecap="round">
            <line x1="13" y1="17.5" x2="22" y2="17.5" stroke={T.accent} />
            <line x1="13" y1="22.5" x2="27" y2="22.5" strokeOpacity="0.65" />
            <line x1="13" y1="27" x2="24" y2="27" strokeOpacity="0.45" />
          </g>
        )}
      </svg>
    );
  }

  // Default: `tinted`
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <path
        d="M8 7.2C8 5.7 9.2 4.5 10.7 4.5H23.5L32 13V32.8C32 34.3 30.8 35.5 29.3 35.5H10.7C9.2 35.5 8 34.3 8 32.8V7.2Z"
        fill={T.paper}
        stroke={T.stroke}
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      {/* Folded corner */}
      <path
        d="M23.5 4.5V11C23.5 12.1 24.4 13 25.5 13H32L23.5 4.5Z"
        fill={T.fillMid}
        stroke={T.stroke}
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      {variant === 'code' ? (
        <g>
          <rect x="12.5" y="12.5" width="7.5" height="2.2" rx="1.1" fill={T.accent} opacity="0.85" />
          <path d="M16.5 19.5L13.2 22.8L16.5 26.1" stroke={T.accent} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M23.5 19.5L26.8 22.8L23.5 26.1" stroke={T.accent} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M21.2 18.4L18.8 27.2" stroke={T.stroke} strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
          <rect x="12.5" y="30" width="13" height="1.6" rx="0.8" fill={T.strokeSoft} />
        </g>
      ) : (
        <g>
          <rect
            x="12.5"
            y="13.5"
            width={variant === 'markdown' ? 10 : 8}
            height="2.4"
            rx="1.2"
            fill={T.accent}
            opacity="0.9"
          />
          <rect x="12.5" y="19.2" width="15" height="1.7" rx="0.85" fill={T.stroke} opacity="0.6" />
          <rect x="12.5" y="23.5" width="13.5" height="1.7" rx="0.85" fill={T.stroke} opacity="0.42" />
          <rect x="12.5" y="27.8" width="10.5" height="1.7" rx="0.85" fill={T.stroke} opacity="0.3" />
        </g>
      )}
    </svg>
  );
}

// =============================================================================
// IMAGE FILE
// =============================================================================

export function ImageFileIcon({ className, size = 40, pack: packOverride }: IconProps) {
  const pack = useIconPack(packOverride);

  if (pack === 'pixel') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="2" y="2" width="12" height="1" fill={T.stroke} />
        <rect x="2" y="13" width="12" height="1" fill={T.stroke} />
        <rect x="2" y="3" width="1" height="10" fill={T.stroke} />
        <rect x="13" y="3" width="1" height="10" fill={T.stroke} />
        <rect x="3" y="3" width="10" height="10" fill={T.fillSoft} />
        <rect x="10" y="5" width="2" height="2" fill={T.accent} />
        <rect x="4" y="10" width="3" height="2" fill={T.fillDeep} />
        <rect x="5" y="9" width="2" height="1" fill={T.fillDeep} />
        <rect x="7" y="11" width="5" height="1" fill={T.stroke} opacity="0.7" />
        <rect x="8" y="9" width="3" height="2" fill={T.stroke} opacity="0.7" />
        <rect x="9" y="8" width="1" height="1" fill={T.stroke} opacity="0.7" />
      </svg>
    );
  }

  if (pack === 'glass') {
    return (
      <GlassTile size={size} className={className}>
        <rect x="10.5" y="11.5" width="19" height="17" rx="3" fill="currentColor" fillOpacity="0.16" stroke={T.glassGlyph} strokeWidth="1.45" />
        <circle cx="24" cy="16.5" r="2" fill="currentColor" />
        <path d="M11.5 26.5L17.2 20.5L21.8 24.8L25 21.8L28.5 26.5" stroke={T.glassGlyph} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </GlassTile>
    );
  }

  if (pack === 'line') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <rect x="5.5" y="7.5" width="29" height="25" rx="4" stroke={T.lineInk} strokeWidth="1.5" />
        <circle cx="26.5" cy="15" r="2.4" stroke={T.accent} strokeWidth="1.45" />
        <path d="M6.5 29L15 20.5L22 27L26.5 22.8L33.5 29" stroke={T.lineInk} strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect x="5" y="7" width="30" height="26" rx="4.2" fill={T.paper} stroke={T.stroke} strokeWidth="1.35" />
      <rect x="8" y="10" width="24" height="18.5" rx="2.2" fill={T.fillSoft} />
      <circle cx="26" cy="15.2" r="2.5" fill={T.accent} opacity="0.88" />
      <path d="M8.5 28.5L15.8 20.2L21.8 25.8L25.5 22.2L31.5 28.5H8.5Z" fill={T.fillDeep} />
      <rect x="8" y="10" width="24" height="18.5" rx="2.2" stroke={T.stroke} strokeWidth="1" strokeOpacity="0.4" />
    </svg>
  );
}

// =============================================================================
// AUDIO FILE
// =============================================================================

export function AudioFileIcon({ className, size = 40, pack: packOverride }: IconProps) {
  const pack = useIconPack(packOverride);

  if (pack === 'pixel') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="4" y="2" width="8" height="1" fill={T.stroke} />
        <rect x="4" y="13" width="8" height="1" fill={T.stroke} />
        <rect x="2" y="4" width="1" height="8" fill={T.stroke} />
        <rect x="13" y="4" width="1" height="8" fill={T.stroke} />
        <rect x="3" y="3" width="1" height="1" fill={T.stroke} />
        <rect x="12" y="3" width="1" height="1" fill={T.stroke} />
        <rect x="3" y="12" width="1" height="1" fill={T.stroke} />
        <rect x="12" y="12" width="1" height="1" fill={T.stroke} />
        <rect x="3" y="4" width="10" height="8" fill={T.fillMid} />
        <rect x="4" y="3" width="8" height="10" fill={T.fillMid} />
        <rect x="6" y="6" width="4" height="4" fill={T.accent} />
        <rect x="7" y="7" width="2" height="2" fill={T.paper} />
      </svg>
    );
  }

  if (pack === 'glass') {
    return (
      <GlassTile size={size} className={className}>
        <path d="M17.5 25V14.5L26.5 12.8V23.2" stroke={T.glassGlyph} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="15" cy="25.2" r="2.6" fill="currentColor" stroke={T.glassGlyph} strokeWidth="1.3" />
        <circle cx="24" cy="23.4" r="2.6" fill="currentColor" stroke={T.glassGlyph} strokeWidth="1.3" />
      </GlassTile>
    );
  }

  if (pack === 'line') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <circle cx="20" cy="20" r="13.5" stroke={T.lineInk} strokeWidth="1.5" />
        <circle cx="20" cy="20" r="8.5" stroke={T.lineInk} strokeWidth="1" strokeOpacity="0.35" />
        <circle cx="20" cy="20" r="3.6" stroke={T.accent} strokeWidth="1.5" />
        <circle cx="20" cy="20" r="1" fill={T.accent} />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      {/* Peeking vinyl disc */}
      <circle cx="25.5" cy="20" r="10.5" fill={T.fillDeep} stroke={T.stroke} strokeWidth="1.3" />
      <circle cx="25.5" cy="20" r="6.8" stroke={T.stroke} strokeWidth="0.9" strokeOpacity="0.4" />
      <circle cx="25.5" cy="20" r="3.2" fill={T.accent} />
      <circle cx="25.5" cy="20" r="1" fill={T.paper} />
      {/* Album sleeve */}
      <rect x="5" y="8" width="21" height="24" rx="3.4" fill={T.fillSoft} stroke={T.stroke} strokeWidth="1.35" />
      <path d="M13.5 24V15.8L20.5 14.3V22.2" stroke={T.stroke} strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="11.8" cy="24.2" r="2" fill={T.accent} />
      <circle cx="18.8" cy="22.4" r="2" fill={T.accent} />
    </svg>
  );
}

// =============================================================================
// VIDEO FILE
// =============================================================================

export function VideoFileIcon({ className, size = 40, pack: packOverride }: IconProps) {
  const pack = useIconPack(packOverride);

  if (pack === 'pixel') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="1" y="3" width="14" height="1" fill={T.stroke} />
        <rect x="1" y="12" width="14" height="1" fill={T.stroke} />
        <rect x="1" y="4" width="1" height="8" fill={T.stroke} />
        <rect x="14" y="4" width="1" height="8" fill={T.stroke} />
        <rect x="2" y="4" width="12" height="8" fill={T.fillMid} />
        <rect x="6" y="6" width="1" height="4" fill={T.accent} />
        <rect x="7" y="6" width="1" height="4" fill={T.accent} />
        <rect x="8" y="7" width="2" height="2" fill={T.accent} />
        <rect x="10" y="7" width="1" height="2" fill={T.accent} opacity="0.7" />
      </svg>
    );
  }

  if (pack === 'glass') {
    return (
      <GlassTile size={size} className={className}>
        <path d="M16.5 13.8L26.8 20L16.5 26.2V13.8Z" fill="currentColor" fillOpacity="0.32" stroke={T.glassGlyph} strokeWidth="1.55" strokeLinejoin="round" />
      </GlassTile>
    );
  }

  if (pack === 'line') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <rect x="4.5" y="8" width="31" height="24" rx="4.5" stroke={T.lineInk} strokeWidth="1.5" />
        <path d="M17.2 15.2L25.6 20L17.2 24.8V15.2Z" stroke={T.accent} strokeWidth="1.55" strokeLinejoin="round" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect x="4.5" y="7.5" width="31" height="25" rx="4.5" fill={T.fillSoft} stroke={T.stroke} strokeWidth="1.35" />
      <rect x="7.8" y="11" width="24.4" height="18" rx="2.4" fill={T.fillMid} />
      <circle cx="20" cy="20" r="5.6" fill={T.paper} stroke={T.stroke} strokeWidth="1.15" />
      <path d="M18.6 17.5L23.2 20L18.6 22.5V17.5Z" fill={T.accent} />
    </svg>
  );
}

// =============================================================================
// PDF FILE
// =============================================================================

export function PDFFileIcon({ className, size = 40, pack: packOverride }: IconProps) {
  const pack = useIconPack(packOverride);

  if (pack === 'pixel') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="3" y="1" width="7" height="1" fill={T.stroke} />
        <rect x="10" y="2" width="1" height="1" fill={T.stroke} />
        <rect x="11" y="3" width="1" height="1" fill={T.stroke} />
        <rect x="12" y="4" width="1" height="10" fill={T.stroke} />
        <rect x="3" y="2" width="1" height="12" fill={T.stroke} />
        <rect x="4" y="14" width="8" height="1" fill={T.stroke} />
        <rect x="4" y="2" width="6" height="12" fill={T.paper} />
        <rect x="10" y="4" width="2" height="10" fill={T.paper} />
        <rect x="2" y="8" width="10" height="4" fill={T.accent} />
        <rect x="4" y="9" width="6" height="2" fill={T.paper} opacity="0.85" />
      </svg>
    );
  }

  if (pack === 'glass') {
    return (
      <GlassTile size={size} className={className}>
        <path d="M13 11.5C13 10.67 13.67 10 14.5 10H22.5L27 14.5V28.5C27 29.33 26.33 30 25.5 30H14.5C13.67 30 13 29.33 13 28.5V11.5Z" fill="currentColor" fillOpacity="0.16" stroke={T.glassGlyph} strokeWidth="1.4" strokeLinejoin="round" />
        <rect x="11" y="19" width="16" height="6.8" rx="2" fill="currentColor" />
        <text x="19" y="24.2" textAnchor="middle" fill="var(--selection-text, #ffffff)" fontSize="5.6" fontWeight="700" fontFamily="system-ui, sans-serif">PDF</text>
      </GlassTile>
    );
  }

  if (pack === 'line') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <path d="M9 7C9 5.62 10.12 4.5 11.5 4.5H23.5L31.5 12.5V33C31.5 34.38 30.38 35.5 29 35.5H11.5C10.12 35.5 9 34.38 9 33V7Z" stroke={T.lineInk} strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M23.5 4.5V11C23.5 11.83 24.17 12.5 25 12.5H31.5" stroke={T.lineInk} strokeWidth="1.4" strokeLinejoin="round" />
        <rect x="6.5" y="19.5" width="21" height="9" rx="2.4" fill={T.paper} stroke={T.accent} strokeWidth="1.4" />
        <text x="17" y="26.1" textAnchor="middle" fill={T.accent} fontSize="6.6" fontWeight="700" fontFamily="system-ui, sans-serif" letterSpacing="0.4">PDF</text>
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <path d="M9 7.2C9 5.7 10.2 4.5 11.7 4.5H23.5L32 13V32.8C32 34.3 30.8 35.5 29.3 35.5H11.7C10.2 35.5 9 34.3 9 32.8V7.2Z" fill={T.paper} stroke={T.stroke} strokeWidth="1.35" strokeLinejoin="round" />
      <path d="M23.5 4.5V11C23.5 12.1 24.4 13 25.5 13H32L23.5 4.5Z" fill={T.fillMid} stroke={T.stroke} strokeWidth="1.25" strokeLinejoin="round" />
      <rect x="13" y="13.5" width="10" height="1.6" rx="0.8" fill={T.strokeSoft} />
      <rect x="5.5" y="19.5" width="22.5" height="9.5" rx="2.6" fill={T.accent} />
      <text x="16.8" y="26.4" textAnchor="middle" fill="var(--selection-text, #ffffff)" fontSize="6.8" fontWeight="700" fontFamily="system-ui, sans-serif" letterSpacing="0.5">PDF</text>
    </svg>
  );
}

// =============================================================================
// LINK / WEB BOOKMARK
// =============================================================================

export function LinkIcon({ className, size = 40, pack: packOverride }: IconProps) {
  const pack = useIconPack(packOverride);

  if (pack === 'pixel') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="5" y="2" width="6" height="1" fill={T.stroke} />
        <rect x="5" y="13" width="6" height="1" fill={T.stroke} />
        <rect x="2" y="5" width="1" height="6" fill={T.stroke} />
        <rect x="13" y="5" width="1" height="6" fill={T.stroke} />
        <rect x="3" y="3" width="2" height="1" fill={T.stroke} />
        <rect x="11" y="3" width="2" height="1" fill={T.stroke} />
        <rect x="3" y="4" width="1" height="1" fill={T.stroke} />
        <rect x="12" y="4" width="1" height="1" fill={T.stroke} />
        <rect x="3" y="11" width="1" height="1" fill={T.stroke} />
        <rect x="12" y="11" width="1" height="1" fill={T.stroke} />
        <rect x="3" y="12" width="2" height="1" fill={T.stroke} />
        <rect x="11" y="12" width="2" height="1" fill={T.stroke} />
        <rect x="4" y="4" width="8" height="8" fill={T.fillSoft} />
        <rect x="3" y="7" width="10" height="2" fill={T.accent} opacity="0.55" />
        <rect x="7" y="3" width="2" height="10" fill={T.accent} opacity="0.55" />
      </svg>
    );
  }

  if (pack === 'glass') {
    return (
      <GlassTile size={size} className={className}>
        <circle cx="20" cy="20" r="8.5" fill="currentColor" fillOpacity="0.16" stroke={T.glassGlyph} strokeWidth="1.45" />
        <ellipse cx="20" cy="20" rx="4" ry="8.5" stroke={T.glassGlyph} strokeWidth="1.3" />
        <line x1="11.8" y1="20" x2="28.2" y2="20" stroke={T.glassGlyph} strokeWidth="1.3" />
      </GlassTile>
    );
  }

  if (pack === 'line') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <circle cx="20" cy="20" r="13" stroke={T.lineInk} strokeWidth="1.5" />
        <ellipse cx="20" cy="20" rx="6" ry="13" stroke={T.accent} strokeWidth="1.35" />
        <line x1="7.2" y1="20" x2="32.8" y2="20" stroke={T.lineInk} strokeWidth="1.35" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="13.5" fill={T.fillSoft} stroke={T.stroke} strokeWidth="1.35" />
      <ellipse cx="20" cy="20" rx="6.2" ry="13.5" fill={T.fillMid} fillOpacity="0.5" stroke={T.stroke} strokeWidth="1.25" />
      <path d="M7 20H33" stroke={T.stroke} strokeWidth="1.25" />
      <path d="M9.5 13.8C12.8 15 16.3 15.6 20 15.6C23.7 15.6 27.2 15 30.5 13.8" stroke={T.stroke} strokeWidth="1.1" strokeOpacity="0.6" />
      <path d="M9.5 26.2C12.8 25 16.3 24.4 20 24.4C23.7 24.4 27.2 25 30.5 26.2" stroke={T.stroke} strokeWidth="1.1" strokeOpacity="0.6" />
      <circle cx="27.5" cy="12.5" r="2.2" fill={T.accent} />
    </svg>
  );
}

// =============================================================================
// WIDGET — Minimal Architectural Bento Grid
// =============================================================================

export function WidgetIcon({ className, size = 40, pack: packOverride }: IconProps) {
  const pack = useIconPack(packOverride);

  if (pack === 'pixel') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="2" y="2" width="5" height="5" fill={T.accent} />
        <rect x="9" y="2" width="5" height="5" fill={T.fillMid} />
        <rect x="9" y="2" width="5" height="1" fill={T.stroke} />
        <rect x="9" y="6" width="5" height="1" fill={T.stroke} />
        <rect x="9" y="2" width="1" height="5" fill={T.stroke} />
        <rect x="13" y="2" width="1" height="5" fill={T.stroke} />
        <rect x="2" y="9" width="12" height="5" fill={T.fillSoft} />
        <rect x="2" y="9" width="12" height="1" fill={T.stroke} />
        <rect x="2" y="13" width="12" height="1" fill={T.stroke} />
        <rect x="2" y="9" width="1" height="5" fill={T.stroke} />
        <rect x="13" y="9" width="1" height="5" fill={T.stroke} />
        <rect x="4" y="11" width="5" height="1" fill={T.accent} />
      </svg>
    );
  }

  if (pack === 'glass') {
    return (
      <GlassTile size={size} className={className}>
        <rect x="10.5" y="10.5" width="8" height="8" rx="2.2" fill="currentColor" fillOpacity="0.45" stroke={T.glassGlyph} strokeWidth="1.3" />
        <rect x="21.5" y="10.5" width="8" height="8" rx="2.2" fill="currentColor" fillOpacity="0.16" stroke={T.glassGlyph} strokeWidth="1.3" />
        <rect x="10.5" y="21.5" width="19" height="8" rx="2.2" fill="currentColor" fillOpacity="0.16" stroke={T.glassGlyph} strokeWidth="1.3" />
      </GlassTile>
    );
  }

  if (pack === 'line') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <rect x="6" y="6" width="12" height="12" rx="3" stroke={T.accent} strokeWidth="1.55" />
        <rect x="22" y="6" width="12" height="12" rx="3" stroke={T.lineInk} strokeWidth="1.5" />
        <rect x="6" y="22" width="28" height="12" rx="3" stroke={T.lineInk} strokeWidth="1.5" />
        <line x1="11" y1="28" x2="21" y2="28" stroke={T.accent} strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  // Default: `tinted` — clean Dieter Rams / modular bento tiles
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect x="5.5" y="5.5" width="12.5" height="12.5" rx="3.4" fill={T.accent} fillOpacity="0.82" stroke={T.stroke} strokeWidth="1.25" />
      <circle cx="11.75" cy="11.75" r="2.2" fill={T.paper} opacity="0.9" />
      <rect x="22" y="5.5" width="12.5" height="12.5" rx="3.4" fill={T.fillSoft} stroke={T.stroke} strokeWidth="1.35" />
      <path d="M26 12H30.5M28.25 9.75V14.25" stroke={T.stroke} strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
      <rect x="5.5" y="22" width="29" height="12.5" rx="3.4" fill={T.fillMid} stroke={T.stroke} strokeWidth="1.35" />
      <rect x="10" y="27.2" width="11" height="2.1" rx="1.05" fill={T.accent} opacity="0.88" />
      <circle cx="29" cy="28.25" r="2" fill={T.paper} stroke={T.stroke} strokeWidth="1" />
    </svg>
  );
}

// =============================================================================
// APP WINDOW
// =============================================================================

export function AppIcon({ className, size = 40, pack: packOverride }: IconProps) {
  const pack = useIconPack(packOverride);

  if (pack === 'pixel') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="1" y="2" width="14" height="1" fill={T.stroke} />
        <rect x="1" y="13" width="14" height="1" fill={T.stroke} />
        <rect x="1" y="3" width="1" height="10" fill={T.stroke} />
        <rect x="14" y="3" width="1" height="10" fill={T.stroke} />
        <rect x="2" y="3" width="12" height="2" fill={T.accent} />
        <rect x="2" y="5" width="12" height="8" fill={T.paper} />
        <rect x="4" y="7" width="3" height="4" fill={T.fillMid} />
        <rect x="8" y="7" width="4" height="2" fill={T.fillDeep} />
      </svg>
    );
  }

  if (pack === 'glass') {
    return (
      <GlassTile size={size} className={className}>
        <rect x="10" y="11" width="20" height="18" rx="3" fill="currentColor" fillOpacity="0.16" stroke={T.glassGlyph} strokeWidth="1.45" />
        <line x1="10.5" y1="16" x2="29.5" y2="16" stroke={T.glassGlyph} strokeWidth="1.25" />
        <circle cx="13.5" cy="13.5" r="0.9" fill={T.glassGlyph} />
        <circle cx="16.5" cy="13.5" r="0.9" fill={T.glassGlyph} />
      </GlassTile>
    );
  }

  if (pack === 'line') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <rect x="5" y="7" width="30" height="26" rx="4" stroke={T.lineInk} strokeWidth="1.5" />
        <line x1="5" y1="14" x2="35" y2="14" stroke={T.lineInk} strokeWidth="1.35" />
        <circle cx="9.5" cy="10.5" r="1.1" fill={T.accent} />
        <circle cx="13.2" cy="10.5" r="1.1" fill={T.lineInk} fillOpacity="0.5" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect x="4.5" y="7" width="31" height="26" rx="4.2" fill={T.paper} stroke={T.stroke} strokeWidth="1.35" />
      <path d="M4.5 11.2C4.5 8.88 6.38 7 8.7 7H31.3C33.62 7 35.5 8.88 35.5 11.2V14H4.5V11.2Z" fill={T.fillMid} stroke={T.stroke} strokeWidth="1.35" />
      <circle cx="9.2" cy="10.5" r="1.2" fill={T.accent} />
      <circle cx="13" cy="10.5" r="1.2" fill={T.stroke} opacity="0.5" />
      <rect x="8" y="17.5" width="7.5" height="11.5" rx="1.8" fill={T.fillSoft} />
      <rect x="18" y="17.5" width="14" height="5" rx="1.8" fill={T.fillMid} />
      <rect x="18" y="24.5" width="14" height="4.5" rx="1.8" fill={T.fillSoft} />
    </svg>
  );
}

// =============================================================================
// TRASH (EMPTY & FULL)
// =============================================================================

export function TrashEmptyIcon({ className, size = 40, pack: packOverride }: IconProps) {
  const pack = useIconPack(packOverride);

  if (pack === 'pixel') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="6" y="1" width="4" height="1" fill={T.stroke} />
        <rect x="3" y="3" width="10" height="1" fill={T.stroke} />
        <rect x="4" y="4" width="8" height="10" fill={T.fillSoft} />
        <rect x="4" y="4" width="1" height="10" fill={T.stroke} />
        <rect x="11" y="4" width="1" height="10" fill={T.stroke} />
        <rect x="4" y="14" width="8" height="1" fill={T.stroke} />
        <rect x="6" y="6" width="1" height="6" fill={T.stroke} opacity="0.45" />
        <rect x="9" y="6" width="1" height="6" fill={T.stroke} opacity="0.45" />
      </svg>
    );
  }

  if (pack === 'glass') {
    return (
      <GlassTile size={size} className={className}>
        <path d="M12.5 14H27.5M16.5 14V11.8C16.5 11.1 17.1 10.5 17.8 10.5H22.2C22.9 10.5 23.5 11.1 23.5 11.8V14" stroke={T.glassGlyph} strokeWidth="1.45" strokeLinecap="round" />
        <path d="M14 14L15.2 27.5C15.3 28.6 16.2 29.5 17.3 29.5H22.7C23.8 29.5 24.7 28.6 24.8 27.5L26 14" fill="currentColor" fillOpacity="0.16" stroke={T.glassGlyph} strokeWidth="1.45" strokeLinejoin="round" />
      </GlassTile>
    );
  }

  if (pack === 'line') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <path d="M8.5 11.5H31.5" stroke={T.lineInk} strokeWidth="1.5" strokeLinecap="round" />
        <path d="M15.5 11.5V8.5C15.5 7.4 16.4 6.5 17.5 6.5H22.5C23.6 6.5 24.5 7.4 24.5 8.5V11.5" stroke={T.lineInk} strokeWidth="1.5" strokeLinecap="round" />
        <path d="M11 11.5L12.7 32C12.85 33.7 14.3 35 16 35H24C25.7 35 27.15 33.7 27.3 32L29 11.5" stroke={T.lineInk} strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M17 16.5V29.5M23 16.5V29.5" stroke={T.lineInk} strokeWidth="1.35" strokeLinecap="round" strokeOpacity="0.5" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <path d="M15.5 11V8.5C15.5 7.4 16.4 6.5 17.5 6.5H22.5C23.6 6.5 24.5 7.4 24.5 8.5V11" stroke={T.stroke} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M10.5 11.5H29.5L27.5 32.2C27.35 33.8 26 35 24.4 35H15.6C14 35 12.65 33.8 12.5 32.2L10.5 11.5Z" fill={T.fillSoft} stroke={T.stroke} strokeWidth="1.35" strokeLinejoin="round" />
      <rect x="8.5" y="9.5" width="23" height="3.2" rx="1.6" fill={T.fillMid} stroke={T.stroke} strokeWidth="1.3" />
      <path d="M16.2 17L17 30.2M20 17V30.2M23.8 17L23 30.2" stroke={T.stroke} strokeWidth="1.25" strokeLinecap="round" strokeOpacity="0.45" />
    </svg>
  );
}

export function TrashFullIcon({ className, size = 40, pack: packOverride }: IconProps) {
  const pack = useIconPack(packOverride);

  if (pack === 'pixel') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="5" y="1" width="3" height="3" fill={T.paper} />
        <rect x="8" y="2" width="3" height="2" fill={T.accent} />
        <rect x="3" y="4" width="10" height="1" fill={T.stroke} />
        <rect x="4" y="5" width="8" height="9" fill={T.fillMid} />
        <rect x="4" y="5" width="1" height="9" fill={T.stroke} />
        <rect x="11" y="5" width="1" height="9" fill={T.stroke} />
        <rect x="4" y="14" width="8" height="1" fill={T.stroke} />
        <rect x="6" y="7" width="1" height="5" fill={T.stroke} opacity="0.45" />
        <rect x="9" y="7" width="1" height="5" fill={T.stroke} opacity="0.45" />
      </svg>
    );
  }

  if (pack === 'glass') {
    return (
      <GlassTile size={size} className={className}>
        <path d="M15.5 14L17 9.5L22.5 11L21 14" fill="currentColor" fillOpacity="0.5" stroke={T.glassGlyph} strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M13.5 14H26.5L25.2 27.5C25.1 28.6 24.2 29.5 23.1 29.5H16.9C15.8 29.5 14.9 28.6 14.8 27.5L13.5 14Z" fill="currentColor" fillOpacity="0.22" stroke={T.glassGlyph} strokeWidth="1.45" strokeLinejoin="round" />
      </GlassTile>
    );
  }

  if (pack === 'line') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <path d="M13.5 12L15.5 6.5L22 8.5L20.5 12" stroke={T.accent} strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M21 12L23.5 7.5L28 10L26.5 12" stroke={T.lineInk} strokeWidth="1.3" strokeLinejoin="round" strokeOpacity="0.7" />
        <path d="M9 12.5H31" stroke={T.lineInk} strokeWidth="1.5" strokeLinecap="round" />
        <path d="M11 12.5L12.7 32C12.85 33.7 14.3 35 16 35H24C25.7 35 27.15 33.7 27.3 32L29 12.5" stroke={T.lineInk} strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M17 17.5V29.5M23 17.5V29.5" stroke={T.lineInk} strokeWidth="1.35" strokeLinecap="round" strokeOpacity="0.5" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <path d="M13 12.5L15.5 6L22.5 8.2L20.5 12.5Z" fill={T.paper} stroke={T.stroke} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M20.5 12.5L24 7L29 10.2L27 12.5Z" fill={T.accent} fillOpacity="0.7" stroke={T.stroke} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M10.5 12.5H29.5L27.5 32.2C27.35 33.8 26 35 24.4 35H15.6C14 35 12.65 33.8 12.5 32.2L10.5 12.5Z" fill={T.fillMid} stroke={T.stroke} strokeWidth="1.35" strokeLinejoin="round" />
      <path d="M16.2 17.5L17 30.2M20 17.5V30.2M23.8 17.5L23 30.2" stroke={T.stroke} strokeWidth="1.25" strokeLinecap="round" strokeOpacity="0.45" />
    </svg>
  );
}

// =============================================================================
// ASSISTANT / TERMINAL
// =============================================================================

export function AssistantIcon({ className, size = 40, pack: packOverride }: IconProps) {
  const pack = useIconPack(packOverride);

  if (pack === 'pixel') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges" className={className} aria-hidden="true">
        <rect x="2" y="2" width="12" height="1" fill={T.stroke} />
        <rect x="2" y="10" width="12" height="1" fill={T.stroke} />
        <rect x="2" y="3" width="1" height="7" fill={T.stroke} />
        <rect x="13" y="3" width="1" height="7" fill={T.stroke} />
        <rect x="3" y="3" width="10" height="7" fill={T.fillMid} />
        <rect x="5" y="5" width="1" height="1" fill={T.accent} />
        <rect x="6" y="6" width="1" height="1" fill={T.accent} />
        <rect x="5" y="7" width="1" height="1" fill={T.accent} />
        <rect x="8" y="7" width="3" height="1" fill={T.accent} />
        <rect x="6" y="11" width="4" height="2" fill={T.stroke} />
        <rect x="4" y="13" width="8" height="1" fill={T.stroke} />
      </svg>
    );
  }

  if (pack === 'glass') {
    return (
      <GlassTile size={size} className={className}>
        <path d="M13 16L17.5 20L13 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="20.5" y1="24" x2="27" y2="24" stroke={T.glassGlyph} strokeWidth="1.8" strokeLinecap="round" />
      </GlassTile>
    );
  }

  if (pack === 'line') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
        <rect x="5" y="7" width="30" height="23" rx="4" stroke={T.lineInk} strokeWidth="1.5" />
        <path d="M12.5 15L16.5 18.5L12.5 22" stroke={T.accent} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="19.5" y1="22" x2="26.5" y2="22" stroke={T.lineInk} strokeWidth="1.5" strokeLinecap="round" />
        <line x1="14" y1="34" x2="26" y2="34" stroke={T.lineInk} strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect x="5" y="6.5" width="30" height="23.5" rx="4.2" fill={T.fillSoft} stroke={T.stroke} strokeWidth="1.35" />
      <rect x="8.2" y="9.8" width="23.6" height="16.8" rx="2.2" fill={T.fillMid} />
      <path d="M12.5 15L16.5 18.2L12.5 21.4" stroke={T.accent} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="19.5" y1="21.4" x2="26" y2="21.4" stroke={T.stroke} strokeWidth="1.65" strokeLinecap="round" />
      <line x1="14" y1="33.8" x2="26" y2="33.8" stroke={T.stroke} strokeWidth="1.6" strokeLinecap="round" />
      <line x1="20" y1="30" x2="20" y2="33.8" stroke={T.stroke} strokeWidth="1.6" />
    </svg>
  );
}
