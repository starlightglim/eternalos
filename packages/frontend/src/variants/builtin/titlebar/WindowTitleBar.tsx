/**
 * WindowTitleBar — Unified title bar that switches CSS based on variant.
 * Uses a single stable component type to avoid React remounting children.
 */

import type { TitleBarSlotProps } from '../../slots';
import { useAppearanceStore } from '../../../stores/appearanceStore';
import { variantRegistry } from '../../registry';
import styles from './WindowTitleBar.module.css';

const VARIANT_CLASS: Record<string, string> = {
  classic: styles.classic,
  flat: styles.flat,
  gradient: styles.gradient,
  sprite: styles.sprite,
};

export function WindowTitleBar({
  title,
  titleId,
  isActive,
  collapsed,
  styleOverride,
  onDragStart,
  onDragMove,
  onDragEnd,
  onKeyDown,
  onFocus,
  onContextMenu,
  children,
}: TitleBarSlotProps) {
  const globalVariantId = useAppearanceStore(
    (s) => s.appearance.variants?.['window.titleBar'] ?? variantRegistry.getDefault('window.titleBar')
  );
  const buttonsVariant = useAppearanceStore(
    (s) => s.appearance.variants?.['window.buttons'] ?? variantRegistry.getDefault('window.buttons')
  );
  const stripesToken = useAppearanceStore(
    (s) => s.appearance.designTokens?.['window.titleBar.stripes']
  );

  const overrideStyle = styleOverride?.titleBarStyle;
  const variantId =
    overrideStyle === 'classic' || overrideStyle === 'flat' || overrideStyle === 'gradient'
      ? overrideStyle
      : globalVariantId;

  const variantClass = VARIANT_CLASS[variantId] ?? VARIANT_CLASS.classic;

  const wrapperClass = [
    variantClass,
    !isActive && styles.inactive,
    collapsed && styles.collapsed,
  ].filter(Boolean).join(' ');

  const showStripes =
    overrideStyle === 'classic'
      ? isActive
      : overrideStyle === 'flat' || overrideStyle === 'gradient'
        ? false
        : isActive && (stripesToken === true || (stripesToken !== false && variantId === 'classic'));

  return (
    <div className={wrapperClass}>
      <div
        className={`${styles.titleBar} titleBar`}
        eos-part="titlebar"
        data-buttons={buttonsVariant}
        // Keyboard surface for the window: Tab reaches the title bar, the
        // arrow keys move/resize, Escape returns to the content, and the
        // close/zoom/collapse controls inside are Tab-reachable buttons.
        tabIndex={0}
        role="toolbar"
        aria-label={title}
        onPointerDown={onDragStart}
        onPointerMove={onDragMove}
        onPointerUp={onDragEnd}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        onContextMenu={onContextMenu}
      >
        {/* Window buttons injected as children */}
        {children}

        {/* Stripes (only for classic variant, only when active) */}
        {showStripes && <div className={`${styles.titleBarStripes} titleBarStripes`} />}

        {/* Title Text */}
        <span id={titleId} className={`${styles.titleText} titleText`} eos-part="title">{title}</span>
      </div>
    </div>
  );
}
