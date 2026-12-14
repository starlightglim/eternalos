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
