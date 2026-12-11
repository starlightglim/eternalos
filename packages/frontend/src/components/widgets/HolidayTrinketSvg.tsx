/**
 * 12 handcrafted retro-crisp SVG trinkets for the Holiday Tree widget.
 */

import type { HolidayTrinketKind } from '../../types';

export function HolidayTrinketSvg({
  kind,
  size = 28,
}: {
  kind: HolidayTrinketKind;
  size?: number;
}) {
  switch (kind) {
    case 'star':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
          <path
            d="M16 3l3.6 7.8 8.4 1-6.2 5.8 1.6 8.4L16 21.8 8.6 26l1.6-8.4L4 11.8l8.4-1L16 3z"
            fill="#ffd54f"
            stroke="#9a6700"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="14" cy="13" r="2" fill="#fff8d6" opacity="0.9" />
        </svg>
      );

    case 'bauble-red':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
          <rect x="13" y="4" width="6" height="4" rx="1" fill="#eab308" stroke="#713f12" strokeWidth="1.2" />
          <circle cx="16" cy="18" r="10" fill="#e11d48" stroke="#881337" strokeWidth="1.6" />
          <path d="M9 17c2.5 2 11.5 2 14 0" fill="none" stroke="#fde047" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="12.5" cy="13.5" r="2.3" fill="#ffffff" opacity="0.55" />
        </svg>
      );

    case 'bauble-gold':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
          <rect x="13" y="4" width="6" height="4" rx="1" fill="#d97706" stroke="#78350f" strokeWidth="1.2" />
          <circle cx="16" cy="18" r="10" fill="#facc15" stroke="#92400e" strokeWidth="1.6" />
          <path d="M10 21l3-3 3 3 3-3 3 3" fill="none" stroke="#fffbeb" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="12.5" cy="13.5" r="2.3" fill="#ffffff" opacity="0.65" />
        </svg>
      );

    case 'bauble-blue':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
          <rect x="13" y="4" width="6" height="4" rx="1" fill="#e2e8f0" stroke="#475569" strokeWidth="1.2" />
          <circle cx="16" cy="18" r="10" fill="#38bdf8" stroke="#0369a1" strokeWidth="1.6" />
          <path d="M16 13v10M11 18h10M12.5 14.5l7 7M19.5 14.5l-7 7" stroke="#e0f2fe" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="12" cy="13" r="2" fill="#ffffff" opacity="0.6" />
        </svg>
      );

    case 'candy-cane':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
          <path
            d="M11 13a5.5 5.5 0 0 1 11 0v13a2.5 2.5 0 0 1-5 0V13a.5.5 0 0 0-1 0v1.5a2.5 2.5 0 0 1-5 0V13z"
            fill="#ffffff"
            stroke="#991b1b"
            strokeWidth="1.6"
          />
          <path d="M17.5 10l4 3M17 15l5 3M17 20l5 3" stroke="#ef4444" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'bell':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
          <path
            d="M16 5c-5 0-8 4-8 9v6l-2 3h20l-2-3v-6c0-5-3-9-8-9z"
            fill="#fbbf24"
            stroke="#92400e"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="25" r="2.6" fill="#d97706" stroke="#78350f" strokeWidth="1.2" />
          <path d="M12 10c0-1.5 1.5-2.5 3-2.5" fill="none" stroke="#fef3c7" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'gift':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
          <rect x="6" y="12" width="20" height="15" rx="2" fill="#ec4899" stroke="#831843" strokeWidth="1.5" />
          <rect x="5" y="9" width="22" height="5" rx="1.5" fill="#f472b6" stroke="#831843" strokeWidth="1.5" />
          <rect x="14" y="9" width="4" height="18" fill="#fde047" />
          <path d="M16 9c-3-4-7-3-6 0h6zm0 0c3-4 7-3 6 0h-6z" fill="#fde047" stroke="#a16207" strokeWidth="1.2" />
        </svg>
      );

    case 'snowflake':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
          <g stroke="#bae6fd" strokeWidth="2" strokeLinecap="round">
            <line x1="16" y1="4" x2="16" y2="28" />
            <line x1="4" y1="16" x2="28" y2="16" />
            <line x1="7.5" y1="7.5" x2="24.5" y2="24.5" />
            <line x1="24.5" y1="7.5" x2="7.5" y2="24.5" />
          </g>
          <circle cx="16" cy="16" r="3" fill="#ffffff" stroke="#38bdf8" strokeWidth="1.2" />
        </svg>
      );

    case 'bow':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
          <path d="M16 15L6 8c-2 4-1 10 2 11l8-4z" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M16 15l10-7c2 4 1 10-2 11l-8-4z" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M14 17l-4 10 4-2 2-7M18 17l4 10-4-2-2-7" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="16" cy="15" r="3" fill="#fca5a5" stroke="#7f1d1d" strokeWidth="1.4" />
        </svg>
      );

    case 'cat':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
          <path d="M8 15l1-6 5 3.5h4L23 9l1 6a9 8.5 0 1 1-16 0z" fill="#ffffff" stroke="#334155" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M10 11l6-7 6 7H10z" fill="#ef4444" stroke="#991b1b" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="16" cy="4" r="2" fill="#ffffff" />
          <rect x="9.5" y="10" width="13" height="2.6" rx="1.3" fill="#ffffff" />
          <circle cx="13" cy="18" r="1.4" fill="#1e293b" />
          <circle cx="19" cy="18" r="1.4" fill="#1e293b" />
          <path d="M14.5 21q1.5 1.4 3 0" fill="none" stroke="#f43f5e" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );

    case 'gingerbread':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="16" cy="10" r="5" fill="#b45309" stroke="#78350f" strokeWidth="1.5" />
          <path
            d="M8 16h16a2 2 0 0 1 0 4h-3l2 7a2 2 0 0 1-3.8 1L16 23l-3.2 5A2 2 0 0 1 9 27l2-7H8a2 2 0 0 1 0-4z"
            fill="#b45309"
            stroke="#78350f"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="14.2" cy="9.2" r="1" fill="#ffffff" />
          <circle cx="17.8" cy="9.2" r="1" fill="#ffffff" />
          <circle cx="16" cy="17.5" r="1.3" fill="#ef4444" />
          <circle cx="16" cy="21" r="1.3" fill="#22c55e" />
        </svg>
      );

    case 'stocking':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
          <path
            d="M12 8h10v11c0 4-3 7-7.5 7H11a4 4 0 0 1 0-8h1V8z"
            fill="#dc2626"
            stroke="#7f1d1d"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <rect x="10.5" y="5" width="13" height="4.5" rx="2" fill="#ffffff" stroke="#94a3b8" strokeWidth="1.2" />
          <circle cx="10.5" cy="22" r="2.2" fill="#fef08a" opacity="0.85" />
        </svg>
      );
  }
}
