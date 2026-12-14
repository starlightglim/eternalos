/**
 * MobileStoryCardModal — Pure Canvas 2D 9:16 (1080x1920) Story Card PNG exporter.
 *
 * Renders the user's live modular mobile board (wallpaper/background color, exact
 * 4-column block coordinates, shapes, colors, photos, folder covers, stickers, and
 * eternalos.me/@username badge) directly to a crisp shareable PNG with zero AI images.
 */

import { useEffect, useState } from 'react';
import type {
  DesktopItem,
  MobileLayoutConfig,
  StickyNoteConfig,
  UserProfile,
} from '../../types';
import { getFileUrl, getWallpaperUrl } from '../../services/api';
import {
  assignBlockCoordinates,
  MOBILE_GRID_COLS,
  resolveMobileStickerSrc,
} from './mobileLayout';
import styles from './MobileSheets.module.css';

interface MobileStoryCardModalProps {
  username: string;
  profile?: UserProfile | null;
  layout: MobileLayoutConfig;
  items: DesktopItem[];
  canvasColor?: string;
  onClose: () => void;
}

const CARD_W = 1080;
const CARD_H = 1920;

function loadCorsImage(rawUrl: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!rawUrl) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!rawUrl.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:')) {
      img.src = rawUrl;
    } else {
      const sep = rawUrl.includes('?') ? '&' : '?';
      img.src = `${rawUrl}${sep}story=1`;
    }
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  fit: 'cover' | 'contain' = 'cover'
) {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const scale =
    fit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
  align: CanvasTextAlign = 'center'
) {
  ctx.textAlign = align;
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  const totalH = lines.length * lineHeight;
  let curY = y - totalH / 2 + lineHeight * 0.72;
  for (let i = 0; i < lines.length; i++) {
    let out = lines[i];
    if (i === lines.length - 1 && words.length > 0 && lines.length === maxLines) {
      while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
        out = out.slice(0, -1);
      }
    }
    ctx.fillText(out, x, curY);
    curY += lineHeight;
  }
}

