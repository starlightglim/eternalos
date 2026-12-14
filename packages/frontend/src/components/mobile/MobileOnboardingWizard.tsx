/**
 * MobileOnboardingWizard — Fast 2-step mobile-first onboarding so phone signups
 * immediately pick a vibe & starter modular board (like the Collage Room) and get
 * a shareable /@username page in under 60 seconds.
 */

import { useState } from 'react';
import type { DesktopItem, MobileLayoutBlock, MobileLayoutConfig, MobileStickerOverlay } from '../../types';
import { THEME_PRESETS, type ThemePreset } from '../../utils/onboardingPresets';
import { useAppearanceStore } from '../../stores/appearanceStore';
import { useAuthStore } from '../../stores/authStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { updateProfile } from '../../services/api';
import { MOBILE_STARTER_TEMPLATES, type MobileStarterTemplateId } from './mobileLayout';
import styles from './MobileSheets.module.css';

interface MobileOnboardingWizardProps {
  username: string;
  onComplete: () => void;
}

export function MobileOnboardingWizard({ username, onComplete }: MobileOnboardingWizardProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedPreset, setSelectedPreset] = useState<ThemePreset>(THEME_PRESETS[0]);
  const [templateId, setTemplateId] = useState<MobileStarterTemplateId>('collage');
  const [applying, setApplying] = useState(false);

  const updateAppearance = useAppearanceStore((s) => s.updateAppearance);
  const saveAppearance = useAppearanceStore((s) => s.saveAppearance);
  const addItem = useDesktopStore((s) => s.addItem);

  const handleFinish = async () => {
    setApplying(true);
    try {
      updateAppearance({ ...selectedPreset.appearance });
      await saveAppearance().catch(() => {});

      const now = Date.now();
      const blocks: MobileLayoutBlock[] = [];
      const stickers: MobileStickerOverlay[] = [];

      if (templateId !== 'blank') {
        // Create real public starter items & wire them into the modular mobile board
        const folder = await addItem({
          id: `mob-folder-${now}`,
          type: 'folder',
          name: templateId === 'music-zine' ? 'Mixes' : templateId === 'portfolio' ? 'Works' : 'Photos',
          parentId: null,
          position: { x: 0, y: 0 },
          isPublic: true,
          createdAt: now,
          updatedAt: now,
        });

        const note = await addItem({
          id: `mob-note-${now}`,
          type: 'widget',
          name: 'Hello',
          parentId: null,
          position: { x: 1, y: 0 },
          isPublic: true,
          widgetType: 'sticky-note',
          widgetConfig: {
            color: '#fff49c',
            text: `welcome to /@${username}!\ntap the pencil button below to drag photos, music & stickers anywhere.`,
          },
          createdAt: now + 1,
          updatedAt: now + 1,
        });

        const guestbook = await addItem({
          id: `mob-gb-${now}`,
          type: 'widget',
          name: 'Guestbook',
          parentId: null,
          position: { x: 2, y: 0 },
          isPublic: true,
          widgetType: 'guestbook',
          widgetConfig: {
            entries: [
              {
                name: 'EternalOS',
                message: `Welcome to @${username}'s space! Leave a note here.`,
                timestamp: now,
              },
            ],
          },
          createdAt: now + 2,
          updatedAt: now + 2,
        });

        const pickId = (created: DesktopItem | null, fallback: string) => created?.id || fallback;

        if (templateId === 'collage') {
          // Matches the exact wireframe sketch with explicit (col, row) coordinates!
          if (note) {
            blocks.push({ id: 'b-note', kind: 'item', itemId: pickId(note, note.id), col: 1, row: 1, colSpan: 2, rowSpan: 2, shape: 'rect' });
          }
          if (folder) {
            blocks.push({ id: 'b-folder', kind: 'item', itemId: pickId(folder, folder.id), col: 3, row: 1, colSpan: 2, rowSpan: 2, shape: 'circle' });
          }
          blocks.push({
            id: 'b-status',
            kind: 'status',
            col: 1,
            row: 3,
            colSpan: 1,
            rowSpan: 2,
            shape: 'rect',
            caption: `@${username}\nonline`,
          });
          blocks.push({
            id: 'b-music',
            kind: 'music-deck',
            col: 2,
            row: 3,
            colSpan: 3,
            rowSpan: 2,
            shape: 'window',
          });
          if (guestbook) {
            blocks.push({ id: 'b-gb', kind: 'item', itemId: pickId(guestbook, guestbook.id), col: 1, row: 5, colSpan: 2, rowSpan: 2, shape: 'rect' });
          }
          blocks.push({
            id: 'b-oval',
            kind: 'heading',
            col: 3,
            row: 5,
            colSpan: 2,
            rowSpan: 2,
            shape: 'oval',
            caption: 'my corner',
            fontFamily: 'retro',
            fontSize: 16,
            textAlign: 'center',
          });
          stickers.push(
            { id: 'st-1', src: 'builtin:sparkle', x: 88, y: 12, anchorRow: 0.7, size: 52, rotation: 12 },
            { id: 'st-2', src: 'builtin:kitty', x: 14, y: 84, anchorRow: 5.7, size: 56, rotation: -8 }
          );
        } else if (templateId === 'music-zine') {
          blocks.push({ id: 'b-music', kind: 'music-deck', col: 1, row: 1, colSpan: 4, rowSpan: 2, shape: 'window' });
          if (folder) blocks.push({ id: 'b-folder', kind: 'item', itemId: pickId(folder, folder.id), col: 1, row: 3, colSpan: 2, rowSpan: 2, shape: 'circle' });
          if (note) blocks.push({ id: 'b-note', kind: 'item', itemId: pickId(note, note.id), col: 3, row: 3, colSpan: 2, rowSpan: 2, shape: 'window' });
          if (guestbook) blocks.push({ id: 'b-gb', kind: 'item', itemId: pickId(guestbook, guestbook.id), col: 1, row: 5, colSpan: 4, rowSpan: 2, shape: 'window' });
          stickers.push({ id: 'st-1', src: 'builtin:cassette', x: 86, y: 26, anchorRow: 1.8, size: 58, rotation: -10 });
        } else {
          // Scrapbook gallery
          if (note) blocks.push({ id: 'b-note', kind: 'item', itemId: pickId(note, note.id), col: 1, row: 1, colSpan: 2, rowSpan: 2, shape: 'polaroid', tilt: -2 });
          if (folder) blocks.push({ id: 'b-folder', kind: 'item', itemId: pickId(folder, folder.id), col: 3, row: 1, colSpan: 2, rowSpan: 2, shape: 'circle' });
          if (guestbook) blocks.push({ id: 'b-gb', kind: 'item', itemId: pickId(guestbook, guestbook.id), col: 1, row: 3, colSpan: 4, rowSpan: 2, shape: 'rounded' });
          stickers.push({ id: 'st-1', src: 'builtin:bow', x: 84, y: 14, anchorRow: 0.7, size: 54, rotation: 10 });
        }
      }

      const tmpl = MOBILE_STARTER_TEMPLATES.find((t) => t.id === templateId);
      const mobileLayout: MobileLayoutConfig = {
        customized: true,
        themeStyle: tmpl?.themeStyle || 'inherit',
        gap: 'normal',
        blocks,
        ...(stickers.length > 0 ? { stickers } : {}),
      };

      await updateProfile({
        wallpaper: selectedPreset.wallpaper,
        isNewUser: false,
        mobileLayout,
      }).catch(() => {});

      const cur = useAuthStore.getState().profile;
      if (cur) {
        useAuthStore.setState({
          profile: {
            ...cur,
            wallpaper: selectedPreset.wallpaper,
            isNewUser: false,
            mobileLayout,
          },
        });
      }
    } finally {
      setApplying(false);
      onComplete();
    }
  };

  const handleSkip = async () => {
    setApplying(true);
    await updateProfile({ isNewUser: false }).catch(() => {});
    const cur = useAuthStore.getState().profile;
    if (cur) {
      useAuthStore.setState({ profile: { ...cur, isNewUser: false } });
    }
    setApplying(false);
    onComplete();
  };

  return (
    <div className={styles.onboardBackdrop} data-theme-immune="true">
      <div className={styles.onboardCard} role="dialog" aria-modal="true" aria-label="Welcome to EternalOS">
        <div className={styles.onboardHead}>
          <div className={styles.onboardStep}>Step {step} of 2</div>
          <h2 className={styles.onboardTitle}>
            {step === 1 ? `Welcome, @${username}!` : 'Pick your mobile board'}
          </h2>
          <p className={styles.onboardSub}>
            {step === 1
              ? 'Choose a vibe for your personal corner of the web.'
              : 'Every shape, photo, music deck & sticker can be customized anytime.'}
          </p>
        </div>

        <div className={styles.body}>
          {step === 1 ? (
            <div className={styles.themeGrid}>
              {THEME_PRESETS.slice(0, 8).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`${styles.themeCard} ${selectedPreset.id === preset.id ? styles.themeCardActive : ''}`}
                  onClick={() => setSelectedPreset(preset)}
                >
                  <div className={styles.themeSwatch} style={{ background: preset.preview.desktop }}>
                    <div className={styles.themeSwatchWin} style={{ background: preset.preview.window }} />
                  </div>
                  <span className={styles.themeName}>{preset.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className={styles.section}>
              {MOBILE_STARTER_TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`${styles.starterCard} ${templateId === t.id ? styles.starterCardActive : ''}`}
                  onClick={() => setTemplateId(t.id)}
                >
                  <span className={styles.starterName}>{t.name}</span>
                  <span className={styles.starterDesc}>{t.tagline}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={styles.onboardFoot}>
          {step === 1 ? (
            <>
              <button type="button" className={styles.secondaryBtn} disabled={applying} onClick={handleSkip}>
                Skip
              </button>
              <button type="button" className={styles.primaryBtn} onClick={() => setStep(2)}>
                Next →
              </button>
            </>
          ) : (
            <>
              <button type="button" className={styles.secondaryBtn} disabled={applying} onClick={() => setStep(1)}>
                ← Back
              </button>
              <button type="button" className={styles.primaryBtn} disabled={applying} onClick={handleFinish}>
                {applying ? 'Building…' : 'Launch My Page ✨'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
