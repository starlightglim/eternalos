/**
 * EternalLogoMark — Crisp theme-adaptive SVG emblem for the top-left Menu Bar
 * (replaces the old fallback text characters that rendered as missing glyphs).
 */

export function EternalLogoMark({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Classic retro diamond-sparkle + window emblem */}
      <rect
        x="1.5"
        y="2"
        width="13"
        height="12"
        rx="2.2"
        stroke="currentColor"
        strokeWidth="1.4"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <line x1="2" y1="5.2" x2="14" y2="5.2" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="3.8" cy="3.6" r="0.7" fill="currentColor" />
      <circle cx="5.8" cy="3.6" r="0.7" fill="currentColor" />
      <path
        d="M8 6.8L8.95 8.85L11 9.8L8.95 10.75L8 12.8L7.05 10.75L5 9.8L7.05 8.85L8 6.8Z"
        fill="currentColor"
      />
    </svg>
  );
}
