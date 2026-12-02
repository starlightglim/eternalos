/**
 * StickerCreatorStudio — Built-in Die-Cut Sticker Maker inside Sticker Book.
 *
 * Supports:
 *   - Freehand drawing on a 256×256 transparent canvas (brush, eraser, color palette, undo)
 *   - Quick emoji / short text stamp onto the canvas
 *   - Image upload with die-cut shape crops (Original, Circle, Rounded, Heart, Star)
 *   - Automatic white vinyl die-cut border + drop shadow rendering
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './StickerBook.module.css';

type CreatorMode = 'draw' | 'upload';
type CropShape = 'original' | 'circle' | 'rounded' | 'heart' | 'star';

const CANVAS_SIZE = 256;

const INK_SWATCHES = [
  '#1f2937',
  '#ef4444',
  '#f97316',
  '#facc15',
  '#22c55e',
  '#38bdf8',
  '#6366f1',
  '#ec4899',
  '#a855f7',
  '#ffffff',
];

const BRUSH_SIZES = [
  { label: 'S', size: 5 },
  { label: 'M', size: 11 },
  { label: 'L', size: 20 },
];

const QUICK_EMOJIS = ['✨', '🌸', '💿', '⚡', '🦋', '🍓', '🎧', '🌙'];

interface StickerCreatorStudioProps {
  onSaveSticker: (label: string, dataUrl: string, placeImmediately: boolean) => Promise<void>;
}

function drawShapeClipPath(ctx: CanvasRenderingContext2D, shape: CropShape, pad: number, size: number) {
  const s = size - pad * 2;
  const cx = size / 2;
  const cy = size / 2;
  const r = s / 2;

  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  } else if (shape === 'rounded') {
    const rad = Math.round(s * 0.22);
    ctx.roundRect(pad, pad, s, s, rad);
  } else if (shape === 'heart') {
    ctx.moveTo(cx, pad + s * 0.92);
    ctx.bezierCurveTo(pad - s * 0.08, pad + s * 0.62, pad, pad + s * 0.16, cx - r * 0.5, pad + s * 0.16);
    ctx.bezierCurveTo(cx - r * 0.16, pad + s * 0.16, cx, pad + s * 0.34, cx, pad + s * 0.38);
    ctx.bezierCurveTo(cx, pad + s * 0.34, cx + r * 0.16, pad + s * 0.16, cx + r * 0.5, pad + s * 0.16);
    ctx.bezierCurveTo(size - pad, pad + s * 0.16, size - pad + s * 0.08, pad + s * 0.62, cx, pad + s * 0.92);
  } else if (shape === 'star') {
    const spikes = 5;
    const outerR = r;
    const innerR = r * 0.48;
    let rot = -Math.PI / 2;
    const step = Math.PI / spikes;
    ctx.moveTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    for (let i = 0; i < spikes; i++) {
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    }
  } else {
    ctx.rect(pad, pad, s, s);
  }
  ctx.closePath();
}

/**
 * Render final transparent PNG with optional white vinyl die-cut border.
 */
function buildFinalStickerPng(sourceCanvas: HTMLCanvasElement, addDieCutBorder: boolean): string {
  if (!addDieCutBorder) {
    return sourceCanvas.toDataURL('image/png');
  }

  const out = document.createElement('canvas');
  out.width = CANVAS_SIZE;
  out.height = CANVAS_SIZE;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas.toDataURL('image/png');

  // Build pure-white alpha silhouette of the artwork
  const mask = document.createElement('canvas');
  mask.width = CANVAS_SIZE;
  mask.height = CANVAS_SIZE;
  const mctx = mask.getContext('2d');
  if (!mctx) return sourceCanvas.toDataURL('image/png');

  mctx.drawImage(sourceCanvas, 0, 0);
  mctx.globalCompositeOperation = 'source-in';
  mctx.fillStyle = '#ffffff';
  mctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  // Stamp the white silhouette radially to create a smooth vinyl die-cut outline
  const borderRadius = 8;
  const steps = 16;
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.24)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    ctx.drawImage(
      mask,
      Math.cos(angle) * borderRadius,
      Math.sin(angle) * borderRadius
    );
  }
  ctx.restore();

  // Crisp inner white fill without shadow, then original art on top
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    ctx.drawImage(
      mask,
      Math.cos(angle) * (borderRadius - 1),
      Math.sin(angle) * (borderRadius - 1)
    );
  }
  ctx.drawImage(sourceCanvas, 0, 0);
  return out.toDataURL('image/png');
}

