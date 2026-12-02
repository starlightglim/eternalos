/**
 * EffectsOverlay — All visual desktop effects cleanly layered for full composability.
 *
 * - Ambient effects (rain, snow, matrix, stars, fireflies, dust) render on a
 *   transparent desktop-level canvas (zIndex: 1) so they never block open window
 *   content, and Matrix Rain uses per-drop trail memory so it composes cleanly
 *   with every other particle effect and any wallpaper (zero black smearing).
 * - Screen overlays (scanlines, CRT vignette) and interactive cursor trails
 *   (sparkle, rainbow, ghost) render on top of windows (zIndex: 9998, below the
 *   menu bar, pointer-events: none) so trails follow the cursor across windows.
 * - Custom `effects.color` tints every particle & trail renderer smoothly.
 */

import { useRef, useEffect, useCallback } from 'react';
import { useAppearanceStore } from '../stores/appearanceStore';
import { renderSparkleTrail, renderRainbowTrail, renderGhostTrail, type TrailParticle } from './cursorTrails';

// ---------------------------------------------------------------------------
// Token & color helpers
// ---------------------------------------------------------------------------
type Tokens = Record<string, string | number | boolean> | undefined;
type Rgb = [number, number, number];

function isOn(tokens: Tokens, key: string): boolean {
  return tokens?.[key] === true;
}

function parseHexRgb(hex: string): Rgb | null {
  const m = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(hex.trim());
  if (!m) return null;
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function rgba(rgb: Rgb, a: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

const AMBIENT_EFFECTS = [
  'effects.rain.enabled',
  'effects.snow.enabled',
  'effects.matrix.enabled',
  'effects.stars.enabled',
  'effects.fireflies.enabled',
  'effects.dust.enabled',
] as const;

const TRAIL_EFFECTS = [
  'effects.sparkleTrail.enabled',
  'effects.rainbowTrail.enabled',
  'effects.ghostTrail.enabled',
] as const;

function hasAny(tokens: Tokens, keys: readonly string[]): boolean {
  return keys.some((k) => isOn(tokens, k));
}

// ---------------------------------------------------------------------------
// Particle effect renderers (all transparent & composable)
// ---------------------------------------------------------------------------

interface Particle {
  x: number;
  y: number;
  [k: string]: unknown;
}

interface MatrixColumn {
  row: number;
  speed: number;
  chars: string[];
  stepAccum: number;
}

// Rain
function renderRain(ctx: CanvasRenderingContext2D, ps: Particle[], dt: number, w: number, h: number, tint: Rgb | null) {
  const rgb: Rgb = tint ?? [180, 200, 255];
  while (ps.length < 180) {
    ps.push({
      x: Math.random() * w,
      y: Math.random() * h,
      spd: 400 + Math.random() * 600,
      len: 10 + Math.random() * 20,
      op: 0.14 + Math.random() * 0.32,
    });
  }
  ctx.lineWidth = 1;
  for (const p of ps) {
    p.y = (p.y as number) + (p.spd as number) * dt;
    p.x = (p.x as number) + (p.spd as number) * 0.15 * dt;
    if ((p.y as number) > h) {
      p.y = -(p.len as number);
      p.x = Math.random() * w;
    }
    ctx.strokeStyle = rgba(rgb, p.op as number);
    ctx.beginPath();
    ctx.moveTo(p.x as number, p.y as number);
    ctx.lineTo((p.x as number) + (p.len as number) * 0.15, (p.y as number) + (p.len as number));
    ctx.stroke();
  }
}

// Snow
function renderSnow(ctx: CanvasRenderingContext2D, ps: Particle[], dt: number, w: number, h: number, time: { v: number }, tint: Rgb | null) {
  const rgb: Rgb = tint ?? [255, 255, 255];
  time.v += dt;
  while (ps.length < 140) {
    ps.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 1 + Math.random() * 3,
      spd: 20 + Math.random() * 60,
      phase: Math.random() * Math.PI * 2,
      wobble: 1 + Math.random() * 2,
      op: 0.32 + Math.random() * 0.65,
    });
  }
  for (const f of ps) {
    f.y = (f.y as number) + (f.spd as number) * dt;
    f.x = (f.x as number) + Math.sin(time.v * (f.wobble as number) + (f.phase as number)) * 0.5;
    if ((f.y as number) > h + 5) {
      f.y = -(f.r as number);
      f.x = Math.random() * w;
    }
    ctx.beginPath();
    ctx.arc(f.x as number, f.y as number, f.r as number, 0, Math.PI * 2);
    ctx.fillStyle = rgba(rgb, f.op as number);
    ctx.fill();
  }
}