async function renderStoryCardPng(params: {
  username: string;
  profile?: UserProfile | null;
  layout: MobileLayoutConfig;
  items: DesktopItem[];
  canvasColor?: string;
}): Promise<{ dataUrl: string; blob: Blob }> {
  const { username, profile, layout, items, canvasColor } = params;
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // 1. Background color & optional custom wallpaper
  const bg = canvasColor || profile?.desktopColor || '#6699cc';
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(bg) || bg.startsWith('rgb')) {
    ctx.fillStyle = bg;
  } else {
    ctx.fillStyle = '#6699cc';
  }
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  if (profile?.wallpaper?.startsWith('custom:')) {
    const wallImg = await loadCorsImage(getWallpaperUrl(profile.wallpaper));
    if (wallImg) {
      drawCoverImage(ctx, wallImg, 0, 0, CARD_W, CARD_H, 'cover');
    }
  } else {
    // Subtle nostalgic soft vignette for solid canvases
    const grad = ctx.createLinearGradient(0, 0, 0, CARD_H);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CARD_W, CARD_H);
  }

  // 2. Top handle pill
  const topY = 86;
  const handleText = `@${username}`;
  ctx.font = '700 32px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  const pillW = Math.min(540, ctx.measureText(handleText).width + 64);
  const pillX = 64;
  ctx.save();
  drawRoundedRectPath(ctx, pillX, topY, pillW, 64, 32);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(handleText, pillX + 32, topY + 33);
  ctx.restore();

  // 3. Measure 4-column board frame inside 9:16 card
  const itemById = new Map<string, DesktopItem>();
  for (const it of items) {
    if (!it.isTrashed) itemById.set(it.id, it);
  }

  const placed = assignBlockCoordinates(layout.blocks);
  const maxRow = placed.reduce((acc, b) => Math.max(acc, b.row + b.rowSpan - 1), 4);
  const gapPx = layout.gap === 'tight' ? 16 : layout.gap === 'airy' ? 36 : 24;
  const boardPadX = 64;
  const boardTop = 186;
  const boardMaxH = CARD_H - boardTop - 210;
  const availW = CARD_W - boardPadX * 2;
  const cellFromW = (availW - gapPx * (MOBILE_GRID_COLS - 1)) / MOBILE_GRID_COLS;
  const cellFromH = (boardMaxH - gapPx * Math.max(0, maxRow - 1)) / Math.max(1, maxRow);
  const cell = Math.max(96, Math.min(cellFromW, cellFromH));
  const boardW = cell * MOBILE_GRID_COLS + gapPx * (MOBILE_GRID_COLS - 1);
  const boardLeft = (CARD_W - boardW) / 2;
  const step = cell + gapPx;

  // Preload block images + stickers in parallel
  const imageCache = new Map<string, HTMLImageElement>();
  const urlsToLoad = new Set<string>();
  for (const b of placed) {
    const it = b.itemId ? itemById.get(b.itemId) : undefined;
    if (it?.type === 'image' && it.r2Key) {
      urlsToLoad.add(getFileUrl(it.r2Key));
    }
    if (b.coverImageUrl) {
      const u = resolveMobileStickerSrc(b.coverImageUrl);
      if (u) urlsToLoad.add(u);
    }
  }
  for (const st of layout.stickers ?? []) {
    const u = resolveMobileStickerSrc(st.src);
    if (u) urlsToLoad.add(u);
  }
  await Promise.all(
    Array.from(urlsToLoad).map(async (u) => {
      const loaded = await loadCorsImage(u);
      if (loaded) imageCache.set(u, loaded);
    })
  );

  // 4. Draw each modular block
  for (const b of placed) {
    const it = b.itemId ? itemById.get(b.itemId) : undefined;
    const bx = boardLeft + (b.col - 1) * step;
    const by = boardTop + (b.row - 1) * step;
    const bw = b.colSpan * cell + (b.colSpan - 1) * gapPx;
    const bh = b.rowSpan * cell + (b.rowSpan - 1) * gapPx;
    const cx = bx + bw / 2;
    const cy = by + bh / 2;

    const effStyle =
      b.frameStyle && b.frameStyle !== 'inherit' ? b.frameStyle : layout.themeStyle || 'inherit';
    const defaultFill =
      effStyle === 'retro'
        ? '#d4d7de'
        : effStyle === 'scrapbook'
          ? '#fffaf0'
          : effStyle === 'glass'
            ? 'rgba(255,255,255,0.68)'
            : '#ffffff';
    const defaultText = effStyle === 'scrapbook' ? '#292018' : '#111827';
    const fill =
      b.shape === 'frameless'
        ? 'transparent'
        : b.shape === 'polaroid'
          ? b.bgColor || '#fffdf8'
          : b.bgColor || defaultFill;
    const textCol = b.textColor || (b.shape === 'frameless' ? '#ffffff' : defaultText);
    const borderCol = b.borderColor || (effStyle === 'retro' ? '#2e3340' : 'rgba(15,23,42,0.22)');

    ctx.save();
    ctx.translate(cx, cy);
    if (b.tilt) {
      ctx.rotate((b.tilt * Math.PI) / 180);
    }

    // Determine shape geometry centered at (0, 0)
    const drawW = b.shape === 'circle' ? Math.min(bw, bh) : bw;
    const drawH = b.shape === 'circle' ? Math.min(bw, bh) : bh;
    const ox = -drawW / 2;
    const oy = -drawH / 2;

    const traceShape = () => {
      if (b.shape === 'circle' || b.shape === 'oval') {
        ctx.beginPath();
        ctx.ellipse(0, 0, drawW / 2, drawH / 2, 0, 0, Math.PI * 2);
        ctx.closePath();
      } else {
        const radius =
          b.shape === 'rounded' ? 38 : b.shape === 'window' ? 0 : b.shape === 'polaroid' ? 6 : 8;
        drawRoundedRectPath(ctx, ox, oy, drawW, drawH, radius);
      }
    };

    // Shadow
    if (b.shape !== 'frameless' && b.shadowStyle !== 'none') {
      ctx.save();
      traceShape();
      if (b.shadowStyle === 'hard') {
        ctx.shadowColor = 'rgba(15, 23, 42, 0.85)';
        ctx.shadowOffsetX = 10;
        ctx.shadowOffsetY = 10;
        ctx.shadowBlur = 0;
      } else if (b.shadowStyle === 'glow') {
        ctx.shadowColor = b.accentColor || '#60a5fa';
        ctx.shadowBlur = 34;
      } else {
        ctx.shadowColor = 'rgba(15, 23, 42, 0.24)';
        ctx.shadowOffsetY = 12;
        ctx.shadowBlur = 28;
      }
      ctx.fillStyle = fill === 'transparent' ? 'rgba(255,255,255,0.01)' : fill;
      ctx.fill();
      ctx.restore();
    }

    // Clip to shape & fill
    ctx.save();
    traceShape();
    ctx.clip();

    if (fill !== 'transparent') {
      ctx.fillStyle = fill;
      ctx.fillRect(ox, oy, drawW, drawH);
    }

    // Filter approximation on canvas
    if (b.imageFilter === 'bw') ctx.filter = 'grayscale(1) contrast(1.15)';
    else if (b.imageFilter === 'film') ctx.filter = 'sepia(0.24) contrast(1.06)';
    else if (b.imageFilter === 'crt') ctx.filter = 'contrast(1.18) saturate(1.2)';
    else if (b.imageFilter === 'dreamy') ctx.filter = 'brightness(1.08) saturate(1.25)';

    // Window bar
    let contentTop = oy;
    let contentH = drawH;
    const isMusic =
      b.kind === 'music-deck' ||
      it?.type === 'audio' ||
      (it?.type === 'widget' && it.widgetType === 'music-player');
    const titleLabel =
      b.caption ||
      it?.name ||
      (b.kind === 'music-deck'
        ? 'Music Deck'
        : b.kind === 'heading'
          ? ''
          : b.kind === 'embed'
            ? 'Media Embed'
            : 'Note');

    if (b.shape === 'window' && !isMusic && b.kind !== 'heading') {
      const barH = 44;
      ctx.filter = 'none';
      ctx.fillStyle = b.accentColor || '#1e4ea1';
      ctx.fillRect(ox, oy, drawW, barH);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 22px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(titleLabel.slice(0, 24), ox + 18, oy + barH / 2);
      contentTop += barH;
      contentH -= barH;
    }

    // Polaroid frame padding
    const polPad = b.shape === 'polaroid' ? 16 : 0;
    const polFoot = b.shape === 'polaroid' && b.kind !== 'status' ? 54 : 0;
    const ix = ox + polPad;
    const iy = contentTop + polPad;
    const iw = drawW - polPad * 2;
    const ih = Math.max(24, contentH - polPad - polFoot);

    // Draw content by block type
    if (it?.type === 'image' && it.r2Key) {
      const img = imageCache.get(getFileUrl(it.r2Key));
      if (img) {
        drawCoverImage(ctx, img, ix, iy, iw, ih, b.objectFit || 'cover');
      }
    } else if (it?.type === 'folder' && b.coverImageUrl) {
      const coverUrl = resolveMobileStickerSrc(b.coverImageUrl);
      const img = coverUrl ? imageCache.get(coverUrl) : undefined;
      if (img) {
        drawCoverImage(ctx, img, ix, iy, iw, ih, b.objectFit || 'cover');
      }
      ctx.filter = 'none';
      drawRoundedRectPath(ctx, ox + drawW * 0.14, oy + drawH - 56, drawW * 0.72, 38, 19);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(titleLabel.slice(0, 18), 0, oy + drawH - 37);
    } else if (isMusic) {
      ctx.filter = 'none';
      ctx.fillStyle = b.bgColor || '#14171f';
      ctx.fillRect(ox, oy, drawW, drawH);
      ctx.fillStyle = b.accentColor || '#00ff66';
      ctx.font = '700 26px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText((titleLabel || 'NOW PLAYING').slice(0, 26), ox + 26, oy + drawH * 0.36);
      // Crisp equalizer bars
      const bars = 12;
      const barW = Math.max(8, (drawW - 52 - (bars - 1) * 8) / bars);
      for (let i = 0; i < bars; i++) {
        const hRatio = 0.25 + ((Math.sin(i * 1.4) + 1) / 2) * 0.55;
        const bhBar = Math.max(12, drawH * 0.32 * hRatio);
        ctx.fillStyle = b.accentColor || '#00ff66';
        ctx.fillRect(ox + 26 + i * (barW + 8), oy + drawH - 26 - bhBar, barW, bhBar);
      }
    } else if (b.kind === 'heading') {
      ctx.filter = 'none';
      const fSize = Math.round((b.fontSize ?? 22) * 2.1);
      ctx.fillStyle = textCol;
      ctx.font = `800 ${fSize}px ${b.fontFamily === 'serif' ? 'Georgia, serif' : b.fontFamily === 'mono' || b.fontFamily === 'retro' ? 'monospace' : '-apple-system, BlinkMacSystemFont, sans-serif'}`;
      drawWrappedText(
        ctx,
        b.caption || '',
        0,
        0,
        drawW - 36,
        fSize * 1.2,
        3,
        b.textAlign || 'center'
      );
    } else if (b.kind === 'status') {
      ctx.filter = 'none';
      ctx.fillStyle = textCol;
      const fSize = Math.round((b.fontSize ?? 11) * 2.2);
      ctx.font = `700 ${fSize}px -apple-system, BlinkMacSystemFont, Inter, sans-serif`;
      drawWrappedText(
        ctx,
        b.caption || '',
        0,
        0,
        drawW - 32,
        fSize * 1.32,
        5,
        b.textAlign || 'center'
      );
    } else if (it?.type === 'widget' && it.widgetType === 'sticky-note') {
      ctx.filter = 'none';
      const cfg = it.widgetConfig as StickyNoteConfig | undefined;
      ctx.fillStyle = b.bgColor || cfg?.color || '#fff49c';
      ctx.fillRect(ix, iy, iw, ih);
      ctx.fillStyle = b.textColor || '#1f1b10';
      ctx.font = '600 25px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
      const txt = cfg?.text && cfg.text.trim() !== 'Tap to write…' ? cfg.text : '';
      drawWrappedText(ctx, txt, 0, iy + ih / 2, iw - 36, 34, 6, 'center');
    } else {
      ctx.filter = 'none';
      ctx.fillStyle = textCol;
      ctx.font = '700 26px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
      drawWrappedText(ctx, titleLabel, 0, iy + ih / 2, iw - 28, 34, 3, 'center');
    }

    ctx.filter = 'none';

    // Polaroid caption foot
    if (polFoot > 0) {
      ctx.fillStyle = b.textColor || '#33302c';
      ctx.font = '600 24px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(titleLabel.slice(0, 22), 0, oy + drawH - polFoot / 2);
    }

    ctx.restore();

    // Outer border
    if (b.shape !== 'frameless' && borderCol !== 'transparent') {
      traceShape();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.restore();
  }

  // 5. Draw placed stickers
  for (const st of layout.stickers ?? []) {
    const u = resolveMobileStickerSrc(st.src);
    const img = u ? imageCache.get(u) : undefined;
    if (!img) continue;
    const sx = boardLeft + (st.x / 100) * boardW;
    const sy =
      typeof st.anchorRow === 'number'
        ? boardTop + st.anchorRow * step
        : boardTop + (st.y / 100) * (maxRow * step);
    const sz = Math.round(st.size * (cell / 82));
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate((st.rotation * Math.PI) / 180);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    drawCoverImage(ctx, img, -sz / 2, -sz / 2, sz, sz, 'contain');
    ctx.restore();
  }

  // 6. Clean footer URL watermark badge
  const footerY = CARD_H - 122;
  const badgeText = `eternalos.me/@${username}`;
  ctx.font = '700 32px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  const badgeW = Math.min(820, ctx.measureText(badgeText).width + 88);
  const badgeX = (CARD_W - badgeW) / 2;
  ctx.save();
  drawRoundedRectPath(ctx, badgeX, footerY, badgeW, 70, 35);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, CARD_W / 2, footerY + 36);
  ctx.restore();

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Could not encode PNG'));
    }, 'image/png');
  });

  return { dataUrl, blob };
}

