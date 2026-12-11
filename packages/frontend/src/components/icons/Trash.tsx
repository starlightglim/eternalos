import { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import { CAT_POSES, type CatPathSpec, type CatPoseKey } from './catMascotPoses';
import { useAudioBeatState } from '../../utils/audioActivity';
import styles from './Trash.module.css';

interface TrashProps {
  isFull: boolean;
  itemCount?: number;
  eatTrigger?: number;
  isSelected: boolean;
  isDropTarget: boolean;
  onSelect: () => void;
  onDoubleClick: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
}

type CatMode =
  | 'standing'
  | 'calm'
  | 'excited'
  | 'loaf'
  | 'vibing'
  | 'eatOpen'
  | 'eatChomp'
  | 'grabbed'
  | 'falling';

interface FloatingParticle {
  id: number;
  text: string;
  x: number;
  y: number;
  dx: number;
  dx2: number;
  color?: string;
}

const STORAGE_KEY = 'eternalos-mascot-pos';
const CAT_W = 132;
const CAT_H = 122;
const CAT_FEET_OFFSET = 108;
const MENU_BAR_H = 30;
const IDLE_POOL: Array<'standing' | 'calm' | 'loaf'> = ['standing', 'standing', 'calm', 'loaf'];

interface LandingSurface {
  y: number;
  windowEl: HTMLElement | null;
  zIndex: number | null;
}

/**
 * Find the highest horizontal surface below the cat's current position:
 * either the top edge of an open visible `.window` or the desktop floor.
 */
function findLandingSurface(x: number, currentY: number): LandingSurface {
  const floorY =
    typeof window === 'undefined' ? currentY : Math.max(MENU_BAR_H, window.innerHeight - CAT_H - 6);

  if (typeof document === 'undefined') {
    return { y: floorY, windowEl: null, zIndex: null };
  }

  const catCenterX = x + CAT_W / 2;
  let bestY = floorY;
  let bestWindow: HTMLElement | null = null;
  let bestZ: number | null = null;

  const surfaceEls = document.querySelectorAll<HTMLElement>('.window, .desktopDock');
  for (let i = 0; i < surfaceEls.length; i++) {
    const el = surfaceEls[i];
    const rect = el.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 20) continue;
    // Require the cat's center to be over the surface's top ledge
    if (catCenterX < rect.left + 12 || catCenterX > rect.right - 12) continue;

    const surfaceY = rect.top - CAT_FEET_OFFSET;
    // Must be at or below current position (with 12px snap tolerance) and below menu bar
    if (surfaceY >= currentY - 12 && surfaceY >= MENU_BAR_H - 18 && surfaceY < bestY) {
      let z = parseInt(window.getComputedStyle(el).zIndex || '', 10);
      if (!Number.isFinite(z) && el.parentElement) {
        z = parseInt(window.getComputedStyle(el.parentElement).zIndex || '', 10);
      }
      bestY = surfaceY;
      bestWindow = el;
      bestZ = Number.isFinite(z) ? z : 10;
    }
  }

  return { y: bestY, windowEl: bestWindow, zIndex: bestZ };
}

function clampPos(x: number, y: number): { x: number; y: number } {
  if (typeof window === 'undefined') return { x, y };
  const maxX = Math.max(8, window.innerWidth - CAT_W - 8);
  const maxY = Math.max(MENU_BAR_H, window.innerHeight - CAT_H - 8);
  return {
    x: Math.max(8, Math.min(maxX, x)),
    y: Math.max(MENU_BAR_H, Math.min(maxY, y)),
  };
}

function loadInitialPos(): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 20, y: 20 };
  const fallback = clampPos(window.innerWidth - CAT_W - 20, window.innerHeight - CAT_H - 16);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as { x?: unknown; y?: unknown };
    if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
      return clampPos(parsed.x, parsed.y);
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function pathClass(c?: CatPathSpec['c']): string | undefined {
  if (c === 'st') return styles.st;
  if (c === 'st-m') return styles.stM;
  if (c === 'chk') return styles.chk;
  if (c === 'ear') return styles.ear;
  if (c === 'nf') return styles.nf;
  return undefined;
}

function renderPaths(specs?: CatPathSpec[]) {
  if (!specs || specs.length === 0) return null;
  return specs.map((spec, idx) => (
    <path key={idx} d={spec.d} className={pathClass(spec.c)} fill={spec.f} />
  ));
}

