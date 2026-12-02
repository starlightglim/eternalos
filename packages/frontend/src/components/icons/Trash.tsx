import { useCallback, useRef } from 'react';
import { TrashEmptyIcon, TrashFullIcon } from './PixelIcons';
import { useAppearanceStore } from '../../stores/appearanceStore';
import { getCSSAssetUrl } from '../../services/api';
import { getBuiltinStickerDataUrl } from '../../utils/decorativeFrames';
import styles from './Trash.module.css';

interface TrashProps {
  isFull: boolean;
  isSelected: boolean;
  isDropTarget: boolean;
  onSelect: () => void;
  onDoubleClick: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
}

/**
 * Trash Icon Component
 * Fixed position in bottom-right corner
 * Shows empty/full state based on contents
 * Acts as a drop target for deleting items
 */
export function Trash({
  isFull,
  isSelected,
  isDropTarget,
  onSelect,
  onDoubleClick,
  onDragOver,
  onDrop,
}: TrashProps) {
  const clickTimeoutRef = useRef<number | null>(null);
  const clickCountRef = useRef(0);
  const trashEmptyToken = useAppearanceStore((s) => s.appearance.designTokens?.['icon.trashEmpty']);
  const trashFullToken = useAppearanceStore((s) => s.appearance.designTokens?.['icon.trashFull']);
  const accentColor = useAppearanceStore((s) => s.appearance.accentColor);
  const borderColor = useAppearanceStore((s) => s.appearance.windowBorderColor);

  const customTrashSrc = (() => {
    const raw = isFull
      ? (typeof trashFullToken === 'string' && trashFullToken.trim() ? trashFullToken : trashEmptyToken)
      : trashEmptyToken;
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const trimmed = raw.trim();
    if (trimmed.startsWith('builtin:')) {
      return getBuiltinStickerDataUrl(trimmed, accentColor, borderColor);
    }
    if (trimmed.startsWith('/api/') || trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
      return getCSSAssetUrl(trimmed);
    }
    return null;
  })();

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();

      clickCountRef.current += 1;

      if (clickCountRef.current === 1) {
        clickTimeoutRef.current = window.setTimeout(() => {
          clickCountRef.current = 0;
          onSelect();
        }, 250);
      } else if (clickCountRef.current === 2) {
        if (clickTimeoutRef.current) {
          clearTimeout(clickTimeoutRef.current);
        }
        clickCountRef.current = 0;
        onDoubleClick();
      }
    },
    [onSelect, onDoubleClick]
  );

  const trashClasses = [
    styles.trash,
    isSelected && styles.selected,
    isDropTarget && styles.dropTarget,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={`${trashClasses} desktopIcon`}
      eos-name="trash"
      eos-type="trash"
      data-selected={isSelected ? 'true' : undefined}
      onClick={handleClick}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div className={styles.iconImage} eos-part="icon">
        {customTrashSrc ? (
          <img
            src={customTrashSrc}
            alt="Trash"
            style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
            draggable={false}
          />
        ) : isFull ? (
          <TrashFullIcon size={40} />
        ) : (
          <TrashEmptyIcon size={40} />
        )}
      </div>
      <div
        className={`${styles.iconLabel} iconLabel ${isSelected ? styles.labelSelected : ''}`}
        eos-part="label"
        data-selected={isSelected ? 'true' : undefined}
      >
        <span>Trash</span>
      </div>
    </div>
  );
}
