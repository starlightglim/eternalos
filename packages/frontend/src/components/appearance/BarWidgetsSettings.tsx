/**
 * BarWidgetsSettings — Clean, unified Top Menu Bar customization studio.
 * Covers: Centered banner, Top-left brand icon, Far-right charm, Bar style,
 * Bar colors, Status module pills, and Clock format.
 */

import { useMemo, useRef, useState } from 'react';
import { useAppearanceStore } from '../../stores/appearanceStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { isApiConfigured, uploadCSSAsset, getCSSAssetUrl } from '../../services/api';
import { BUILTIN_STICKERS, getBuiltinStickerDataUrl } from '../../utils/decorativeFrames';
import { BAR_MODULES, barFromTokens, type BarModule } from '../../utils/riceInfo';
import styles from './IconsSettings.module.css';

const MODULE_LABELS: Record<BarModule, string> = {
  layout: 'Layout',
  window: 'Active Window',
  windows: 'Open Count',
  text: 'Status Note',
  online: 'Online',
  battery: 'Battery',
  cores: 'CPU',
  uptime: 'Uptime',
  date: 'Date',
  clock: 'Clock',
  bazaar: 'Bazaar',
};

export function BarWidgetsSettings() {
  const appearance = useAppearanceStore((state) => state.appearance);
  const tokens = appearance.designTokens;
  const updateAppearance = useAppearanceStore((state) => state.updateAppearance);
  const bar = barFromTokens(tokens);

  const centerText = typeof tokens?.['menuBar.centerText'] === 'string' ? tokens['menuBar.centerText'] : '';
  const brandIcon = typeof tokens?.['menuBar.brandIcon'] === 'string' ? tokens['menuBar.brandIcon'] : '';
  const rightIcon = typeof tokens?.['menuBar.rightIcon'] === 'string' ? tokens['menuBar.rightIcon'] : '';
  const barBg = typeof tokens?.['menuBar.background'] === 'string' ? tokens['menuBar.background'] : '';
  const barText = typeof tokens?.['menuBar.textColor'] === 'string' ? tokens['menuBar.textColor'] : '';
  const barHeight = typeof tokens?.['menuBar.height'] === 'number' ? tokens['menuBar.height'] : 20;
  const dockStyle =
    tokens?.['dock.style'] === 'floating' || tokens?.['dock.style'] === 'hidden'
      ? tokens['dock.style']
      : 'classic';
  const soundtrackId =
    typeof tokens?.['room.soundtrackItemId'] === 'string' ? tokens['room.soundtrackItemId'] : '';
  const desktopItems = useDesktopStore((s) => s.items);
  const audioItems = useMemo(
    () => desktopItems.filter((i) => i.type === 'audio' && !i.isTrashed && Boolean(i.r2Key)),
    [desktopItems]
  );

  const brandInputRef = useRef<HTMLInputElement>(null);
  const rightInputRef = useRef<HTMLInputElement>(null);
  const [uploadingSlot, setUploadingSlot] = useState<'brand' | 'right' | null>(null);

  const set = (values: Record<string, string | number | boolean>) => {
    const current = useAppearanceStore.getState().appearance.designTokens ?? {};
    updateAppearance({ designTokens: { ...current, ...values } });
  };

  const toggleModule = (module: BarModule) => {
    const isOn = bar.modules.includes(module);
    const next = BAR_MODULES.filter((m) => (m === module ? !isOn : bar.modules.includes(m)));
    set({ 'bar.modules': next.join(',') });
  };

  const handleIconUpload = async (slot: 'brand' | 'right', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || file.size > 500 * 1024) return;
    setUploadingSlot(slot);
    try {
      const result = await uploadCSSAsset(file);
      set({ [slot === 'brand' ? 'menuBar.brandIcon' : 'menuBar.rightIcon']: result.asset.url });
    } catch (err) {
      console.error('Failed to upload menu bar icon:', err);
    } finally {
      setUploadingSlot(null);
    }
  };

  return (
    <div className={styles.stack}>
      {/* Branding & Banner */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Menu Bar Banner &amp; Icons</span>
          <span className={styles.cardMeta}>Shown to you &amp; visitors</span>
        </div>

        <label className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>Centered Banner Text</span>
          <input
            className={styles.textInput}
            value={centerText}
            maxLength={60}
            placeholder="✦ my digital room ✦"
            onChange={(event) => set({ 'menuBar.centerText': event.target.value })}
          />
        </label>

        <div className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>Top-Left Brand Icon</span>
          <div className={styles.tintRow}>
            <button
              type="button"
              className={`${styles.swatchBtn} ${!brandIcon ? styles.swatchBtnActive : ''}`}
              onClick={() => set({ 'menuBar.brandIcon': '' })}
            >
              <span className={styles.autoLabel}>Default</span>
            </button>
            {BUILTIN_STICKERS.slice(0, 5).map((s) => {
              const src = getBuiltinStickerDataUrl(s.id, appearance.accentColor, appearance.windowBorderColor);
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`${styles.swatchBtn} ${brandIcon === s.id ? styles.swatchBtnActive : ''}`}
                  title={s.label}
                  onClick={() => set({ 'menuBar.brandIcon': s.id })}
                >
                  {src && <img src={src} alt="" width={16} height={16} />}
                </button>
              );
            })}
            <input
              className={styles.shortInput}
              value={brandIcon.startsWith('/api/') || brandIcon.startsWith('builtin:') ? '' : brandIcon}
              maxLength={6}
              placeholder="Symbol…"
              aria-label="Custom menu bar symbol"
              onChange={(event) => set({ 'menuBar.brandIcon': event.target.value })}
            />
            {isApiConfigured && (
              <>
                <input ref={brandInputRef} type="file" accept="image/png,image/gif,image/webp" style={{ display: 'none' }} onChange={(e) => void handleIconUpload('brand', e)} />
                <button
                  type="button"
                  className={`${styles.swatchBtn} ${brandIcon.startsWith('/api/') ? styles.swatchBtnActive : ''}`}
                  disabled={uploadingSlot === 'brand'}
                  onClick={() => brandInputRef.current?.click()}
                >
                  {brandIcon.startsWith('/api/') && (
                    <img src={getCSSAssetUrl(brandIcon)} alt="" width={14} height={14} style={{ marginRight: 4 }} />
                  )}
                  <span className={styles.autoLabel}>{uploadingSlot === 'brand' ? 'Uploading…' : 'Upload PNG'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>Far-Right Charm (optional)</span>
          <div className={styles.tintRow}>
            <button
              type="button"
              className={`${styles.swatchBtn} ${!rightIcon ? styles.swatchBtnActive : ''}`}
              onClick={() => set({ 'menuBar.rightIcon': '' })}
            >
              <span className={styles.autoLabel}>None</span>
            </button>
            {BUILTIN_STICKERS.slice(0, 4).map((s) => {
              const src = getBuiltinStickerDataUrl(s.id, appearance.accentColor, appearance.windowBorderColor);
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`${styles.swatchBtn} ${rightIcon === s.id ? styles.swatchBtnActive : ''}`}
                  title={s.label}
                  onClick={() => set({ 'menuBar.rightIcon': s.id })}
                >
                  {src && <img src={src} alt="" width={16} height={16} />}
                </button>
              );
            })}
            <input
              className={styles.shortInput}
              value={rightIcon.startsWith('/api/') || rightIcon.startsWith('builtin:') ? '' : rightIcon}
              maxLength={6}
              placeholder="🎀 / ✦"
              aria-label="Custom right charm symbol"
              onChange={(event) => set({ 'menuBar.rightIcon': event.target.value })}
            />
            {isApiConfigured && (
              <>
                <input ref={rightInputRef} type="file" accept="image/png,image/gif,image/webp" style={{ display: 'none' }} onChange={(e) => void handleIconUpload('right', e)} />
                <button
                  type="button"
                  className={`${styles.swatchBtn} ${rightIcon.startsWith('/api/') ? styles.swatchBtnActive : ''}`}
                  disabled={uploadingSlot === 'right'}
                  onClick={() => rightInputRef.current?.click()}
                >
                  <span className={styles.autoLabel}>{uploadingSlot === 'right' ? 'Uploading…' : 'Upload PNG'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bar Style & Colors */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Bar Style &amp; Colors</span>
        </div>
        <div className={styles.highlightGrid}>
          {(
            [
              ['classic', 'Classic', 'Full-width top strip'],
              ['floating', 'Floating', 'Detached pill bar'],
              ['transparent', 'Glass', 'Blends into wallpaper'],
            ] as const
          ).map(([id, label, hint]) => (
            <button
              key={id}
              type="button"
              className={`${styles.highlightBtn} ${bar.style === id ? styles.highlightBtnActive : ''}`}
              aria-pressed={bar.style === id}
              onClick={() => set({ 'bar.style': id })}
            >
              <span className={styles.highlightTitle}>{label}</span>
              <span className={styles.highlightHint}>{hint}</span>
            </button>
          ))}
        </div>

        <div className={styles.tintRow}>
          <label className={styles.customColorLabel}>
            <input
              type="color"
              className={styles.colorInput}
              value={/^#[0-9a-fA-F]{6}$/.test(barBg) ? barBg : '#f4f4f6'}
              onChange={(e) => set({ 'menuBar.background': e.target.value })}
            />
            <span>Bar Background</span>
          </label>
          <label className={styles.customColorLabel}>
            <input
              type="color"
              className={styles.colorInput}
              value={/^#[0-9a-fA-F]{6}$/.test(barText) ? barText : '#1c1e26'}
              onChange={(e) => set({ 'menuBar.textColor': e.target.value })}
            />
            <span>Bar Text</span>
          </label>
          {(barBg || barText) && (
            <button
              type="button"
              className={styles.swatchBtn}
              onClick={() => set({ 'menuBar.background': '', 'menuBar.textColor': '' })}
            >
              <span className={styles.autoLabel}>Auto Colors</span>
            </button>
          )}
        </div>

        <div className={styles.sliderRow}>
          <div className={styles.sliderMeta}>
            <span className={styles.cardLabel}>Menu Bar Height</span>
            <span className={styles.cardMeta}>{barHeight}px</span>
          </div>
          <input
            type="range"
            min={16}
            max={40}
            step={1}
            value={barHeight}
            className={styles.slider}
            onChange={(e) => set({ 'menuBar.height': Number(e.target.value) })}
          />
        </div>
      </div>

      {/* Status Items */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Right-Side Status Items</span>
          <select
            className={styles.compactSelect}
            value={bar.clockFormat}
            aria-label="Clock format"
            onChange={(event) => set({ 'bar.clockFormat': event.target.value })}
          >
            <option value="12h">12-hour clock</option>
            <option value="24h">24-hour clock</option>
            <option value="seconds">24h + seconds</option>
          </select>
        </div>
        <div className={styles.tintRow}>
          {BAR_MODULES.map((module) => {
            const active = bar.modules.includes(module);
            return (
              <button
                key={module}
                type="button"
                className={`${styles.swatchBtn} ${active ? styles.swatchBtnActive : ''}`}
                aria-pressed={active}
                onClick={() => toggleModule(module)}
              >
                <span className={styles.autoLabel}>{MODULE_LABELS[module]}</span>
              </button>
            );
          })}
        </div>
        {bar.modules.includes('text') && (
          <input
            className={styles.textInput}
            value={bar.text}
            maxLength={80}
            placeholder="♫ now vibing"
            onChange={(event) => set({ 'bar.text': event.target.value })}
          />
        )}
      </div>

      {/* Bottom Dock / Taskbar Style */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Bottom Dock &amp; Taskbar</span>
          <span className={styles.cardMeta}>Quick launchers &amp; open window switcher</span>
        </div>
        <div className={styles.highlightGrid}>
          {(
            [
              ['classic', 'Classic Strip', 'Minimized windows bar'],
              ['floating', 'Floating Glass Dock', 'Quick apps & live windows'],
              ['hidden', 'Hidden', 'Clean borderless bottom'],
            ] as const
          ).map(([id, label, hint]) => (
            <button
              key={id}
              type="button"
              className={`${styles.highlightBtn} ${dockStyle === id ? styles.highlightBtnActive : ''}`}
              aria-pressed={dockStyle === id}
              onClick={() => set({ 'dock.style': id })}
            >
              <span className={styles.highlightTitle}>{label}</span>
              <span className={styles.highlightHint}>{hint}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Ambient Room Soundtrack */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardLabel}>Ambient Room Soundtrack</span>
          <span className={styles.cardMeta}>Click-to-play ♪ pill in the menu bar</span>
        </div>
        <select
          className={styles.compactSelect}
          style={{ height: 30, width: '100%' }}
          value={soundtrackId}
          aria-label="Room soundtrack audio file"
          onChange={(e) => set({ 'room.soundtrackItemId': e.target.value })}
        >
          <option value="">None (off)</option>
          {audioItems.map((item) => (
            <option key={item.id} value={item.id}>
              ♪ {item.name} {item.isPublic ? '(Public)' : '(Private — make public for visitors)'}
            </option>
          ))}
        </select>
        {audioItems.length === 0 && (
          <div className={styles.hint}>
            Upload an MP3, WAV, or OGG audio file to your desktop to pick it as your room&apos;s soundtrack.
          </div>
        )}
      </div>
    </div>
  );
}
