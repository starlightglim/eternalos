import { useState, useEffect } from 'react';
import { useAppearanceStore } from '../../stores/appearanceStore';
import { barFromTokens } from '../../utils/riceInfo';
import { getCSSAssetUrl } from '../../services/api';
import { getBuiltinStickerDataUrl } from '../../utils/decorativeFrames';
import { EternalLogoMark } from './EternalLogoMark';
import { RoomSoundtrackPill } from './RoomSoundtrackPill';
import type { DesktopItem } from '../../types';
import styles from './MenuBar.module.css';

interface VisitorMenuBarProps {
  username: string;
  visitorItems?: DesktopItem[];
}

/**
 * Visitor Mode Menu Bar
 * Shows custom brand icon, centered menu bar banner (if configured), bar style, soundtrack, and clock.
 */
export function VisitorMenuBar({ username, visitorItems }: VisitorMenuBarProps) {
  const [currentTime, setCurrentTime] = useState(new Date());
  const barStyle = useAppearanceStore((state) => barFromTokens(state.appearance.designTokens).style);
  const centerTextRaw = useAppearanceStore((state) => state.appearance.designTokens?.['menuBar.centerText']);
  const brandIconRaw = useAppearanceStore((state) => state.appearance.designTokens?.['menuBar.brandIcon']);
  const rightIconRaw = useAppearanceStore((state) => state.appearance.designTokens?.['menuBar.rightIcon']);
  const accentColor = useAppearanceStore((state) => state.appearance.accentColor);
  const borderColor = useAppearanceStore((state) => state.appearance.windowBorderColor);

  const centerText = typeof centerTextRaw === 'string' ? centerTextRaw.trim() : '';
  const brandIconVal = typeof brandIconRaw === 'string' ? brandIconRaw.trim() : '';
  const rightIconVal = typeof rightIconRaw === 'string' ? rightIconRaw.trim() : '';

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const renderBrand = (val: string, isDefault = false) => {
    if (val.startsWith('builtin:')) {
      const dataUrl = getBuiltinStickerDataUrl(val, accentColor, borderColor);
      if (dataUrl) {
        return <img src={dataUrl} alt="" className={styles.customBrandImg} style={{ marginRight: isDefault ? 8 : 0 }} draggable={false} />;
      }
    }
    if (val.startsWith('/api/') || val.startsWith('https://') || val.startsWith('http://')) {
      return <img src={getCSSAssetUrl(val)} alt="" className={styles.customBrandImg} style={{ marginRight: isDefault ? 8 : 0 }} draggable={false} />;
    }
    if (val) {
      return <span className={styles.appleIconSvg} style={{ marginRight: isDefault ? 8 : 0 }}>{val.slice(0, 6)}</span>;
    }
    if (isDefault) {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', marginRight: 8 }}>
          <EternalLogoMark size={14} className={styles.appleIconSvg} />
        </span>
      );
    }
    return null;
  };

  const barStyleClass =
    barStyle === 'floating'
      ? styles.floatingBar
      : barStyle === 'transparent'
        ? styles.transparentBar
        : '';

  return (
    <div className={`${styles.menuBar} ${barStyleClass} menuBar`} eos-name="menubar" eos-part="menubar">
      <div className={styles.visitorIndicator}>
        {renderBrand(brandIconVal, true)}
        <span className={styles.visitorText}>
          Visiting @{username}'s desktop
        </span>
      </div>

      {centerText && (
        <div className={styles.centerBanner} aria-hidden="true">
          {centerText}
        </div>
      )}

      <div style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', height: '100%' }}>
        <RoomSoundtrackPill visitorItems={visitorItems} />
        <div className={styles.clock}>{formatTime(currentTime)}</div>
      </div>
      {rightIconVal && (
        <div className={styles.rightCharm} aria-hidden="true">
          {renderBrand(rightIconVal, false)}
        </div>
      )}
    </div>
  );
}