// Matrix Rain — transparent per-drop tail so it layers over ANY wallpaper & other effects!
const MATRIX_CHARS = 'アイウエオカキクケコサシスセソタチツテト0123456789ABCDEF';
const MATRIX_TRAIL_LEN = 12;

function randomMatrixChar(): string {
  return MATRIX_CHARS[Math.floor(Math.random() * MATRIX_CHARS.length)];
}

function renderMatrix(
  ctx: CanvasRenderingContext2D,
  cols: MatrixColumn[],
  dt: number,
  w: number,
  h: number,
  tint: Rgb | null
) {
  const FONT = 14;
  const rgb: Rgb = tint ?? [0, 255, 65];
  const colCount = Math.max(1, Math.floor(w / FONT));
  const maxRows = Math.ceil(h / FONT) + MATRIX_TRAIL_LEN;

  while (cols.length < colCount) {
    const chars: string[] = [];
    for (let j = 0; j < MATRIX_TRAIL_LEN; j++) chars.push(randomMatrixChar());
    cols.push({
      row: Math.floor(Math.random() * maxRows),
      speed: 8 + Math.random() * 14,
      chars,
      stepAccum: 0,
    });
  }
  if (cols.length > colCount) cols.length = colCount;

  ctx.font = `${FONT}px monospace`;
  for (let i = 0; i < cols.length; i++) {
    const col = cols[i];
    col.stepAccum += dt * col.speed;
    while (col.stepAccum >= 1) {
      col.stepAccum -= 1;
      col.row += 1;
      col.chars.unshift(randomMatrixChar());
      if (col.chars.length > MATRIX_TRAIL_LEN) col.chars.pop();
      if ((col.row - MATRIX_TRAIL_LEN) * FONT > h && Math.random() > 0.85) {
        col.row = -Math.floor(Math.random() * 10);
      }
    }

    const x = i * FONT;
    for (let j = 0; j < col.chars.length; j++) {
      const y = (col.row - j) * FONT;
      if (y < -FONT || y > h + FONT) continue;
      const alpha = j === 0 ? 0.92 : Math.max(0.05, (1 - j / MATRIX_TRAIL_LEN) * 0.65);
      ctx.fillStyle = j === 0 ? rgba([220, 255, 220], alpha) : rgba(rgb, alpha);
      ctx.fillText(col.chars[j], x, y);
    }
  }
}

// Stars
function renderStars(ctx: CanvasRenderingContext2D, ps: Particle[], dt: number, w: number, h: number, time: { v: number }, tint: Rgb | null) {
  const rgb: Rgb = tint ?? [255, 255, 255];
  time.v += dt;
  while (ps.length < 100) {
    ps.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.6 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
      spd: 0.5 + Math.random() * 2,
      op: 0.35 + Math.random() * 0.65,
    });
  }
  for (const s of ps) {
    const op = (s.op as number) * (0.45 + 0.55 * Math.sin(time.v * (s.spd as number) + (s.phase as number)));
    ctx.beginPath();
    ctx.arc(s.x as number, s.y as number, s.r as number, 0, Math.PI * 2);
    ctx.fillStyle = rgba(rgb, op);
    ctx.fill();
  }
}