function isCanvasEmpty(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return true;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 3; i < data.length; i += 16) {
    if (data[i] > 10) return false;
  }
  return true;
}

export function StickerCreatorStudio({ onSaveSticker }: StickerCreatorStudioProps) {
  const [mode, setMode] = useState<CreatorMode>('draw');
  const [name, setName] = useState('');
  const [color, setColor] = useState('#ec4899');
  const [brushSize, setBrushSize] = useState(11);
  const [isEraser, setIsEraser] = useState(false);
  const [dieCutBorder, setDieCutBorder] = useState(true);
  const [stampText, setStampText] = useState('');
  const [cropShape, setCropShape] = useState<CropShape>('circle');
  const [uploadedImg, setUploadedImg] = useState<HTMLImageElement | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [hasContent, setHasContent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);

  const pushUndo = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    undoStackRef.current.push(ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE));
    if (undoStackRef.current.length > 20) {
      undoStackRef.current.shift();
    }
    setCanUndo(undoStackRef.current.length > 0);
  }, []);

  const renderUploadedToCanvas = useCallback(
    (img: HTMLImageElement, shape: CropShape) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      const pad = 16;
      const box = CANVAS_SIZE - pad * 2;
      ctx.save();
      drawShapeClipPath(ctx, shape, pad, CANVAS_SIZE);
      ctx.clip();
      const scale = Math.max(box / img.naturalWidth, box / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      ctx.drawImage(img, (CANVAS_SIZE - drawW) / 2, (CANVAS_SIZE - drawH) / 2, drawW, drawH);
      ctx.restore();
      setHasContent(true);
      setError(null);
    },
    []
  );

  useEffect(() => {
    if (mode === 'upload' && uploadedImg) {
      renderUploadedToCanvas(uploadedImg, cropShape);
    }
  }, [cropShape, mode, renderUploadedToCanvas, uploadedImg]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CANVAS_SIZE,
      y: ((e.clientY - rect.top) / rect.height) * CANVAS_SIZE,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'draw') return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    pushUndo();
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    lastPointRef.current = pt;

    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    setHasContent(true);
    setError(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || mode !== 'draw') return;
    const pt = getCanvasPoint(e);
    const prev = lastPointRef.current ?? pt;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
    ctx.strokeStyle = color;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.restore();
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleStampGlyph = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    pushUndo();
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = trimmed.length <= 2 ? 124 : trimmed.length <= 5 ? 64 : 42;
    ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.fillStyle = color;
    ctx.fillText(trimmed.slice(0, 12), CANVAS_SIZE / 2, CANVAS_SIZE / 2 + 4);
    ctx.restore();
    setHasContent(true);
    setError(null);
    if (!name.trim()) setName(trimmed.slice(0, 18));
  };

  const handleUndo = () => {
    const prev = undoStackRef.current.pop();
    const ctx = canvasRef.current?.getContext('2d');
    if (prev && ctx) {
      ctx.putImageData(prev, 0, 0);
      setHasContent(!isCanvasEmpty(canvasRef.current!));
    }
    setCanUndo(undoStackRef.current.length > 0);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    pushUndo();
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    setUploadedImg(null);
    setHasContent(false);
  };

  const handleUploadFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please pick a PNG, JPG, GIF, or WebP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setUploadedImg(img);
        if (!name.trim()) {
          setName(file.name.replace(/\.[^.]+$/, '').slice(0, 24));
        }
        renderUploadedToCanvas(img, cropShape);
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (placeImmediately: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas || isCanvasEmpty(canvas)) {
      setError('Draw something, stamp an emoji, or upload an image first!');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const dataUrl = buildFinalStickerPng(canvas, dieCutBorder);
      const label = name.trim() || 'My Sticker';
      await onSaveSticker(label, dataUrl, placeImmediately);
      // Reset canvas for next sticker
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      undoStackRef.current = [];
      setCanUndo(false);
      setUploadedImg(null);
      setHasContent(false);
      setName('');
      setStampText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save sticker.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.creatorWrap}>
      <div className={styles.creatorModeRow}>
        <button
          type="button"
          className={styles.modePill}
          aria-pressed={mode === 'draw'}
          onClick={() => setMode('draw')}
        >
          ✎ Draw / Stamp
        </button>
        <button
          type="button"
          className={styles.modePill}
          aria-pressed={mode === 'upload'}
          onClick={() => setMode('upload')}
        >
          ⬆ Photo Cutout
        </button>
        <label className={styles.dieCutToggle}>
          <input
            type="checkbox"
            checked={dieCutBorder}
            onChange={(e) => setDieCutBorder(e.target.checked)}
          />
          <span>White vinyl border</span>
        </label>
      </div>

      <div className={styles.creatorWorkspace}>
        <div className={styles.canvasFrame}>
          <canvas
            ref={canvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            className={`${styles.drawCanvas} ${dieCutBorder ? styles.drawCanvasDieCut : ''}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />
        </div>

        <div className={styles.creatorControls}>
          {mode === 'draw' ? (
            <>
              <div className={styles.controlSection}>
                <span className={styles.controlLabel}>Ink</span>
                <div className={styles.swatchRow}>
                  {INK_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      className={styles.swatchBtn}
                      aria-label={`Color ${swatch}`}
                      aria-pressed={!isEraser && color === swatch}
                      style={{ background: swatch }}
                      onClick={() => {
                        setIsEraser(false);
                        setColor(swatch);
                      }}
                    />
                  ))}
                  <label className={styles.customColorBtn} title="Pick custom ink color">
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => {
                        setIsEraser(false);
                        setColor(e.target.value);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className={styles.controlSection}>
                <span className={styles.controlLabel}>Brush</span>
                <div className={styles.inlineRow}>
                  {BRUSH_SIZES.map((b) => (
                    <button
                      key={b.label}
                      type="button"
                      className={styles.smallBtn}
                      aria-pressed={!isEraser && brushSize === b.size}
                      onClick={() => {
                        setIsEraser(false);
                        setBrushSize(b.size);
                      }}
                    >
                      {b.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={styles.smallBtn}
                    aria-pressed={isEraser}
                    onClick={() => setIsEraser((v) => !v)}
                  >
                    Eraser
                  </button>
                  <button
                    type="button"
                    className={styles.smallBtn}
                    disabled={!canUndo}
                    onClick={handleUndo}
                  >
                    Undo
                  </button>
                  <button type="button" className={styles.smallBtn} onClick={handleClear}>
                    Clear
                  </button>
                </div>
              </div>

              <div className={styles.controlSection}>
                <span className={styles.controlLabel}>Quick Stamp</span>
                <div className={styles.emojiRow}>
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      className={styles.emojiBtn}
                      onClick={() => handleStampGlyph(em)}
                      title={`Stamp ${em}`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <div className={styles.stampInputRow}>
                  <input
                    type="text"
                    value={stampText}
                    onChange={(e) => setStampText(e.target.value)}
                    placeholder="Word or emoji…"
                    maxLength={12}
                    className={styles.textField}
                  />
                  <button
                    type="button"
                    className={styles.smallBtn}
                    disabled={!stampText.trim()}
                    onClick={() => handleStampGlyph(stampText)}
                  >
                    Stamp
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                className={styles.hiddenInput}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) handleUploadFile(file);
                }}
              />
              <button
                type="button"
                className={styles.uploadDropBtn}
                onClick={() => uploadInputRef.current?.click()}
              >
                {uploadedImg ? 'Choose Different Image…' : 'Choose Photo or PNG…'}
              </button>

              <div className={styles.controlSection}>
                <span className={styles.controlLabel}>Die-Cut Shape</span>
                <div className={styles.inlineRow}>
                  {(
                    [
                      ['original', 'Full'],
                      ['circle', 'Circle'],
                      ['rounded', 'Rounded'],
                      ['heart', 'Heart'],
                      ['star', 'Star'],
                    ] as Array<[CropShape, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={styles.smallBtn}
                      aria-pressed={cropShape === id}
                      onClick={() => setCropShape(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className={styles.controlSection}>
            <span className={styles.controlLabel}>Sticker Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Lucky Star"
              maxLength={28}
              className={styles.textField}
            />
          </div>

          {error && (
            <div className={styles.errorBanner} role="alert">
              {error}
            </div>
          )}

          <div className={styles.creatorActions}>
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={saving || !hasContent}
              onClick={() => void handleSave(false)}
            >
              {saving ? 'Saving…' : 'Save to Book'}
            </button>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={saving || !hasContent}
              onClick={() => void handleSave(true)}
            >
              {saving ? 'Placing…' : 'Save & Place'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
