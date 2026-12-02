/**
 * WindowStyleMenu — Sleek right-click popover on any window title bar
 * letting owners style individual windows for scrapbook/collage rooms
 * (Frame override, Corner Sticker override, Tilt, Public visibility).
 */

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { WindowFrameOverride, WindowStyleOverride } from '../../types';
import { BUILTIN_STICKERS } from '../../utils/decorativeFrames';
import { useWindowStore } from '../../stores/windowStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { openAppearance } from '../../utils/openAppearance';

const FRAME_CHOICES: Array<{ id: WindowFrameOverride; label: string }> = [
  { id: 'default', label: 'Match Theme' },
  { id: 'frameless', label: 'Borderless Collage' },
  { id: 'polaroid', label: 'Polaroid Card' },
  { id: 'hearts', label: 'Pixel Hearts' },
  { id: 'bows', label: 'Ribbons & Bows' },
  { id: 'stars', label: 'Stars' },
  { id: 'lace', label: 'Scallop Lace' },
  { id: 'checker', label: 'Checkerboard' },
  { id: 'sparkles', label: 'Sparkles' },
];

const TILT_CHOICES: Array<{ value: number; label: string }> = [
  { value: -3, label: '-3°' },
  { value: -1.5, label: '-1.5°' },
  { value: 0, label: '0°' },
  { value: 1.5, label: '+1.5°' },
  { value: 3, label: '+3°' },
];

interface WindowStyleMenuProps {
  windowId: string;
  contentId?: string;
  position: { x: number; y: number };
  styleOverride?: WindowStyleOverride;
  onClose: () => void;
}

export function WindowStyleMenu({
  windowId,
  contentId,
  position,
  styleOverride,
  onClose,
}: WindowStyleMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const setWindowStyleOverride = useWindowStore((s) => s.setWindowStyleOverride);
  const item = useDesktopStore((s) => (contentId ? s.items.find((i) => i.id === contentId) : undefined));
  const updateItem = useDesktopStore((s) => s.updateItem);

  const activeFrame = styleOverride?.frame ?? 'default';
  const activeSticker = styleOverride?.sticker ?? 'default';
  const activeTilt = styleOverride?.tilt ?? 0;

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const left = Math.max(8, Math.min(position.x, window.innerWidth - 266));
  const top = Math.max(28, Math.min(position.y, window.innerHeight - 360));

  const pillStyle = (active: boolean): React.CSSProperties => ({
    padding: '3px 7px',
    borderRadius: 999,
    border: `1px solid ${active ? 'var(--accent, #3b82f6)' : 'color-mix(in srgb, var(--control-border, #888) 45%, transparent)'}`,
    background: active
      ? 'var(--accent, #3b82f6)'
      : 'color-mix(in srgb, var(--surface-chrome, #e5e7eb) 45%, var(--surface, #fff))',
    color: active ? 'var(--selection-text, #fff)' : 'var(--window-text-color, var(--text, #111))',
    fontSize: 10.5,
    fontWeight: active ? 600 : 500,
    cursor: 'pointer',
    fontFamily: "'Inter', -apple-system, sans-serif",
  });

  return createPortal(
    <div
      ref={menuRef}
      data-theme-immune
      role="dialog"
      aria-label="Window style options"
      style={{
        position: 'fixed',
        left,
        top,
        width: 256,
        zIndex: 10050,
        padding: 10,
        borderRadius: 10,
        background: 'var(--surface, var(--window-bg, #ffffff))',
        color: 'var(--window-text-color, var(--text, #111111))',
        border: '1px solid color-mix(in srgb, var(--control-border, #666) 55%, transparent)',
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.32)',
        fontFamily: "'Inter', -apple-system, sans-serif",
        display: 'flex',
        flexDirection: 'column',
        gap: 9,
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 11.5, fontWeight: 700 }}>This Window Style</span>
        {styleOverride && (
          <button
            type="button"
            style={{ ...pillStyle(false), fontSize: 10, padding: '2px 6px' }}
            onClick={() => setWindowStyleOverride(windowId, null)}
          >
            Reset
          </button>
        )}
      </div>

      {/* Frame override */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <span style={{ fontSize: 10, fontWeight: 600, opacity: 0.72 }}>Window Frame</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {FRAME_CHOICES.map((f) => (
            <button
              key={f.id}
              type="button"
              style={pillStyle(activeFrame === f.id)}
              onClick={() => setWindowStyleOverride(windowId, { frame: f.id })}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Corner Sticker override */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <span style={{ fontSize: 10, fontWeight: 600, opacity: 0.72 }}>Corner Sticker</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          <button
            type="button"
            style={pillStyle(activeSticker === 'default')}
            onClick={() => setWindowStyleOverride(windowId, { sticker: 'default' })}
          >
            Theme
          </button>
          <button
            type="button"
            style={pillStyle(activeSticker === 'none')}
            onClick={() => setWindowStyleOverride(windowId, { sticker: 'none' })}
          >
            None
          </button>
          {BUILTIN_STICKERS.slice(0, 6).map((s) => (
            <button
              key={s.id}
              type="button"
              style={pillStyle(activeSticker === s.id)}
              onClick={() => setWindowStyleOverride(windowId, { sticker: s.id })}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrapbook tilt */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <span style={{ fontSize: 10, fontWeight: 600, opacity: 0.72 }}>Scrapbook Tilt</span>
        <div style={{ display: 'flex', gap: 4 }}>
          {TILT_CHOICES.map((t) => (
            <button
              key={t.label}
              type="button"
              style={{ ...pillStyle(activeTilt === t.value), flex: 1, textAlign: 'center' }}
              onClick={() => setWindowStyleOverride(windowId, { tilt: t.value })}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Public visitor pinning toggle */}
      {item && (
        <div
          style={{
            paddingTop: 7,
            borderTop: '1px solid color-mix(in srgb, var(--control-border, #888) 35%, transparent)',
            display: 'flex',
            flexDirection: 'column',
            gap: 5,
          }}
        >
          <button
            type="button"
            style={{
              ...pillStyle(Boolean(item.isPublic)),
              width: '100%',
              padding: '5px 8px',
              textAlign: 'center',
            }}
            onClick={() => {
              updateItem(item.id, { isPublic: !item.isPublic });
            }}
          >
            {item.isPublic
              ? '✓ Public — Shown Open on /@username'
              : 'Make Public (Show Open to Visitors)'}
          </button>
        </div>
      )}

      <button
        type="button"
        style={{
          ...pillStyle(false),
          width: '100%',
          padding: '4px 8px',
          textAlign: 'center',
        }}
        onClick={() => {
          onClose();
          openAppearance('windows');
        }}
      >
        Global Window Settings…
      </button>
    </div>,
    document.body
  );
}
