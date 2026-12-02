/**
 * WindowChrome — Unified chrome component that switches CSS based on variant.
 * Uses a single stable component type to avoid React remounting children.
 */

import type React from 'react';
import type { WindowChromeSlotProps } from '../../slots';
import { useAppearanceStore } from '../../../stores/appearanceStore';
import { getCSSAssetUrl } from '../../../services/api';
import {
  buildWindowFrameBorderImage,
  getBuiltinStickerDataUrl,
  type WindowFramePattern,
} from '../../../utils/decorativeFrames';
import { variantRegistry } from '../../registry';
import styles from './WindowChrome.module.css';

const VARIANT_CLASS: Record<string, string> = {
  beveled: styles.beveled,
  flat: styles.flat,
  floating: styles.floating,
  sprite: styles.sprite,
};

const PATTERN_FRAMES = new Set<WindowFramePattern>(['hearts', 'bows', 'stars', 'lace', 'checker', 'sparkles']);

export function WindowChrome({
  windowRef,
  windowId,
  collapsed,
  minimized,
  position,
  size,
  zIndex,
  contentType,
  contentId,
  eosName,
  eosType,
  eosExtension,
  eosFolder,
  onPointerDown,
  onPointerCancel,
  onLostPointerCapture,
  titleId,
  frameless,
  styleOverride,
  children,
}: WindowChromeSlotProps) {
  const variantId = useAppearanceStore(
    (s) => s.appearance.variants?.['window.chrome'] ?? variantRegistry.getDefault('window.chrome')
  );
  const stickerRaw = useAppearanceStore((s) => s.appearance.designTokens?.['window.sticker']);
  const stickerPosRaw = useAppearanceStore((s) => s.appearance.designTokens?.['window.sticker.position']);
  const stickerSizeRaw = useAppearanceStore((s) => s.appearance.designTokens?.['window.sticker.size']);
  const accentColor = useAppearanceStore((s) => s.appearance.accentColor);
  const borderColor = useAppearanceStore((s) => s.appearance.windowBorderColor);
  const titleBarBg = useAppearanceStore((s) => s.appearance.titleBarBgColor);
  const windowBg = useAppearanceStore((s) => s.appearance.windowBgColor);

  const effectiveStickerRaw =
    styleOverride?.sticker === 'none'
      ? ''
      : styleOverride?.sticker && styleOverride.sticker !== 'default'
        ? styleOverride.sticker
        : stickerRaw;

  const stickerUrl = (() => {
    if (frameless || minimized || collapsed || typeof effectiveStickerRaw !== 'string' || !effectiveStickerRaw.trim()) {
      return null;
    }
    const trimmed = effectiveStickerRaw.trim();
    if (trimmed.startsWith('builtin:')) {
      return getBuiltinStickerDataUrl(trimmed, accentColor, borderColor);
    }
    if (trimmed.startsWith('/api/') || trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
      return getCSSAssetUrl(trimmed);
    }
    return null;
  })();

  const stickerPos =
    stickerPosRaw === 'bottom-left' ||
    stickerPosRaw === 'top-right' ||
    stickerPosRaw === 'top-left'
      ? stickerPosRaw
      : 'bottom-right';
  const stickerSize = Math.max(22, Math.min(72, Number(stickerSizeRaw) || 38));

  const frameOverride = styleOverride?.frame;
  const isPatternOverride = Boolean(frameOverride && PATTERN_FRAMES.has(frameOverride as WindowFramePattern));
  const patternBorderImg = isPatternOverride
    ? buildWindowFrameBorderImage(frameOverride as WindowFramePattern, {
        accent: accentColor,
        border: borderColor,
        bg: titleBarBg ?? windowBg,
      })
    : null;

  const variantClass = VARIANT_CLASS[variantId] ?? VARIANT_CLASS.beveled;

  const windowClasses = [
    styles.window,
    'window',
    variantClass,
    stickerUrl && styles.hasSticker,
    minimized && styles.minimized,
    collapsed && styles.collapsed,
    frameless && styles.frameless,
    frameOverride === 'frameless' && styles.overrideFrameless,
    frameOverride === 'polaroid' && styles.overridePolaroid,
    isPatternOverride && styles.overridePattern,
  ]
    .filter(Boolean)
    .join(' ');

  const inlineStyle: React.CSSProperties & Record<string, string | number | undefined> = {
    left: position.x,
    top: position.y,
    width: size.width,
    height: size.height,
    // Keep all open windows cleanly above desktop icons (2) and wallpaper stickers (1..90)
    zIndex: 100 + zIndex,
    ...(styleOverride?.tilt ? { transform: `rotate(${styleOverride.tilt}deg)` } : {}),
    ...(patternBorderImg
      ? {
          borderStyle: 'solid',
          borderWidth: 13,
          borderImageSource: patternBorderImg,
          borderImageSlice: 16,
          borderImageRepeat: 'round',
          borderRadius: 0,
          overflow: 'visible',
          '--eos-sticker-offset': '-22px',
        }
      : {}),
  };

  return (
    <div
      ref={windowRef}
      className={windowClasses}
      // Windows are non-modal dialogs named by their title.
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      data-window-id={windowId}
      data-content-id={contentId}
      data-content-type={contentType}
      {...(frameless ? { 'data-frameless': '' } : {})}
      {...(frameOverride && frameOverride !== 'default' ? { 'data-window-frame': frameOverride } : {})}
      {...(stickerUrl ? { 'data-has-sticker': 'true' } : {})}
      eos-name={eosName}
      eos-type={eosType}
      {...(eosExtension ? { 'eos-extension': eosExtension } : {})}
      {...(eosFolder ? { 'eos-folder': eosFolder } : {})}
      style={inlineStyle}
      onPointerDown={onPointerDown}
      onPointerCancel={onPointerCancel}
      onLostPointerCapture={onLostPointerCapture}
    >
      <div className={`${styles.windowInner} windowInner`}>
        {children}
      </div>
      {stickerUrl && (
        <img
          src={stickerUrl}
          alt=""
          aria-hidden="true"
          className={`${styles.windowSticker} ${styles[`sticker_${stickerPos}`]}`}
          style={{ width: stickerSize, height: stickerSize }}
          draggable={false}
        />
      )}
    </div>
  );
}
