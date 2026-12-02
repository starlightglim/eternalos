/**
 * TextButtons — Unicode text character buttons (× − □).
 */

import type { WindowButtonsSlotProps } from '../../slots';
import type { VariantContext } from '../../types';
import { useAppearanceStore } from '../../../stores/appearanceStore';
import { activateButton } from './buttonKeyboard';
import styles from './TextButtons.module.css';

export function TextButtons({
  isActive,
  onClose,
  onZoom,
  onCollapse,
}: WindowButtonsSlotProps & VariantContext) {
  const closeChar = useAppearanceStore((s) => s.appearance.designTokens?.['window.buttons.closeChar']);
  const zoomChar = useAppearanceStore((s) => s.appearance.designTokens?.['window.buttons.zoomChar']);
  const collapseChar = useAppearanceStore((s) => s.appearance.designTokens?.['window.buttons.collapseChar']);

  const closeLabel = typeof closeChar === 'string' && closeChar.trim() ? closeChar.trim().slice(0, 4) : '×';
  const zoomLabel = typeof zoomChar === 'string' && zoomChar.trim() ? zoomChar.trim().slice(0, 4) : '□';
  const collapseLabel = typeof collapseChar === 'string' && collapseChar.trim() ? collapseChar.trim().slice(0, 4) : '−';

  const wrapperClass = !isActive ? styles.inactive : undefined;

  return (
    <div className={`${styles.buttonGroup} ${wrapperClass ?? ''}`}>
      <div
        className={`${styles.btn} collapseBox`}
        eos-part="collapse"
        role="button"
        tabIndex={0}
        aria-label="Collapse"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onCollapse}
        onKeyDown={(e) => activateButton(e, onCollapse)}
      >
        {collapseLabel}
      </div>
      <div
        className={`${styles.btn} zoomBox`}
        eos-part="zoom"
        role="button"
        tabIndex={0}
        aria-label="Zoom"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onZoom}
        onKeyDown={(e) => activateButton(e, onZoom)}
      >
        {zoomLabel}
      </div>
      <div
        className={`${styles.btn} closeBox`}
        eos-part="close"
        role="button"
        tabIndex={0}
        aria-label="Close"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onClose}
        onKeyDown={(e) => activateButton(e, onClose)}
      >
        {closeLabel}
      </div>
    </div>
  );
}
