/**
 * CSSElementPicker - Visual element picker for CSS targeting
 *
 * When activated via the Custom CSS Studio, renders a full-viewport overlay with
 * crosshair cursor. Recognizes:
 *   1. Semantic `eos-part` attributes (titlebar, title, close, zoom, collapse,
 *      content, icon, label, menubar, dock, conky)
 *   2. Known plain classes (.window, .menu-bar, .desktop-dock, .desktop-icon, etc.)
 *   3. Item containers with `eos-name`, `eos-type`, `eos-extension`, `eos-folder`
 *
 * Hovering highlights the exact element with live pixel dimensions. Clicking
 * opens a selector chooser popover with clean, verified selectors.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useCSSPickerStore } from '../../stores/cssPickerStore';
import styles from './CSSElementPicker.module.css';

const KNOWN_CLASS_TO_SELECTOR: Record<string, { selector: string; label: string }> = {
  window: { selector: '.window', label: 'Window' },
  titleBar: { selector: '[eos-part="titlebar"]', label: 'Title bar' },
  titleText: { selector: '[eos-part="title"]', label: 'Title text' },
  titleBarStripes: { selector: '.title-bar-stripes', label: 'Title bar stripes' },
  windowContent: { selector: '[eos-part="content"]', label: 'Window content' },
  closeBox: { selector: '[eos-part="close"]', label: 'Close button' },
  zoomBox: { selector: '[eos-part="zoom"]', label: 'Zoom button' },
  collapseBox: { selector: '[eos-part="collapse"]', label: 'Collapse button' },
  resizeHandle: { selector: '.resize-handle', label: 'Resize handle' },
  desktopIcon: { selector: '.desktop-icon', label: 'Desktop icon' },
  iconLabel: { selector: '.icon-label', label: 'Icon label' },
  menuBar: { selector: '.menu-bar', label: 'Menu bar' },
  desktopDock: { selector: '.desktop-dock', label: 'Desktop dock' },
  conky: { selector: '[eos-part="conky"]', label: 'Desktop info overlay' },
  sticker: { selector: '.sticker', label: 'Sticker' },
  'folder-view': { selector: '.folder-view', label: 'Folder view' },
  selectionRect: { selector: '.selection-rect', label: 'Selection rectangle' },
};

const EOS_PART_TO_SELECTOR: Record<string, { selector: string; label: string }> = {
  titlebar: { selector: '[eos-part="titlebar"]', label: 'Title bar' },
  title: { selector: '[eos-part="title"]', label: 'Title text' },
  close: { selector: '[eos-part="close"]', label: 'Close button' },
  zoom: { selector: '[eos-part="zoom"]', label: 'Zoom button' },
  collapse: { selector: '[eos-part="collapse"]', label: 'Collapse button' },
  content: { selector: '[eos-part="content"]', label: 'Window content' },
  icon: { selector: '[eos-part="icon"]', label: 'Icon artwork' },
  label: { selector: '.icon-label', label: 'Icon label' },
  menubar: { selector: '.menu-bar', label: 'Menu bar' },
  dock: { selector: '.desktop-dock', label: 'Desktop dock' },
  conky: { selector: '[eos-part="conky"]', label: 'Desktop info overlay' },
};

const TARGETABLE_TAGS = new Set([
  'button', 'a', 'input', 'select', 'textarea',
  'img', 'video', 'audio', 'canvas',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'span', 'label',
]);

interface TargetInfo {
  directEl: Element;
  directRect: DOMRect;
  partSelector: string | null;
  partLabel: string | null;
  tagSelector: string | null;
  eosEl: Element | null;
  eosName: string | null;
  eosType: string | null;
  eosExtension: string | null;
  eosFolder: string | null;
  contentType: string | null;
  isSameAsEos: boolean;
}

interface PopoverState {
  x: number;
  y: number;
  target: TargetInfo;
}

const TYPE_ICONS: Record<string, string> = {
  folder: '📁',
  text: '📄',
  image: '🖼️',
  link: '🔗',
  audio: '🎵',
  video: '🎬',
  pdf: '📕',
  widget: '🧰',
  sticker: '⭐',
  trash: '🗑️',
  'css-editor': '🎨',
  preferences: '⚙️',
  calculator: '🧮',
  clock: '⏰',
};

function isInsideCSSEditor(el: Element | null): boolean {
  while (el && el !== document.body) {
    if (el.getAttribute('data-content-type') === 'css-editor') return true;
    el = el.parentElement;
  }
  return false;
}

function getPartMatch(el: Element): { selector: string; label: string } | null {
  const eosPart = el.getAttribute('eos-part');
  if (eosPart && EOS_PART_TO_SELECTOR[eosPart]) {
    return EOS_PART_TO_SELECTOR[eosPart];
  }
  for (const cls of el.classList) {
    if (KNOWN_CLASS_TO_SELECTOR[cls]) {
      return KNOWN_CLASS_TO_SELECTOR[cls];
    }
  }
  return null;
}

function analyzeElement(rawEl: Element): TargetInfo | null {
  if (isInsideCSSEditor(rawEl)) return null;

  let directEl: Element | null = null;
  let partSelector: string | null = null;
  let partLabel: string | null = null;
  let tagSelector: string | null = null;
  let eosEl: Element | null = null;
  let contentType: string | null = null;

  let current: Element | null = rawEl;

  while (current && current !== document.body) {
    if (!contentType && current.hasAttribute('data-content-type')) {
      contentType = current.getAttribute('data-content-type');
    }

    const match = getPartMatch(current);
    if (!directEl && match) {
      directEl = current;
      partSelector = match.selector;
      partLabel = match.label;
    }

    if (!eosEl && current.hasAttribute('eos-name')) {
      eosEl = current;
      if (!directEl) {
        directEl = current;
        if (match) {
          partSelector = match.selector;
          partLabel = match.label;
        }
      }
      break;
    }

    if (!directEl) {
      const tag = current.tagName.toLowerCase();
      if (TARGETABLE_TAGS.has(tag)) {
        directEl = current;
        tagSelector = tag;
      }
    }

    current = current.parentElement;
  }

  if (!eosEl && current) {
    current = current.parentElement;
    while (current && current !== document.body) {
      if (!contentType && current.hasAttribute('data-content-type')) {
        contentType = current.getAttribute('data-content-type');
      }
      if (current.hasAttribute('eos-name')) {
        eosEl = current;
        break;
      }
      current = current.parentElement;
    }
  }

  if (!directEl && !eosEl) return null;
  if (!directEl && eosEl) directEl = eosEl;
  if (!directEl) return null;

  const isSameAsEos = directEl === eosEl;

  return {
    directEl,
    directRect: directEl.getBoundingClientRect(),
    partSelector,
    partLabel,
    tagSelector,
    eosEl,
    eosName: eosEl?.getAttribute('eos-name') || null,
    eosType: eosEl?.getAttribute('eos-type') || null,
    eosExtension: eosEl?.getAttribute('eos-extension') || null,
    eosFolder: eosEl?.getAttribute('eos-folder') || null,
    contentType,
    isSameAsEos,
  };
}

export function CSSElementPicker() {
  const { isActive, onSelectorChosen, deactivate } = useCSSPickerStore();
  const [target, setTarget] = useState<TargetInfo | null>(null);
  const [popover, setPopover] = useState<PopoverState | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const rafRef = useRef<number>(0);
  const overlayRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      setMousePos({ x: e.clientX, y: e.clientY });
      if (popover) return;

      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const overlay = overlayRef.current;
        if (overlay) overlay.style.pointerEvents = 'none';
        const el = document.elementFromPoint(e.clientX, e.clientY);
        if (overlay) overlay.style.pointerEvents = '';

        if (!el) {
          setTarget(null);
          return;
        }
        setTarget(analyzeElement(el));
      });
    },
    [popover]
  );

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (popover) {
        setPopover(null);
        return;
      }

      if (!target) return;
      setPopover({ x: e.clientX, y: e.clientY, target });
    },
    [target, popover]
  );

  useEffect(() => {
    if (!isActive) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (popover) {
          setPopover(null);
        } else {
          deactivate();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isActive, deactivate, popover]);

  useEffect(() => {
    if (!isActive) return;

    window.addEventListener('mousemove', handleMouseMove, true);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove, true);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isActive, handleMouseMove]);

  const handleChooseSelector = useCallback(
    (selector: string) => {
      if (onSelectorChosen) {
        onSelectorChosen(selector);
      }
      setPopover(null);
      setTarget(null);
      deactivate();
    },
    [onSelectorChosen, deactivate]
  );

  const handleCancel = useCallback(() => {
    setPopover(null);
  }, []);

  if (!isActive) return null;

  const getPopoverStyle = (px: number, py: number): React.CSSProperties => {
    const popWidth = 310;
    const popHeight = 290;
    let x = px + 8;
    let y = py + 8;

    if (x + popWidth > window.innerWidth) x = px - popWidth - 8;
    if (y + popHeight > window.innerHeight) y = py - popHeight - 8;
    return { left: Math.max(4, x), top: Math.max(24, y) };
  };

  const getTooltipStyle = (): React.CSSProperties => {
    let x = mousePos.x + 16;
    let y = mousePos.y + 20;
    if (x + 320 > window.innerWidth) x = mousePos.x - 320;
    if (y + 44 > window.innerHeight) y = mousePos.y - 44;
    return { left: Math.max(4, x), top: Math.max(24, y) };
  };

  const buildOptions = (t: TargetInfo) => {
    const options: { label: string; selector: string }[] = [];
    const seen = new Set<string>();
    const push = (label: string, selector: string) => {
      if (seen.has(selector)) return;
      seen.add(selector);
      options.push({ label, selector });
    };

    const innerSelector = t.partSelector ?? t.tagSelector;
    const innerLabel = t.partLabel ?? t.tagSelector;

    // Special top-level chrome elements
    if (t.eosName === 'desktop') {
      push('Desktop canvas', '.user-desktop');
      push('Desktop overlay (::after)', '.user-desktop::after');
      return options;
    }

    if (t.eosName === 'menubar' || t.partSelector === '.menu-bar') {
      push('Menu bar', '.menu-bar');
      if (innerSelector && innerSelector !== '.menu-bar') {
        push(`${innerLabel} in menu bar`, `.menu-bar ${innerSelector}`);
      }
      return options;
    }

    if (t.eosName === 'dock' || t.partSelector === '.desktop-dock') {
      push('Desktop dock', '.desktop-dock');
      if (innerSelector && innerSelector !== '.desktop-dock') {
        push(`${innerLabel} in dock`, `.desktop-dock ${innerSelector}`);
      }
      return options;
    }

    // Combined: inner part of specific item
    if (innerSelector && !t.isSameAsEos && t.eosName) {
      push(`${innerLabel} of "${t.eosName}"`, `[eos-name="${t.eosName}"] ${innerSelector}`);
    }

    // Inner part inside all windows of this content type
    if (innerSelector && !t.isSameAsEos && t.contentType) {
      push(
        `${innerLabel} of all ${t.contentType} windows`,
        `.window[data-content-type="${t.contentType}"] ${innerSelector}`
      );
    }

    // All inner parts of this kind
    if (innerSelector) {
      push(
        t.isSameAsEos ? `All ${innerLabel?.toLowerCase()}s` : `All ${innerLabel?.toLowerCase()}s everywhere`,
        innerSelector
      );
    }

    // Specific named item
    if (t.eosName) {
      push(`Only "${t.eosName}"`, `[eos-name="${t.eosName}"]`);
    }

    // All windows of content type
    if (t.contentType) {
      push(`All ${t.contentType} windows`, `.window[data-content-type="${t.contentType}"]`);
    }

    // All items of type
    if (t.eosType) {
      push(`All ${t.eosType}s`, `[eos-type="${t.eosType}"]`);
    }

    // All files with extension
    if (t.eosExtension) {
      push(`All .${t.eosExtension} files`, `[eos-extension="${t.eosExtension}"]`);
    }

    // Everything in folder
    if (t.eosFolder) {
      push(`Everything in "${t.eosFolder}"`, `[eos-folder="${t.eosFolder}"]`);
    }

    return options;
  };

  const getTooltipText = (t: TargetInfo) => {
    const innerLabel = t.partLabel ?? (t.tagSelector ? `<${t.tagSelector}>` : null);
    const typeIcon = t.eosType ? TYPE_ICONS[t.eosType] || '' : '';
    const dims = `${Math.round(t.directRect.width)}×${Math.round(t.directRect.height)}`;

    const parts: string[] = [];
    if (typeIcon) parts.push(typeIcon);
    if (innerLabel && !t.isSameAsEos) parts.push(innerLabel);
    if (t.eosName) parts.push(t.isSameAsEos ? (innerLabel || t.eosName) : `in "${t.eosName}"`);
    parts.push(`(${dims}px)`);
    return parts.join(' ');
  };

  const popoverTarget = popover?.target;
  const popoverTitle = popoverTarget
    ? popoverTarget.partLabel && !popoverTarget.isSameAsEos
      ? `${popoverTarget.partLabel} → ${popoverTarget.eosName || 'element'}`
      : popoverTarget.partLabel || popoverTarget.eosName || 'Element'
    : '';

  return (
    <>
      <div className={styles.statusBar}>
        ⌖ Pick an element on your desktop · Click to choose selector · ESC to cancel
      </div>

      <div ref={overlayRef} className={styles.overlay} onClick={handleClick} />

      {target && !popover && (
        <div
          className={styles.highlight}
          style={{
            left: target.directRect.left,
            top: target.directRect.top,
            width: target.directRect.width,
            height: target.directRect.height,
          }}
        />
      )}

      {target && !popover && (
        <div className={styles.tooltip} style={getTooltipStyle()}>
          {getTooltipText(target)}
        </div>
      )}

      {popover && popoverTarget && (
        <div className={styles.popover} style={getPopoverStyle(popover.x, popover.y)} data-theme-immune="true">
          <div className={styles.popoverHeader}>
            <span>{popoverTitle}</span>
          </div>
          {buildOptions(popoverTarget).map((opt) => (
            <button
              key={opt.selector}
              type="button"
              className={styles.popoverOption}
              onClick={(e) => {
                e.stopPropagation();
                handleChooseSelector(opt.selector);
              }}
            >
              <span className={styles.popoverOptionLabel}>{opt.label}</span>
              <code className={styles.popoverOptionSelector}>{opt.selector}</code>
            </button>
          ))}
          <button
            type="button"
            className={styles.popoverCancel}
            onClick={(e) => {
              e.stopPropagation();
              handleCancel();
            }}
          >
            Cancel
          </button>
        </div>
      )}
    </>
  );
}
