/**
 * StickerBook — Skeuomorphic Open Hardcover & Spiral-Bound Sticker Album
 *
 * One unified physical album across two-page spreads:
 *   - Stitched burgundy faux-leather hardcover with brass corners & twin-wire spiral spine
 *   - Glossy cream release paper pages, flipping cleanly via curled bottom page corners
 *   - Upload PNG persists straight to Cloudflare R2 + UserDesktop DO and appears on Page 1
 *   - Single-click any sticker to place on desktop, or drag & drop anywhere onto desktop
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useAppearanceStore } from '../../stores/appearanceStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { useWindowStore } from '../../stores/windowStore';
import {
  resolveStickerBookSrc,
  useStickerBookStore,
  type DraggingStickerPayload,
} from '../../stores/stickerBookStore';
import {
  STARTER_STICKERS,
  getStickerArtworkUrl,
} from '../../utils/stickerCatalog';
import { getStickerBookAssetUrl } from '../../services/api';
import {
  MAX_DESKTOP_STICKERS,
  placeStickerOnDesktop,
} from '../desktop/stickerPlacement';
import { getMenuBarHeight } from '../../utils/layout';
import styles from './StickerBook.module.css';

const PER_PAGE = 9;
const PER_SPREAD = PER_PAGE * 2;
const MAX_UPLOAD_DIMENSION = 512;
const TILT_ANGLES = [-3.0, 2.2, -1.4, 2.8, -2.1, 1.7, -2.5, 1.9, 1.1];
const BINDER_RINGS = [0, 1, 2, 3, 4, 5];

interface BookStickerEntry {
  key: string;
  label: string;
  src: string;
  payload: DraggingStickerPayload;
  removableId?: string;
}

function formatFolio(pageNumber: number): string {
  return String(pageNumber).padStart(2, '0');
}

function labelFromStickerFilename(filename: string): string {
  const base = filename
    .replace(/\.(png|gif|webp)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (base || 'Custom Sticker').slice(0, 28);
}

function isGifFile(file: File): boolean {
  return file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');
}

function prepareStickerFile(
  file: File
): Promise<{ file: File; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const natW = img.naturalWidth || 128;
        const natH = img.naturalHeight || 128;
        // Preserve animated GIFs and already-compact images untouched (drawing a GIF to canvas freezes animation)
        if (isGifFile(file) || (natW <= MAX_UPLOAD_DIMENSION && natH <= MAX_UPLOAD_DIMENSION)) {
          resolve({ file, width: natW, height: natH });
          return;
        }
        const scale = MAX_UPLOAD_DIMENSION / Math.max(natW, natH);
        const outW = Math.max(1, Math.round(natW * scale));
        const outH = Math.max(1, Math.round(natH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.clearRect(0, 0, outW, outH);
        ctx.drawImage(img, 0, 0, outW, outH);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Failed to encode PNG'));
              return;
            }
            const resized = new File([blob], file.name || 'sticker.png', {
              type: 'image/png',
            });
            resolve({ file: resized, width: outW, height: outH });
          },
          'image/png'
        );
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to process sticker image'));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read image file'));
    };
    img.src = objectUrl;
  });
}

export function StickerBook() {
  const uid = useAuthStore((s) => s.user?.uid);
  const accentColor = useAppearanceStore((s) => s.appearance.accentColor);
  const borderColor = useAppearanceStore((s) => s.appearance.windowBorderColor);
  const desktopItems = useDesktopStore((s) => s.items);

  const customStickers = useStickerBookStore((s) => s.customStickers);
  const airdrops = useStickerBookStore((s) => s.airdrops);
  const uploading = useStickerBookStore((s) => s.uploading);
  const hydrateForUser = useStickerBookStore((s) => s.hydrateForUser);
  const uploadCustomSticker = useStickerBookStore((s) => s.uploadCustomSticker);
  const removeCustomSticker = useStickerBookStore((s) => s.removeCustomSticker);
  const startDrag = useStickerBookStore((s) => s.startDrag);

  const [spreadIndex, setSpreadIndex] = useState(0);
  const [pageTurnAnim, setPageTurnAnim] = useState<'none' | 'next' | 'prev'>('none');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isDocked, setIsDocked] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const preDockRectRef = useRef<{
    position: { x: number; y: number };
    size: { width: number; height: number };
  } | null>(null);
  const pendingDragRef = useRef<{
    payload: DraggingStickerPayload;
    startX: number;
    startY: number;
    started: boolean;
  } | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const turnTimerRef = useRef<number | null>(null);

  useEffect(() => {
    void hydrateForUser(uid);
  }, [hydrateForUser, uid]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
      if (turnTimerRef.current !== null) window.clearTimeout(turnTimerRef.current);
    };
  }, []);

  const flashStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
    if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
      statusTimerRef.current = null;
    }, 2800);
  }, []);

  const activeDesktopStickers = useMemo(
    () => desktopItems.filter((i) => i.type === 'sticker' && !i.isTrashed),
    [desktopItems]
  );

  // Unified flat collection: user-uploaded PNGs first (Page 1), then any airdrops, then built-ins
  const allEntries = useMemo<BookStickerEntry[]>(() => {
    const entries: BookStickerEntry[] = [];

    for (const sticker of customStickers) {
      const src = resolveStickerBookSrc(sticker);
      if (!src) continue;
      entries.push({
        key: sticker.id,
        label: sticker.label,
        src,
        removableId: sticker.id,
        payload: {
          kind: 'custom',
          ...(sticker.dataUrl ? { dataUrl: sticker.dataUrl } : { assetUrl: src }),
          label: sticker.label,
          previewSrc: src,
          size: 96,
        },
      });
    }

    for (const drop of airdrops) {
      const isAssetUrl =
        drop.artworkId.startsWith('data:') ||
        drop.artworkId.startsWith('/') ||
        drop.artworkId.startsWith('http://') ||
        drop.artworkId.startsWith('https://');
      const src = isAssetUrl
        ? getStickerBookAssetUrl(drop.artworkId)
        : getStickerArtworkUrl(drop.artworkId, accentColor, borderColor) ?? '';
      if (!src) continue;
      entries.push({
        key: `drop-${drop.id}`,
        label: drop.label,
        src,
        payload: isAssetUrl
          ? {
              kind: 'custom',
              ...(src.startsWith('data:') ? { dataUrl: src } : { assetUrl: src }),
              label: drop.label,
              previewSrc: src,
              size: 96,
            }
          : {
              kind: 'builtin',
              stickerId: drop.artworkId,
              label: drop.label,
              previewSrc: src,
              size: 92,
            },
      });
    }

    for (const sticker of STARTER_STICKERS) {
      const src = getStickerArtworkUrl(sticker.id, accentColor, borderColor) ?? '';
      if (!src) continue;
      entries.push({
        key: sticker.id,
        label: sticker.label,
        src,
        payload: {
          kind: 'builtin',
          stickerId: sticker.id,
          label: sticker.label,
          previewSrc: src,
          size: sticker.defaultSize ?? 88,
        },
      });
    }

    return entries;
  }, [accentColor, airdrops, borderColor, customStickers]);

  const totalSpreads = Math.max(1, Math.ceil(allEntries.length / PER_SPREAD));
  const safeSpread = Math.min(spreadIndex, totalSpreads - 1);

  const leftEntries = useMemo(
    () => allEntries.slice(safeSpread * PER_SPREAD, safeSpread * PER_SPREAD + PER_PAGE),
    [allEntries, safeSpread]
  );
  const rightEntries = useMemo(
    () =>
      allEntries.slice(
        safeSpread * PER_SPREAD + PER_PAGE,
        safeSpread * PER_SPREAD + PER_SPREAD
      ),
    [allEntries, safeSpread]
  );

  const flipToSpread = useCallback((dir: 'next' | 'prev', nextIndex: number) => {
    setSpreadIndex(nextIndex);
    setPageTurnAnim(dir);
    if (turnTimerRef.current !== null) window.clearTimeout(turnTimerRef.current);
    turnTimerRef.current = window.setTimeout(() => {
      setPageTurnAnim('none');
      turnTimerRef.current = null;
    }, 280);
  }, []);

  const handlePngUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      const lowerName = file.name.toLowerCase();
      const isSupported =
        file.type === 'image/png' ||
        file.type === 'image/gif' ||
        file.type === 'image/webp' ||
        lowerName.endsWith('.png') ||
        lowerName.endsWith('.gif') ||
        lowerName.endsWith('.webp');
      if (!isSupported) {
        flashStatus('Please upload a PNG, GIF, or WebP image.');
        return;
      }

      try {
        const prepared = await prepareStickerFile(file);
        const label = labelFromStickerFilename(file.name);
        await uploadCustomSticker(prepared.file, {
          label,
          width: prepared.width,
          height: prepared.height,
        });
        setSpreadIndex(0);
        flashStatus(`Added "${label}" to Page 1`);
      } catch (err) {
        flashStatus(err instanceof Error ? err.message : 'Could not upload sticker.');
      }
    },
    [uploadCustomSticker, flashStatus]
  );

  const handleQuickPlace = useCallback(
    async (payload: DraggingStickerPayload) => {
      const result = await placeStickerOnDesktop(payload);
      if (result.ok) {
        flashStatus(`Placed "${payload.label}" on your desktop`);
      } else {
        flashStatus(result.message);
      }
    },
    [flashStatus]
  );

  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  const beginStickerPointerDrag = useCallback(
    (e: React.PointerEvent, payload: DraggingStickerPayload) => {
      if (e.button !== 0) return;
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
      if (activeDesktopStickers.length >= MAX_DESKTOP_STICKERS) {
        flashStatus(`Desktop sticker limit reached (${MAX_DESKTOP_STICKERS} max).`);
        return;
      }

      const startX = e.clientX;
      const startY = e.clientY;
      pendingDragRef.current = { payload, startX, startY, started: false };

      const onMove = (moveEvt: PointerEvent) => {
        const pending = pendingDragRef.current;
        if (!pending || pending.started) return;
        const dist = Math.hypot(
          moveEvt.clientX - pending.startX,
          moveEvt.clientY - pending.startY
        );
        if (dist >= 4) {
          pending.started = true;
          startDrag(pending.payload, moveEvt.clientX, moveEvt.clientY);
          cleanup();
        }
      };

      const onUp = () => {
        const pending = pendingDragRef.current;
        pendingDragRef.current = null;
        cleanup();
        if (pending && !pending.started) {
          void handleQuickPlace(pending.payload);
        }
      };

      const onCancel = () => {
        pendingDragRef.current = null;
        cleanup();
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onCancel, true);
        if (dragCleanupRef.current === cleanup) {
          dragCleanupRef.current = null;
        }
      };

      dragCleanupRef.current = cleanup;
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onCancel, true);
    },
    [activeDesktopStickers.length, flashStatus, handleQuickPlace, startDrag]
  );

  const toggleDocked = useCallback(() => {
    const store = useWindowStore.getState();
    const win = store.windows.find((w) => w.contentType === 'sticker-book');
    if (!win) return;

    if (!isDocked) {
      preDockRectRef.current = {
        position: { ...win.position },
        size: { ...win.size },
      };
      const drawerWidth = Math.min(392, Math.max(344, Math.round(window.innerWidth * 0.31)));
      const menuH = getMenuBarHeight();
      const drawerHeight = Math.max(440, window.innerHeight - menuH - 16);
      store.setWindowGeometries({
        [win.id]: {
          position: { x: Math.max(8, window.innerWidth - drawerWidth - 8), y: 8 },
          size: { width: drawerWidth, height: drawerHeight },
        },
      });
      setIsDocked(true);
    } else {
      const prev = preDockRectRef.current ?? {
        position: { x: 180, y: 38 },
        size: { width: 740, height: 530 },
      };
      store.setWindowGeometries({ [win.id]: prev });
      setIsDocked(false);
    }
  }, [isDocked]);

  const renderStickerSlot = (entry: BookStickerEntry, index: number) => {
    const tilt = TILT_ANGLES[index % TILT_ANGLES.length];

    return (
      <div
        key={entry.key}
        role="button"
        tabIndex={0}
        className={styles.peelSlot}
        style={{ '--tilt': `${tilt}deg` } as React.CSSProperties}
        onPointerDown={(e) => beginStickerPointerDrag(e, entry.payload)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            void handleQuickPlace(entry.payload);
          }
        }}
        title={entry.label}
      >
        {entry.removableId && (
          <button
            type="button"
            className={styles.removeCornerBtn}
            aria-label={`Remove ${entry.label} from Sticker Book`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              void removeCustomSticker(entry.removableId!)
                .then(() => flashStatus(`Removed "${entry.label}"`))
                .catch(() => flashStatus(`Could not remove "${entry.label}"`));
            }}
          >
            ×
          </button>
        )}
        <div className={styles.peelArtwork}>
          <img
            src={entry.src}
            alt={entry.label}
            className={styles.vinylImg}
            draggable={false}
          />
        </div>
        <span className={styles.handwrittenCaption}>{entry.label}</span>
      </div>
    );
  };

  const leftPageNum = formatFolio(safeSpread * 2 + 1);
  const rightPageNum = formatFolio(safeSpread * 2 + 2);
  const canFlipPrev = safeSpread > 0;
  const canFlipNext = safeSpread < totalSpreads - 1;

  return (
    <div className={styles.bookShell} data-theme-immune="true" data-no-drag="true">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/gif,image/webp"
        className={styles.hiddenInput}
        onChange={handlePngUpload}
      />

      {/* Embossed Leather Top Binding Rail */}
      <div className={styles.topRail}>
        <div className={styles.railLeft}>
          <span className={styles.embossedTitle}>Sticker Book</span>
          <button
            type="button"
            className={styles.brassUploadBtn}
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            title="Upload a PNG, GIF, or WebP sticker to Page 1"
          >
            {uploading ? 'Uploading…' : '+ Upload PNG / GIF'}
          </button>
        </div>

        <div className={styles.coverTools}>
          <span
            className={styles.brassCounter}
            title="Stickers currently placed on your desktop"
          >
            {activeDesktopStickers.length}/{MAX_DESKTOP_STICKERS}
          </span>
          <button
            type="button"
            className={styles.brassDockBtn}
            aria-pressed={isDocked}
            onClick={toggleDocked}
            title={
              isDocked
                ? 'Open full two-page book spread'
                : 'Fold to single spiral page on right'
            }
          >
            {isDocked ? '❐ Spread' : '◫ Dock'}
          </button>
        </div>
      </div>

      {/* Stitched Burgundy Leather Hardcover enclosing the Open Book */}
      <div className={styles.leatherCover}>
        <span className={`${styles.cornerBrass} ${styles.cornerTL}`} aria-hidden="true" />
        <span className={`${styles.cornerBrass} ${styles.cornerTR}`} aria-hidden="true" />
        <span className={`${styles.cornerBrass} ${styles.cornerBL}`} aria-hidden="true" />
        <span className={`${styles.cornerBrass} ${styles.cornerBR}`} aria-hidden="true" />

        <div className={styles.ribbonBookmark} aria-hidden="true" />

        <div
          className={`${styles.openBook} ${
            pageTurnAnim === 'next'
              ? styles.turnNext
              : pageTurnAnim === 'prev'
                ? styles.turnPrev
                : ''
          }`}
        >
          {/* ================= LEFT PAGE ================= */}
          <div className={`${styles.page} ${styles.leftPage}`}>
            <div className={styles.pageScroll}>
              <div className={styles.releaseGrid}>
                {leftEntries.map((entry, idx) => renderStickerSlot(entry, idx))}
              </div>
            </div>
            <div className={styles.pageFooter}>
              <span className={styles.pageFolio}>— {leftPageNum} —</span>
            </div>
            {canFlipPrev && (
              <button
                type="button"
                className={styles.pageCurlLeft}
                onClick={() => flipToSpread('prev', safeSpread - 1)}
                aria-label="Flip to previous pages"
                title="Flip back"
              >
                <span className={styles.curlArrowLeft} aria-hidden="true">
                  ◂
                </span>
              </button>
            )}
          </div>

          {/* ================= CENTER SPIRAL SPINE ================= */}
          <div className={styles.spineColumn} aria-hidden="true">
            <div className={styles.spineCrease} />
            <div className={styles.ringStack}>
              {BINDER_RINGS.map((ring) => (
                <div key={ring} className={styles.binderRingUnit}>
                  <span className={styles.punchHoleLeft} />
                  <span className={styles.wireCoil} />
                  <span className={styles.punchHoleRight} />
                </div>
              ))}
            </div>
          </div>

          {/* ================= RIGHT PAGE ================= */}
          <div className={`${styles.page} ${styles.rightPage}`}>
            <div className={styles.pageScroll}>
              <div className={styles.releaseGrid}>
                {rightEntries.map((entry, idx) => renderStickerSlot(entry, idx + 4))}
              </div>
            </div>
            <div className={styles.pageFooter}>
              <span className={styles.pageFolio}>— {rightPageNum} —</span>
            </div>
            {canFlipNext && (
              <button
                type="button"
                className={styles.pageCurlRight}
                onClick={() => flipToSpread('next', safeSpread + 1)}
                aria-label="Flip to next pages"
                title="Flip page"
              >
                <span className={styles.curlArrowRight} aria-hidden="true">
                  ▸
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {statusMessage && (
        <div className={styles.statusToast} role="status" aria-live="polite">
          {statusMessage}
        </div>
      )}
    </div>
  );
}