// Fireflies
function renderFireflies(ctx: CanvasRenderingContext2D, ps: Particle[], dt: number, w: number, h: number, time: { v: number }, tint: Rgb | null) {
  const haloRgb: Rgb = tint ?? [200, 255, 100];
  const coreRgb: Rgb = tint ?? [255, 255, 200];
  time.v += dt;
  while (ps.length < 22) {
    ps.push({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 20,
      vy: (Math.random() - 0.5) * 20,
      phase: Math.random() * Math.PI * 2,
      gspd: 0.5 + Math.random() * 1.5,
      r: 2 + Math.random() * 3,
    });
  }
  for (const f of ps) {
    f.vx = ((f.vx as number) + (Math.random() - 0.5) * 30 * dt) * 0.98;
    f.vy = ((f.vy as number) + (Math.random() - 0.5) * 30 * dt) * 0.98;
    f.x = (f.x as number) + (f.vx as number) * dt;
    f.y = (f.y as number) + (f.vy as number) * dt;
    if ((f.x as number) < 0) f.x = w;
    if ((f.x as number) > w) f.x = 0;
    if ((f.y as number) < 0) f.y = h;
    if ((f.y as number) > h) f.y = 0;
    const glow = 0.3 + 0.7 * Math.max(0, Math.sin(time.v * (f.gspd as number) + (f.phase as number)));
    const gr = ctx.createRadialGradient(f.x as number, f.y as number, 0, f.x as number, f.y as number, (f.r as number) * 3);
    gr.addColorStop(0, rgba(haloRgb, glow * 0.6));
    gr.addColorStop(1, rgba(haloRgb, 0));
    ctx.beginPath();
    ctx.arc(f.x as number, f.y as number, (f.r as number) * 3, 0, Math.PI * 2);
    ctx.fillStyle = gr;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(f.x as number, f.y as number, f.r as number, 0, Math.PI * 2);
    ctx.fillStyle = rgba(coreRgb, glow);
    ctx.fill();
  }
}

// Dust
function renderDust(ctx: CanvasRenderingContext2D, ps: Particle[], dt: number, w: number, h: number, tint: Rgb | null) {
  const rgb: Rgb = tint ?? [215, 215, 215];
  while (ps.length < 60) {
    ps.push({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 8,
      vy: -2 - Math.random() * 5,
      r: 0.6 + Math.random() * 1.5,
      op: 0.18 + Math.random() * 0.35,
    });
  }
  for (const m of ps) {
    m.vx = ((m.vx as number) + (Math.random() - 0.5) * 10 * dt) * 0.99;
    m.vy = ((m.vy as number) + (Math.random() - 0.5) * 10 * dt) * 0.99;
    m.x = (m.x as number) + (m.vx as number) * dt;
    m.y = (m.y as number) + (m.vy as number) * dt;
    if ((m.y as number) < -5) { m.y = h + 5; m.x = Math.random() * w; }
    if ((m.y as number) > h + 5) { m.y = -5; m.x = Math.random() * w; }
    if ((m.x as number) < -5) m.x = w + 5;
    if ((m.x as number) > w + 5) m.x = -5;
    ctx.beginPath();
    ctx.arc(m.x as number, m.y as number, m.r as number, 0, Math.PI * 2);
    ctx.fillStyle = rgba(rgb, m.op as number);
    ctx.fill();
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function EffectsOverlay() {
  const tokens = useAppearanceStore((s) => s.appearance.designTokens);

  const scanlines = isOn(tokens, 'effects.scanlines.enabled');
  const crt = isOn(tokens, 'effects.crt.enabled');
  const anyAmbient = hasAny(tokens, AMBIENT_EFFECTS);
  const anyTrails = hasAny(tokens, TRAIL_EFFECTS);

  if (!scanlines && !crt && !anyAmbient && !anyTrails) return null;

  return (
    <>
      {/* Ambient desktop weather/particles — sit above wallpaper & below windows */}
      {anyAmbient && <AmbientCanvasLayer tokens={tokens} />}

      {/* Screen-level retro CRT & scanlines — tint desktop and windows cleanly */}
      {scanlines && (
        <div
          data-effect="scanlines"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 9997,
            background:
              'repeating-linear-gradient(to bottom, transparent 0px, transparent 2px, rgba(0,0,0,0.08) 2px, rgba(0,0,0,0.08) 4px)',
            mixBlendMode: 'multiply',
          }}
        />
      )}
      {crt && (
        <div
          data-effect="crt"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 9997,
            borderRadius: 12,
            boxShadow: 'inset 0 0 80px rgba(0,0,0,0.25), inset 0 0 200px rgba(0,0,0,0.1)',
          }}
        />
      )}

      {/* Interactive cursor trails — render smoothly over open windows too */}
      {anyTrails && <CursorTrailCanvasLayer tokens={tokens} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// Ambient Canvas Layer (zIndex: 1)
// ---------------------------------------------------------------------------

function AmbientCanvasLayer({ tokens }: { tokens: Tokens }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const stateRef = useRef({
    rain: [] as Particle[],
    snow: [] as Particle[],
    matrixCols: [] as MatrixColumn[],
    stars: [] as Particle[],
    fireflies: [] as Particle[],
    dust: [] as Particle[],
    snowTime: { v: 0 },
    starsTime: { v: 0 },
    fireflyTime: { v: 0 },
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const parent = canvas.parentElement;
    if (!parent) return;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(parent);

    const color = String(tokens?.['effects.color'] ?? '#FFFFFF');
    const customTint = color.toUpperCase() !== '#FFFFFF' ? parseHexRgb(color) : null;

    let lastTime = performance.now();
    let raf = 0;
    const s = stateRef.current;

    const animate = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      const w = parent.clientWidth;
      const h = parent.clientHeight;

      ctx.clearRect(0, 0, w, h);

      if (isOn(tokens, 'effects.stars.enabled')) renderStars(ctx, s.stars, dt, w, h, s.starsTime, customTint);
      if (isOn(tokens, 'effects.dust.enabled')) renderDust(ctx, s.dust, dt, w, h, customTint);
      if (isOn(tokens, 'effects.fireflies.enabled')) renderFireflies(ctx, s.fireflies, dt, w, h, s.fireflyTime, customTint);
      if (isOn(tokens, 'effects.matrix.enabled')) renderMatrix(ctx, s.matrixCols, dt, w, h, customTint);
      if (isOn(tokens, 'effects.snow.enabled')) renderSnow(ctx, s.snow, dt, w, h, s.snowTime, customTint);
      if (isOn(tokens, 'effects.rain.enabled')) renderRain(ctx, s.rain, dt, w, h, customTint);

      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [tokens]);

  return (
    <canvas
      ref={canvasRef}
      data-effect="ambient"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 1, willChange: 'transform' }}
    />
  );
}

