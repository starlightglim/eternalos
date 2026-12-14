/**
 * Clean 16x16 monochrome SVG icons for mobile board controls, Modules palette,
 * floating feature menu, and Desktop Mobile Layout Studio (zero OS emojis).
 */

interface IconProps {
  size?: number;
  className?: string;
}

const baseProps = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className,
  'aria-hidden': true as const,
});

export function IconFolder({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M2 4.5a1 1 0 0 1 1-1h3.2l1.3 1.5H13a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-7.5Z" />
    </svg>
  );
}

export function IconBazaar({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M2.5 6.5h11l-.8-3.5H3.3l-.8 3.5Z" />
      <path d="M3.5 6.5V13h9V6.5" />
      <path d="M6.5 13V9.5h3V13" />
    </svg>
  );
}

export function IconChat({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M2.5 3.5h11a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H6.5L3 14v-2.5h-.5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

export function IconSticker({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M8 2.2 9.4 6l3.8.5-2.8 2.6.7 3.8L8 11l-3.1 1.9.7-3.8-2.8-2.6L6.6 6 8 2.2Z" />
    </svg>
  );
}

export function IconAi({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M8 2v2.2M8 11.8V14M2 8h2.2M11.8 8H14M4 4l1.5 1.5M10.5 10.5 12 12M12 4l-1.5 1.5M5.5 10.5 4 12" />
      <circle cx="8" cy="8" r="2" />
    </svg>
  );
}

export function IconProfile({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <circle cx="8" cy="5.5" r="2.5" />
      <path d="M3 13.5c.8-2.4 2.7-3.5 5-3.5s4.2 1.1 5 3.5" />
    </svg>
  );
}

export function IconMusic({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M6 11.5V4l7-1.5V10" />
      <circle cx="4.5" cy="11.5" r="1.5" />
      <circle cx="11.5" cy="10" r="1.5" />
    </svg>
  );
}

export function IconStatus({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="2.5" y="3" width="11" height="10" rx="2" />
      <path d="M5 6.5h6M5 9.5h4" />
    </svg>
  );
}

export function IconNote({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M3 2.5h10v8L10 13.5H3v-11Z" />
      <path d="M10 13.5v-3h3" />
    </svg>
  );
}

export function IconLink({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M6.5 9.5 9.5 6.5" />
      <path d="M5.5 7 3.8 8.7a2.5 2.5 0 0 0 3.5 3.5L9 10.5" />
      <path d="M10.5 9 12.2 7.3a2.5 2.5 0 0 0-3.5-3.5L7 5.5" />
    </svg>
  );
}

export function IconTree({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M8 2.2 4.5 7h2L3.5 11h9L9.5 7h2L8 2.2Z" />
      <path d="M8 11v2.8" />
    </svg>
  );
}

export function IconGuestbook({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M3 3h4.2c1 0 1.8.8 1.8 1.8V13c0-.7-.8-1.2-1.8-1.2H3V3Z" />
      <path d="M13 3H8.8C7.8 3 7 3.8 7 4.8V13c0-.7.8-1.2 1.8-1.2H13V3Z" />
    </svg>
  );
}

export function IconEdit({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M10.8 2.7 13.3 5.2 5.7 12.8 2.5 13.5l.7-3.2 7.6-7.6Z" />
    </svg>
  );
}

export function IconEye({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M1.8 8s2.4-4 6.2-4 6.2 4 6.2 4-2.4 4-6.2 4-6.2-4-6.2-4Z" />
      <circle cx="8" cy="8" r="1.7" />
    </svg>
  );
}

export function IconMore({ size = 15, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
      <circle cx="3.5" cy="8" r="1.4" />
      <circle cx="8" cy="8" r="1.4" />
      <circle cx="12.5" cy="8" r="1.4" />
    </svg>
  );
}

export function IconHeading({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M3 4V3h10v1" />
      <path d="M8 3v10" />
      <path d="M5.5 13h5" />
    </svg>
  );
}

export function IconEmbed({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="2" y="3" width="12" height="10" rx="2" />
      <path d="M6.7 6v4l3.6-2-3.6-2Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconUndo({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M5.5 4 2.5 7l3 3" />
      <path d="M3 7h6.5a3.5 3.5 0 0 1 0 7H7" />
    </svg>
  );
}

export function IconCopy({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
      <path d="M10.5 5.5V3.8A1.3 1.3 0 0 0 9.2 2.5H3.8A1.3 1.3 0 0 0 2.5 3.8v5.4a1.3 1.3 0 0 0 1.3 1.3h1.7" />
    </svg>
  );
}

export function IconTrash({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M2.8 4.5h10.4" />
      <path d="M6 4.5V3h4v1.5" />
      <path d="M4.2 4.5l.6 8.2a1 1 0 0 0 1 .8h4.4a1 1 0 0 0 1-.8l.6-8.2" />
    </svg>
  );
}

export function IconSliders({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M2.5 4.5h11M2.5 11.5h11" />
      <circle cx="6" cy="4.5" r="1.5" fill="currentColor" />
      <circle cx="10.5" cy="11.5" r="1.5" fill="currentColor" />
    </svg>
  );
}

export function IconShareCard({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <rect x="4" y="2" width="8" height="12" rx="1.6" />
      <path d="M6.5 9.5h3M6.5 11.5h2" />
      <path d="M8 4.2v2.4M6.8 5.4h2.4" />
    </svg>
  );
}

export function IconShuffle({ size = 15, className }: IconProps) {
  return (
    <svg {...baseProps(size, className)}>
      <path d="M2.5 4.5h2.3c1.6 0 2.5 1.3 3.4 3.5.9 2.2 1.8 3.5 3.4 3.5h1.9" />
      <path d="M2.5 11.5h2.3c1.6 0 2.5-1.3 3.4-3.5.9-2.2 1.8-3.5 3.4-3.5h1.9" />
      <path d="M11.8 2.8 13.5 4.5 11.8 6.2" />
      <path d="M11.8 9.8 13.5 11.5 11.8 13.2" />
    </svg>
  );
}