export function MobileStoryCardModal({
  username,
  profile,
  layout,
  items,
  canvasColor,
  onClose,
}: MobileStoryCardModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pngBlob, setPngBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void renderStoryCardPng({ username, profile, layout, items, canvasColor })
      .then((res) => {
        if (cancelled) return;
        setError(null);
        setPreviewUrl(res.dataUrl);
        setPngBlob(res.blob);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not render story card.');
      });
    return () => {
      cancelled = true;
    };
  }, [username, profile, layout, items, canvasColor]);

  const handleDownload = () => {
    if (!previewUrl) return;
    const link = document.createElement('a');
    link.href = previewUrl;
    link.download = `${username || 'eternalos'}-story-card.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setStatus('Saved 9:16 PNG');
  };

  const handleShare = async () => {
    if (!pngBlob) return;
    const file = new File([pngBlob], `${username || 'eternalos'}-story-card.png`, {
      type: 'image/png',
    });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: `@${username} on EternalOS`,
          text: `Check out my room on eternalos.me/@${username}`,
        });
        setStatus('Shared!');
        return;
      } catch {
        // User cancelled or browser rejected
      }
    }
    handleDownload();
  };

  return (
    <div className={styles.backdrop} onClick={onClose} data-theme-immune="true">
      <div
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-label="9:16 Story Card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.handle} aria-hidden="true" />
        <header className={styles.header}>
          <span className={styles.title}>9:16 Story Card</span>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className={styles.body}>
          {error ? (
            <div className={styles.errorBox} role="alert">{error}</div>
          ) : previewUrl ? (
            <div className={styles.storyPreviewWrap}>
              <img
                src={previewUrl}
                alt={`@${username} 9:16 Story Card`}
                className={styles.storyPreviewImg}
              />
            </div>
          ) : (
            <div className={styles.storyPreviewLoading}>Rendering 1080×1920 PNG…</div>
          )}
          {status && <p className={styles.mutedHint}>{status}</p>}
        </div>

        <footer className={styles.footer}>
          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={!previewUrl}
            onClick={handleDownload}
          >
            Download PNG
          </button>
          <button
            type="button"
            className={styles.primaryBtn}
            disabled={!pngBlob}
            onClick={() => void handleShare()}
          >
            Share to Story
          </button>
        </footer>
      </div>
    </div>
  );
}