// ---------------------------------------------------------------------------
// Cursor Trail Canvas Layer (zIndex: 9998 — visible above open windows!)
// ---------------------------------------------------------------------------

function CursorTrailCanvasLayer({ tokens }: { tokens: Tokens }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef({ x: 0, y: 0, active: false });

  const stateRef = useRef({
    sparkle: [] as TrailParticle[],
    rainbow: [] as { x: number; y: number; age: number }[],
    ghost: [] as { x: number; y: number; age: number }[],
    rainbowHue: { v: 0 },
    ghostTimer: { v: 0 },
  });

  const handleMouseMove = useCallback((e: MouseEvent) => {
    const c = canvasRef.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height;
    mouseRef.current = { x, y, active: inside };
  }, []);

  const handleMouseLeave = useCallback(() => {
    mouseRef.current.active = false;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const parent = canvas.parentElement;
    if (!parent) return;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(parent);

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    const color = String(tokens?.['effects.color'] ?? '#FFFFFF');
    let lastTime = performance.now();
    let raf = 0;
    const s = stateRef.current;

    const animate = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      const m = mouseRef.current;

      ctx.clearRect(0, 0, w, h);

      if (isOn(tokens, 'effects.sparkleTrail.enabled')) renderSparkleTrail(ctx, s.sparkle, dt, m.x, m.y, m.active, color);
      if (isOn(tokens, 'effects.rainbowTrail.enabled')) renderRainbowTrail(ctx, s.rainbow, dt, m.x, m.y, m.active, s.rainbowHue);
      if (isOn(tokens, 'effects.ghostTrail.enabled')) renderGhostTrail(ctx, s.ghost, dt, m.x, m.y, m.active, s.ghostTimer, color);

      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [tokens, handleMouseMove, handleMouseLeave]);

  return (
    <canvas
      ref={canvasRef}
      data-effect="trails"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 9998, willChange: 'transform' }}
    />
  );
}
