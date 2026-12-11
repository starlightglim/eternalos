/**
 * 12 handcrafted glossy enamel-style holiday trinket SVGs for the Holiday Tree.
 */

import { useId } from 'react';
import type { HolidayTrinketKind } from '../../types';

export function HolidayTrinketSvg({
  kind,
  size = 28,
}: {
  kind: HolidayTrinketKind;
  size?: number;
}) {
  const uid = useId().replace(/:/g, '');

  switch (kind) {
    case 'star':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-s`} cx="38%" cy="32%" r="65%">
              <stop offset="0%" stopColor="#fff9db" />
              <stop offset="45%" stopColor="#ffd43b" />
              <stop offset="100%" stopColor="#e67700" />
            </radialGradient>
          </defs>
          <path
            d="M18 3.5l4.2 8.7 9.5 1.2-7 6.6 1.8 9.4L18 24.8l-8.5 4.6 1.8-9.4-7-6.6 9.5-1.2L18 3.5z"
            fill={`url(#${uid}-s)`}
            stroke="#8f4f00"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="15.2" cy="14.5" r="2.2" fill="#ffffff" opacity="0.72" />
        </svg>
      );

    case 'bauble-red':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-r`} cx="34%" cy="30%" r="68%">
              <stop offset="0%" stopColor="#ff8fa3" />
              <stop offset="38%" stopColor="#e11d48" />
              <stop offset="100%" stopColor="#881337" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="5.2" r="2" fill="none" stroke="#eab308" strokeWidth="1.5" />
          <rect x="14.5" y="6.2" width="7" height="4" rx="1.2" fill="#facc15" stroke="#854d0e" strokeWidth="1.2" />
          <circle cx="18" cy="20.5" r="11" fill={`url(#${uid}-r)`} stroke="#6b0f2a" strokeWidth="1.5" />
          <path d="M9.5 20.5c3.2 2.6 13.8 2.6 17 0" fill="none" stroke="#fde047" strokeWidth="1.8" strokeLinecap="round" opacity="0.92" />
          <circle cx="13.5" cy="15.5" r="2.7" fill="#ffffff" opacity="0.58" />
          <circle cx="15.8" cy="13.2" r="1.1" fill="#ffffff" opacity="0.75" />
        </svg>
      );

    case 'bauble-gold':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-g`} cx="35%" cy="30%" r="68%">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="40%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#b45309" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="5.2" r="2" fill="none" stroke="#d97706" strokeWidth="1.5" />
          <rect x="14.5" y="6.2" width="7" height="4" rx="1.2" fill="#f59e0b" stroke="#78350f" strokeWidth="1.2" />
          <circle cx="18" cy="20.5" r="11" fill={`url(#${uid}-g)`} stroke="#78350f" strokeWidth="1.5" />
          <path d="M10.5 23l3.7-3.5 3.8 3.5 3.8-3.5 3.7 3.5" fill="none" stroke="#fffbeb" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="13.5" cy="15.5" r="2.6" fill="#ffffff" opacity="0.7" />
        </svg>
      );

    case 'bauble-blue':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-b`} cx="35%" cy="30%" r="68%">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="40%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0369a1" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="5.2" r="2" fill="none" stroke="#94a3b8" strokeWidth="1.5" />
          <rect x="14.5" y="6.2" width="7" height="4" rx="1.2" fill="#e2e8f0" stroke="#475569" strokeWidth="1.2" />
          <circle cx="18" cy="20.5" r="11" fill={`url(#${uid}-b)`} stroke="#075985" strokeWidth="1.5" />
          <g stroke="#ffffff" strokeWidth="1.35" strokeLinecap="round" opacity="0.9">
            <line x1="18" y1="15" x2="18" y2="26" />
            <line x1="12.5" y1="20.5" x2="23.5" y2="20.5" />
            <line x1="14.2" y1="16.7" x2="21.8" y2="24.3" />
            <line x1="21.8" y1="16.7" x2="14.2" y2="24.3" />
          </g>
          <circle cx="13.5" cy="15" r="2.2" fill="#ffffff" opacity="0.65" />
        </svg>
      );

    case 'candy-cane':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
          <path
            d="M11.5 14a6.5 6.5 0 0 1 13 0v14.5a3 3 0 0 1-6 0V14a.5.5 0 0 0-1 0v1.8a3 3 0 0 1-6 0V14z"
            fill="#fff5f5"
            stroke="#991b1b"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M18.5 10.5l5.5 3.6M18.5 16.5l5.5 3.6M18.5 22.5l5.5 3.6M12.5 11.5l4.2-2.2" stroke="#ef4444" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );

    case 'bell':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-bl`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <circle cx="18" cy="28" r="3" fill="#d97706" stroke="#78350f" strokeWidth="1.4" />
          <path
            d="M18 6c-5.6 0-9 4.4-9 10v6.5L6.5 26h23L27 22.5V16c0-5.6-3.4-10-9-10z"
            fill={`url(#${uid}-bl)`}
            stroke="#78350f"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M13 12c0-2 1.8-3.2 3.8-3.2" fill="none" stroke="#fffbeb" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
          <path d="M12.5 8.2L9.5 6M23.5 8.2L26.5 6" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="18" cy="6.2" r="2.2" fill="#ef4444" stroke="#991b1b" strokeWidth="1" />
        </svg>
      );

    case 'gift':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
          <rect x="7" y="14" width="22" height="16.5" rx="2.5" fill="#f43f5e" stroke="#881337" strokeWidth="1.5" />
          <rect x="5.5" y="10.2" width="25" height="5.5" rx="2" fill="#fb7185" stroke="#881337" strokeWidth="1.5" />
          <rect x="15.8" y="10.2" width="4.4" height="20.3" fill="#fde047" />
          <path d="M18 10.2c-3.6-5-8.5-3.4-7 0h7zm0 0c3.6-5 8.5-3.4 7 0h-7z" fill="#fde047" stroke="#a16207" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );

    case 'snowflake':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
          <g stroke="#38bdf8" strokeWidth="3.6" strokeLinecap="round" opacity="0.45">
            <line x1="18" y1="5" x2="18" y2="31" />
            <line x1="5" y1="18" x2="31" y2="18" />
            <line x1="8.8" y1="8.8" x2="27.2" y2="27.2" />
            <line x1="27.2" y1="8.8" x2="8.8" y2="27.2" />
          </g>
          <g stroke="#f0f9ff" strokeWidth="2" strokeLinecap="round">
            <line x1="18" y1="5" x2="18" y2="31" />
            <line x1="5" y1="18" x2="31" y2="18" />
            <line x1="8.8" y1="8.8" x2="27.2" y2="27.2" />
            <line x1="27.2" y1="8.8" x2="8.8" y2="27.2" />
          </g>
          <circle cx="18" cy="18" r="3.4" fill="#ffffff" stroke="#0284c7" strokeWidth="1.4" />
        </svg>
      );

    case 'bow':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
          <path d="M15.5 18.5l-5 12 5-2.6 2.5-8M20.5 18.5l5 12-5-2.6-2.5-8" fill="#e11d48" stroke="#881337" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M18 16.5L6.5 8.5c-2.6 4.8-1.2 11.5 2.6 12.6L18 16.5z" fill="#f43f5e" stroke="#881337" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M18 16.5l11.5-8c2.6 4.8 1.2 11.5-2.6 12.6L18 16.5z" fill="#f43f5e" stroke="#881337" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="18" cy="16.5" r="3.6" fill="#fda4af" stroke="#881337" strokeWidth="1.5" />
        </svg>
      );

    case 'cat':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
          <path d="M8.5 17.5l1.4-7 5.5 3.8h5.2L26 10.5l1.5 7a10.2 9.4 0 1 1-19 0z" fill="#fffdf9" stroke="#334155" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M11 12.5L18 4.2l7 8.3H11z" fill="#ef4444" stroke="#991b1b" strokeWidth="1.3" strokeLinejoin="round" />
          <circle cx="18" cy="4.2" r="2.4" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
          <rect x="10" y="11.2" width="16" height="3.2" rx="1.6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
          <circle cx="14.2" cy="20.5" r="1.5" fill="#1e293b" />
          <circle cx="21.8" cy="20.5" r="1.5" fill="#1e293b" />
          <ellipse cx="11.5" cy="22.8" rx="1.8" ry="1.1" fill="#fda4af" opacity="0.8" />
          <ellipse cx="24.5" cy="22.8" rx="1.8" ry="1.1" fill="#fda4af" opacity="0.8" />
          <path d="M15.8 23.2q1.1 1.4 2.2 0q1.1 1.4 2.2 0" fill="none" stroke="#e11d48" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );

    case 'gingerbread':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
          <circle cx="18" cy="10.8" r="5.6" fill="#d97706" stroke="#78350f" strokeWidth="1.5" />
          <path
            d="M8.5 17.5h19a2.4 2.4 0 0 1 0 4.8h-3.4l2.4 8a2.3 2.3 0 0 1-4.3 1.2L18 25.8l-4.2 5.7a2.3 2.3 0 0 1-4.3-1.2l2.4-8H8.5a2.4 2.4 0 0 1 0-4.8z"
            fill="#d97706"
            stroke="#78350f"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="15.8" cy="9.8" r="1.1" fill="#ffffff" />
          <circle cx="20.2" cy="9.8" r="1.1" fill="#ffffff" />
          <path d="M15.8 13q2.2 1.6 4.4 0" fill="none" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="18" cy="19.5" r="1.5" fill="#ef4444" />
          <circle cx="18" cy="23.2" r="1.5" fill="#22c55e" />
        </svg>
      );

    case 'stocking':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
          <path
            d="M13.5 9.5h11v12.5c0 4.5-3.4 8-8.5 8h-3.8a4.5 4.5 0 0 1 0-9h1.3V9.5z"
            fill="#ef4444"
            stroke="#7f1d1d"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <rect x="11.5" y="5.5" width="15" height="5.2" rx="2.4" fill="#fffdf9" stroke="#94a3b8" strokeWidth="1.3" />
          <path d="M13.5 15h11" stroke="#fde047" strokeWidth="1.8" strokeDasharray="2 2.5" strokeLinecap="round" />
          <circle cx="11.8" cy="25.5" r="2.5" fill="#fef08a" opacity="0.9" />
        </svg>
      );
  }
}
