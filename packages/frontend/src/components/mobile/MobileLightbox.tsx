/**
 * MobileLightbox — Fullscreen touch-swipeable photo viewer for mobile board & folders.
 */

import { useEffect, useRef, useState } from 'react';
import type { DesktopItem } from '../../types';
import { getFileUrl } from '../../services/api';
import styles from './MobileLightbox.module.css';

interface MobileLightboxProps {
  images: DesktopItem[];
  initialIndex: number;
  onClose: () => void;
}

export function MobileLightbox({ images, initialIndex, onClose }: MobileLightboxProps) {
  const [index, setIndex] = useState(() =>
    Math.max(0, Math.min(images.length - 1, initialIndex))
  );
  const touchStartX = useRef<number | null>(null);

  const current = images[index];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && index < images.length - 1) setIndex((i) => i + 1);
      if (e.key === 'ArrowLeft' && index > 0) setIndex((i) => i - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, images.length, onClose]);

  if (!current || !current.r2Key) return null;

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label={current.name}
      data-theme-immune="true"
      onClick={onClose}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
        touchStartX.current = null;
        if (dx < -45 && index < images.length - 1) setIndex((i) => i + 1);
        else if (dx > 45 && index > 0) setIndex((i) => i - 1);
      }}
    >
      <div className={styles.topBar} onClick={(e) => e.stopPropagation()}>
        <span className={styles.counter}>
          {images.length > 1 ? `${index + 1} / ${images.length}` : current.name}
        </span>
        <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close photo">
          ×
        </button>
      </div>

      <div className={styles.stage} onClick={(e) => e.stopPropagation()}>
        {images.length > 1 && index > 0 && (
          <button
            type="button"
            className={`${styles.navBtn} ${styles.navLeft}`}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            aria-label="Previous photo"
          >
            ‹
          </button>
        )}

        <img
          src={getFileUrl(current.r2Key)}
          alt={current.name}
          className={styles.photo}
          draggable={false}
        />

        {images.length > 1 && index < images.length - 1 && (
          <button
            type="button"
            className={`${styles.navBtn} ${styles.navRight}`}
            onClick={() => setIndex((i) => Math.min(images.length - 1, i + 1))}
            aria-label="Next photo"
          >
            ›
          </button>
        )}
      </div>

      <div className={styles.captionBar} onClick={(e) => e.stopPropagation()}>
        <span className={styles.caption}>{current.name}</span>
      </div>
    </div>
  );
}