function modeToPoseKey(mode: CatMode): CatPoseKey {
  if (mode === 'grabbed') return 'startled';
  if (mode === 'falling') return 'grumpy';
  if (mode === 'vibing' || mode === 'eatOpen' || mode === 'eatChomp') return 'standing';
  return mode;
}

function modeToClass(mode: CatMode): string {
  switch (mode) {
    case 'calm':
      return styles.modeCalm;
    case 'excited':
      return styles.modeExcited;
    case 'loaf':
      return styles.modeLoaf;
    case 'vibing':
      return styles.modeVibing;
    case 'eatOpen':
      return styles.modeEatOpen;
    case 'eatChomp':
      return styles.modeEatChomp;
    case 'grabbed':
      return styles.modeGrabbed;
    case 'falling':
      return styles.modeFalling;
    default:
      return styles.modeStanding;
  }
}

/**
 * Interactive EternalOS Cat Mascot (replaces the desktop Trash icon).
 * - Draggable anywhere on the desktop with independent head/body scruff physics
 * - Opens mouth when dragging files/folders over him; chomps to trash them
 * - Puts on headphones and vibes whenever audio/music is playing
 * - Click to pet, double-click to open Trash window
 */
export const Trash = forwardRef<HTMLDivElement, TrashProps>(function Trash(
  {
    isFull,
    itemCount = 0,
    eatTrigger = 0,
    isSelected,
    isDropTarget,
    onSelect,
    onDoubleClick,
    onDragOver,
    onDrop,
  },
  forwardedRef
) {
  const { playing: isAudioPlaying, bpm: audioBpm } = useAudioBeatState();

  const [pos, setPos] = useState<{ x: number; y: number }>(() => loadInitialPos());
  const posRef = useRef(pos);
  useEffect(() => {
    posRef.current = pos;
  }, [pos]);

  const [idleMode, setIdleMode] = useState<'standing' | 'calm' | 'loaf'>('standing');
  const [isDragging, setIsDragging] = useState(false);
  const [isFalling, setIsFalling] = useState(false);
  const [isChomping, setIsChomping] = useState(false);
  const [isPetExcited, setIsPetExcited] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const [bounceAnim, setBounceAnim] = useState<'pet' | 'land' | null>(null);
  const [particles, setParticles] = useState<FloatingParticle[]>([]);
  const [perchedZIndex, setPerchedZIndex] = useState<number | null>(null);
  const perchedWindowRef = useRef<HTMLElement | null>(null);

  const rootElRef = useRef<HTMLDivElement | null>(null);
  const swingWrapRef = useRef<SVGGElement | null>(null);
  const bodyPhysRef = useRef<SVGGElement | null>(null);
  const tailPhysRef = useRef<SVGGElement | null>(null);
  const eyeTrackRef = useRef<SVGGElement | null>(null);

  const clickTimeoutRef = useRef<number | null>(null);
  const clickCountRef = useRef(0);
  const chompTimerRef = useRef<number | null>(null);
  const petTimerRef = useRef<number | null>(null);
  const bounceTimerRef = useRef<number | null>(null);
  const particleIdRef = useRef(1);
  const particleTimersRef = useRef<Set<number>>(new Set());
  const prevEatTriggerRef = useRef(eatTrigger);

  useEffect(() => {
    const timers = particleTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  // Drag & physics refs
  const pointerDownRef = useRef(false);
  const draggingRef = useRef(false);
  const fallingRef = useRef(false);
  const grabHoldTimerRef = useRef<number | null>(null);
  const downClientRef = useRef({ x: 0, y: 0 });
  const lastClientRef = useRef({ x: 0, y: 0 });
  const grabOffsetRef = useRef({ x: 0, y: 0 });
  const physRef = useRef({
    swingAngle: 0,
    swingVel: 0,
    bodyAngle: 0,
    bodyVel: 0,
    tailAngle: 0,
    tailVel: 0,
    fallTargetY: 0,
    fallVy: 0,
  });

  const setCombinedRef = useCallback(
    (node: HTMLDivElement | null) => {
      rootElRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef]
  );

  const spawnParticle = useCallback((text: string, x: number, y: number, color?: string) => {
    const id = particleIdRef.current++;
    const p: FloatingParticle = {
      id,
      text,
      x,
      y,
      dx: (Math.random() - 0.5) * 16,
      dx2: (Math.random() - 0.5) * 30,
      color,
    };
    setParticles((prev) => [...prev.slice(-8), p]);
    const timer = window.setTimeout(() => {
      particleTimersRef.current.delete(timer);
      setParticles((prev) => prev.filter((item) => item.id !== id));
    }, 1000);
    particleTimersRef.current.add(timer);
  }, []);

  const triggerBounce = useCallback((kind: 'pet' | 'land') => {
    if (bounceTimerRef.current) window.clearTimeout(bounceTimerRef.current);
    setBounceAnim(null);
    window.requestAnimationFrame(() => {
      setBounceAnim(kind);
      bounceTimerRef.current = window.setTimeout(() => setBounceAnim(null), 400);
    });
  }, []);

  // Derive active animation mode by priority
  const activeMode: CatMode = isDragging
    ? 'grabbed'
    : isFalling
      ? 'falling'
      : isDropTarget
        ? 'eatOpen'
        : isChomping
          ? 'eatChomp'
          : isPetExcited
            ? 'excited'
            : isAudioPlaying
              ? 'vibing'
              : idleMode;

  // Trigger chomp animation whenever items are fed to the cat
  useEffect(() => {
    if (eatTrigger <= prevEatTriggerRef.current) return;
    prevEatTriggerRef.current = eatTrigger;
    const raf = window.requestAnimationFrame(() => {
      setIsChomping(true);
      triggerBounce('pet');
      spawnParticle('✦', 28, 22, '#ff8ba1');
      spawnParticle('♥', 54, 18, '#ff7a98');
      if (chompTimerRef.current) window.clearTimeout(chompTimerRef.current);
      chompTimerRef.current = window.setTimeout(() => {
        setIsChomping(false);
      }, 1650);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [eatTrigger, spawnParticle, triggerBounce]);

  // Keep inside viewport on window resize
  useEffect(() => {
    const onResize = () => {
      setPos((prev) => clampPos(prev.x, prev.y));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Gentle idle cycling (standing / calm / loaf)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (draggingRef.current || fallingRef.current) return;
      setIdleMode((prev) => {
        const candidates = IDLE_POOL.filter((m) => m !== prev);
        return candidates[Math.floor(Math.random() * candidates.length)] || 'standing';
      });
    }, 8500);
    return () => window.clearInterval(id);
  }, []);

  // Realistic blinking on open-eye modes
  useEffect(() => {
    if (activeMode !== 'standing' && activeMode !== 'loaf') {
      return;
    }
    let outerTimer: number;
    let innerTimer: number;
    const schedule = () => {
      outerTimer = window.setTimeout(() => {
        setIsBlinking(true);
        innerTimer = window.setTimeout(() => {
          setIsBlinking(false);
          schedule();
        }, 125);
      }, 2400 + Math.random() * 3400);
    };
    schedule();
    return () => {
      window.clearTimeout(outerTimer);
      window.clearTimeout(innerTimer);
      setIsBlinking(false);
    };
  }, [activeMode]);

  // Ambient particles for vibing / zen / chomping
  useEffect(() => {
    if (activeMode !== 'vibing' && activeMode !== 'calm' && activeMode !== 'eatChomp') return;
    const id = window.setInterval(() => {
      if (activeMode === 'vibing') {
        const note = Math.random() < 0.55 ? '♪' : '♫';
        const x = Math.random() < 0.5 ? 10 : 68;
        spawnParticle(note, x, 16, Math.random() < 0.5 ? '#ff7a98' : '#231f20');
      } else if (activeMode === 'calm') {
        spawnParticle('z', 64, 18, '#b08a9c');
      } else if (activeMode === 'eatChomp') {
        spawnParticle(Math.random() < 0.5 ? '✦' : '♥', 24 + Math.random() * 34, 16, '#ff8ba1');
      }
    }, 760);
    return () => window.clearInterval(id);
  }, [activeMode, spawnParticle]);

  // Subtle eye tracking when cursor moves near the cat
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!eyeTrackRef.current || !rootElRef.current) return;
      if (activeMode !== 'standing' && activeMode !== 'loaf' && activeMode !== 'eatOpen') {
        eyeTrackRef.current.style.transform = 'translate(0px, 0px)';
        return;
      }
      const rect = rootElRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > 340) {
        eyeTrackRef.current.style.transform = 'translate(0px, 0px)';
        return;
      }
      const nx = Math.max(-1, Math.min(1, dx / 180));
      const ny = Math.max(-1, Math.min(1, dy / 180));
      eyeTrackRef.current.style.transform = `translate(${(nx * 2.2).toFixed(2)}px, ${(ny * 1.5).toFixed(2)}px)`;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [activeMode]);

  // 60fps spring-pendulum & drop physics loop (runs only while active or settling)
  useEffect(() => {
    let rafId = 0;
    const step = () => {
      const ph = physRef.current;

      if (draggingRef.current) {
        ph.swingVel += -ph.swingAngle * 0.24;
        ph.swingVel *= 0.78;
        ph.swingAngle = Math.max(-8, Math.min(8, ph.swingAngle + ph.swingVel));

        ph.bodyVel += -ph.bodyAngle * 0.16;
        ph.bodyVel *= 0.83;
        ph.bodyAngle = Math.max(-24, Math.min(24, ph.bodyAngle + ph.bodyVel));

        ph.tailVel += -ph.tailAngle * 0.2 + ph.bodyVel * 0.06;
        ph.tailVel *= 0.8;
        ph.tailAngle = Math.max(-12, Math.min(12, ph.tailAngle + ph.tailVel));
      } else if (fallingRef.current) {
        // Re-check surfaces dynamically so moving a window under the falling cat catches it
        const surface = findLandingSurface(posRef.current.x, posRef.current.y);
        ph.fallTargetY = surface.y;
        ph.fallVy = Math.min(24, ph.fallVy + 0.92);
        const nextY = posRef.current.y + ph.fallVy;
        ph.swingAngle *= 0.85;
        ph.bodyAngle *= 0.82;
        ph.tailAngle *= 0.82;

        if (nextY >= ph.fallTargetY) {
          const finalPos = clampPos(posRef.current.x, ph.fallTargetY);
          posRef.current = finalPos;
          setPos(finalPos);
          fallingRef.current = false;
          setIsFalling(false);
          perchedWindowRef.current = surface.windowEl;
          setPerchedZIndex(surface.zIndex);
          ph.fallVy = 0;
          ph.swingAngle = 0;
          ph.bodyAngle = 0;
          ph.tailAngle = 0;
          triggerBounce('land');
          spawnParticle('💨', 24, 96);
          spawnParticle('💨', 86, 96);
          try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(finalPos));
          } catch {
            // ignore storage errors
          }
        } else {
          const updated = { x: posRef.current.x, y: nextY };
          posRef.current = updated;
          setPos(updated);
        }
      } else {
        ph.swingAngle *= 0.8;
        ph.bodyAngle *= 0.8;
        ph.tailAngle *= 0.8;
        ph.swingVel = 0;
        ph.bodyVel = 0;
        ph.tailVel = 0;
      }

      if (swingWrapRef.current) {
        swingWrapRef.current.style.transform = `rotate(${ph.swingAngle.toFixed(2)}deg)`;
      }
      if (bodyPhysRef.current) {
        bodyPhysRef.current.style.transform = `rotate(${ph.bodyAngle.toFixed(2)}deg)`;
      }
      if (tailPhysRef.current) {
        tailPhysRef.current.style.transform = `rotate(${ph.tailAngle.toFixed(2)}deg)`;
      }

      const moving =
        draggingRef.current ||
        fallingRef.current ||
        Math.abs(ph.swingAngle) > 0.08 ||
        Math.abs(ph.bodyAngle) > 0.08 ||
        Math.abs(ph.tailAngle) > 0.08;

      if (moving) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    if (isDragging || isFalling) {
      rafId = window.requestAnimationFrame(step);
    }
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isDragging, isFalling, spawnParticle, triggerBounce]);

  // Watch for unsupported float (e.g. perched window closed/minimized/dragged away, or initial load)
  useEffect(() => {
    const checkSupport = () => {
      if (draggingRef.current || fallingRef.current) return;
      const cur = posRef.current;

      // If perched on a window that is still under us and moved slightly, follow its top edge
      const perched = perchedWindowRef.current;
      if (perched && document.body.contains(perched)) {
        const rect = perched.getBoundingClientRect();
        const catCenterX = cur.x + CAT_W / 2;
        if (
          rect.width >= 40 &&
          rect.height >= 20 &&
          catCenterX >= rect.left + 16 &&
          catCenterX <= rect.right - 16
        ) {
          const targetY = rect.top - CAT_FEET_OFFSET;
          const z = parseInt(window.getComputedStyle(perched).zIndex || '10', 10);
          if (Number.isFinite(z)) setPerchedZIndex(z);
          if (Math.abs(targetY - cur.y) <= 24 && targetY >= MENU_BAR_H - 18) {
            if (Math.abs(targetY - cur.y) >= 1) {
              const snapped = clampPos(cur.x, targetY);
              posRef.current = snapped;
              setPos(snapped);
            }
            return;
          }
        }
      }

      // Otherwise check if there is empty air beneath the cat
      const surface = findLandingSurface(cur.x, cur.y);
      if (surface.y > cur.y + 4) {
        perchedWindowRef.current = null;
        setPerchedZIndex(null);
        physRef.current.fallTargetY = surface.y;
        physRef.current.fallVy = 0.8;
        fallingRef.current = true;
        setIsFalling(true);
      } else {
        perchedWindowRef.current = surface.windowEl;
        setPerchedZIndex(surface.zIndex);
      }
    };

    const interval = window.setInterval(checkSupport, 140);
    return () => window.clearInterval(interval);
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (clickTimeoutRef.current) window.clearTimeout(clickTimeoutRef.current);
      if (chompTimerRef.current) window.clearTimeout(chompTimerRef.current);
      if (petTimerRef.current) window.clearTimeout(petTimerRef.current);
      if (bounceTimerRef.current) window.clearTimeout(bounceTimerRef.current);
      if (grabHoldTimerRef.current) window.clearTimeout(grabHoldTimerRef.current);
    };
  }, []);

  const beginGrab = useCallback((clientX: number, clientY: number) => {
    if (draggingRef.current) return;
    draggingRef.current = true;
    fallingRef.current = false;
    perchedWindowRef.current = null;
    setPerchedZIndex(null);
    setIsFalling(false);
    setIsDragging(true);
    // Anchor cursor near the cat's head/scruff
    grabOffsetRef.current = {
      x: posRef.current.x - (clientX - CAT_W / 2),
      y: posRef.current.y - (clientY - 24),
    };
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);

      pointerDownRef.current = true;
      draggingRef.current = false;
      downClientRef.current = { x: e.clientX, y: e.clientY };
      lastClientRef.current = { x: e.clientX, y: e.clientY };

      if (grabHoldTimerRef.current) window.clearTimeout(grabHoldTimerRef.current);
      grabHoldTimerRef.current = window.setTimeout(() => {
        if (pointerDownRef.current && !draggingRef.current) {
          beginGrab(lastClientRef.current.x, lastClientRef.current.y);
        }
      }, 180);
    },
    [beginGrab]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!pointerDownRef.current) return;
      e.stopPropagation();

      const dxTotal = e.clientX - downClientRef.current.x;
      const dyTotal = e.clientY - downClientRef.current.y;
      if (!draggingRef.current && Math.hypot(dxTotal, dyTotal) > 6) {
        if (grabHoldTimerRef.current) window.clearTimeout(grabHoldTimerRef.current);
        beginGrab(e.clientX, e.clientY);
      }

      if (draggingRef.current) {
        const moveDx = e.clientX - lastClientRef.current.x;
        // Ease grab offset so the cat's head smoothly centers under the cursor
        grabOffsetRef.current.x *= 0.82;
        grabOffsetRef.current.y *= 0.82;

        const nextPos = clampPos(
          e.clientX - CAT_W / 2 + grabOffsetRef.current.x,
          e.clientY - 24 + grabOffsetRef.current.y
        );
        posRef.current = nextPos;
        setPos(nextPos);

        const ph = physRef.current;
        ph.swingVel -= moveDx * 0.08;
        ph.bodyVel -= moveDx * 0.34;
        ph.tailVel -= moveDx * 0.16;
      }

      lastClientRef.current = { x: e.clientX, y: e.clientY };
    },
    [beginGrab]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!pointerDownRef.current) return;
      e.stopPropagation();
      if (grabHoldTimerRef.current) window.clearTimeout(grabHoldTimerRef.current);
      pointerDownRef.current = false;

      if (draggingRef.current) {
        draggingRef.current = false;
        setIsDragging(false);

        // Real gravity: fall onto the highest open window ledge underneath, or the desktop floor
        const surface = findLandingSurface(posRef.current.x, posRef.current.y);
        if (surface.y > posRef.current.y + 4) {
          physRef.current.fallTargetY = surface.y;
          physRef.current.fallVy = 0.8;
          fallingRef.current = true;
          setIsFalling(true);
        } else {
          const finalPos = clampPos(posRef.current.x, surface.y);
          posRef.current = finalPos;
          setPos(finalPos);
          perchedWindowRef.current = surface.windowEl;
          setPerchedZIndex(surface.zIndex);
          triggerBounce('land');
          try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(finalPos));
          } catch {
            // ignore storage errors
          }
        }
        return;
      }

      // Click (not drag): pet on single-click, open Trash window on double-click
      clickCountRef.current += 1;
      if (clickCountRef.current === 1) {
        triggerBounce('pet');
        spawnParticle('♥', 34 + (Math.random() - 0.5) * 16, 18, '#ff7a98');
        spawnParticle('✦', 48 + (Math.random() - 0.5) * 16, 14, '#ff9eb5');
        setIsPetExcited(true);
        if (petTimerRef.current) window.clearTimeout(petTimerRef.current);
        petTimerRef.current = window.setTimeout(() => setIsPetExcited(false), 1350);

        clickTimeoutRef.current = window.setTimeout(() => {
          clickCountRef.current = 0;
          onSelect();
        }, 240);
      } else if (clickCountRef.current === 2) {
        if (clickTimeoutRef.current) window.clearTimeout(clickTimeoutRef.current);
        clickCountRef.current = 0;
        setIsPetExcited(false);
        onDoubleClick();
      }
    },
    [onDoubleClick, onSelect, spawnParticle, triggerBounce]
  );

  const poseKey = modeToPoseKey(activeMode);
  const pose = CAT_POSES[poseKey];
  const [tx, ty] = pose.tailPivot;
  const [hx, hy] = pose.headPivot;
  const [ex, ey] = pose.eyeCenter;
  const [fx, fy] = pose.fxCenter;

  const headSpecs = pose.parts.head ?? CAT_POSES.standing.parts.head;
  const headFillSpecs = pose.parts.headFill ?? CAT_POSES.standing.parts.headFill;
  const headDelta = pose.headDelta;

  const rootClasses = [
    styles.mascotTrash,
    isDragging && styles.dragging,
    isSelected && styles.selected,
    isDropTarget && styles.dropTarget,
    'desktopIcon',
  ]
    .filter(Boolean)
    .join(' ');

  const svgClasses = [styles.catSvg, modeToClass(activeMode)].join(' ');
  const bounceClass =
    bounceAnim === 'pet' ? styles.petSquish : bounceAnim === 'land' ? styles.landThud : undefined;

  const tooltip = isFull
    ? `Trash (${itemCount} ${itemCount === 1 ? 'item' : 'items'}) · Click to pet, drag to move, drop files to feed`
    : 'Trash · Click to pet, drag to move, drop files to feed';

  return (
    <div
      ref={setCombinedRef}
      data-trash
      className={rootClasses}
      style={
        {
          left: `${pos.x}px`,
          top: `${pos.y}px`,
          zIndex: isDragging || isFalling ? 9999 : perchedZIndex !== null ? perchedZIndex + 1 : undefined,
          '--cat-two-beat': `${(120 / Math.max(60, audioBpm)).toFixed(3)}s`,
        } as React.CSSProperties
      }
      eos-name="trash"
      eos-type="trash"
      data-selected={isSelected ? 'true' : undefined}
      title={tooltip}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div className={styles.catStage} eos-part="icon">
        <div className={styles.particles} aria-hidden="true">
          {particles.map((p) => (
            <span
              key={p.id}
              className={styles.particle}
              style={
                {
                  left: `${p.x}px`,
                  top: `${p.y}px`,
                  color: p.color,
                  '--dx': `${p.dx}px`,
                  '--dx2': `${p.dx2}px`,
                } as React.CSSProperties
              }
            >
              {p.text}
            </span>
          ))}
        </div>

        <svg className={svgClasses} viewBox="0 0 200 190" aria-label="Trash cat mascot">
          <g ref={swingWrapRef} style={{ transformOrigin: '96px 46px' }}>
            <g className={bounceClass}>
              <g fill="#231f20" className={styles.partRoot}>
                {/* Body & Tail layer (independent neck pendulum) */}
                <g ref={bodyPhysRef} style={{ transformOrigin: `${hx}px ${hy}px` }}>
                  <g className={styles.partDangleBody} style={{ transformOrigin: `${hx}px ${hy}px` }}>
                    <g ref={tailPhysRef} style={{ transformOrigin: `${tx}px ${ty}px` }}>
                      <g className={styles.partTail} style={{ transformOrigin: `${tx}px ${ty}px` }}>
                        {renderPaths(pose.parts.tailFill)}
                        {renderPaths(pose.parts.tail)}
                      </g>
                    </g>
                    {renderPaths(pose.parts.bodyFill)}
                    <g>{renderPaths(pose.parts.body)}</g>
                    <g className={styles.partCollar} style={{ transformOrigin: `${hx}px ${hy + 4}px` }}>
                      {renderPaths(pose.parts.collar)}
                    </g>
                  </g>
                </g>

                {/* Head layer (solid white mask keeps body & collar cleanly behind) */}
                <g className={styles.partHead} style={{ transformOrigin: `${hx}px ${hy}px` }}>
                  {headDelta ? (
                    <g transform={`translate(${headDelta[0]} ${headDelta[1]})`}>
                      {renderPaths(headFillSpecs)}
                      {renderPaths(headSpecs)}
                    </g>
                  ) : (
                    <>
                      {renderPaths(headFillSpecs)}
                      {renderPaths(headSpecs)}
                    </>
                  )}

                  {/* Eyes */}
                  <g ref={eyeTrackRef}>
                    <g
                      className={`${styles.eyesBlink} ${isBlinking ? styles.blinking : ''}`}
                      style={{ transformOrigin: `${ex}px ${ey}px` }}
                    >
                      {activeMode === 'vibing' || activeMode === 'eatChomp' ? (
                        <>
                          <path d="M71 98.5Q77.5 91.5 84 98.5" className={styles.st} />
                          <path d="M121 98.5Q127.5 91.5 134 98.5" className={styles.st} />
                        </>
                      ) : (
                        renderPaths(pose.parts.eyes)
                      )}
                    </g>
                  </g>

                  {/* Mouth */}
                  <g className={styles.partMouth}>
                    {activeMode === 'eatOpen' ? (
                      <g className={styles.openMouth}>
                        <ellipse
                          cx="102.4"
                          cy="110.2"
                          rx="10.8"
                          ry="11.2"
                          fill="#ff8ba1"
                          stroke="#231f20"
                          strokeWidth="2"
                        />
                        <path d="M94.5 116Q102.4 109.2 110.3 116Q102.4 121.4 94.5 116Z" fill="#ffcdda" />
                      </g>
                    ) : (
                      renderPaths(pose.parts.mouth)
                    )}
                  </g>

                  {/* Pose FX (anger vein / shock marks) */}
                  {pose.parts.fx && (
                    <g className={styles.partFx} style={{ transformOrigin: `${fx}px ${fy}px` }}>
                      {renderPaths(pose.parts.fx)}
                    </g>
                  )}

                  {/* Headphones when vibing to audio */}
                  {activeMode === 'vibing' && (
                    <g className={styles.partPhones}>
                      <path
                        d="M53.5 79C54.5 34 150.5 34 151.5 79"
                        fill="none"
                        stroke="#231f20"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M53.5 79C54.5 34 150.5 34 151.5 79"
                        fill="none"
                        stroke="#ff8ba1"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                      <rect
                        x="44.5"
                        y="71"
                        width="11.5"
                        height="24"
                        rx="5.5"
                        fill="#ffffff"
                        stroke="#231f20"
                        strokeWidth="2"
                        transform="rotate(6 50 83)"
                      />
                      <rect
                        x="46.2"
                        y="74.5"
                        width="5.2"
                        height="17"
                        rx="2.6"
                        fill="#ff8ba1"
                        transform="rotate(6 50 83)"
                      />
                      <rect
                        x="148.8"
                        y="71"
                        width="11.5"
                        height="24"
                        rx="5.5"
                        fill="#ffffff"
                        stroke="#231f20"
                        strokeWidth="2"
                        transform="rotate(-6 154.5 83)"
                      />
                      <rect
                        x="153.4"
                        y="74.5"
                        width="5.2"
                        height="17"
                        rx="2.6"
                        fill="#ff8ba1"
                        transform="rotate(-6 154.5 83)"
                      />
                    </g>
                  )}
                </g>
              </g>
            </g>
            {/* Tight core click/drag hitbox so paws, ears, and tail don't block buttons behind the cat */}
            <ellipse
              cx="101"
              cy="98"
              rx="26"
              ry="32"
              fill="transparent"
              className={styles.catHitbox}
            />
          </g>
        </svg>
      </div>
    </div>
  );
});
