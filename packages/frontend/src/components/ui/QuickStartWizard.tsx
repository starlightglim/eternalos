/**
 * QuickStartWizard - First-time user onboarding wizard
 *
 * Shows after signup to let users pick:
 * 1. An initial visual theme preset (saved to profile + Custom CSS folder)
 * 2. A starter desktop space (Portfolio, Music & Zine, Quiet Notebook, or Blank)
 *    so /@username looks intentional within seconds of signing up.
 */

import { useState, useCallback, useEffect, useMemo, useRef, useId } from 'react';
import { useAppearanceStore } from '../../stores/appearanceStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { useAuthStore } from '../../stores/authStore';
import { updateProfile } from '../../services/api';
import type { DesktopItem } from '../../types';
import {
  THEME_PRESETS,
  buildPresetCSSSnapshot,
  CUSTOM_CSS_FOLDER_NAME,
  ONBOARDING_THEME_FILENAME,
  findNextGridPosition,
  type ThemePreset,
} from '../../utils/onboardingPresets';
import styles from './QuickStartWizard.module.css';

interface QuickStartWizardProps {
  username: string;
  onComplete: () => void;
}

type StarterSpaceId = 'portfolio' | 'music' | 'notebook' | 'blank';

interface StarterSpaceOption {
  id: StarterSpaceId;
  name: string;
  description: string;
  badge: string;
}

const STARTER_SPACES: StarterSpaceOption[] = [
  {
    id: 'portfolio',
    name: 'Creative Portfolio',
    description: 'Public folder, About Me.md, Guestbook & Sticky Note',
    badge: 'Ready to share',
  },
  {
    id: 'music',
    name: 'Music & Zine Room',
    description: 'Mixes folder, Link Board, Pixel Pad & Guestbook',
    badge: 'Playful',
  },
  {
    id: 'notebook',
    name: 'Quiet Notebook',
    description: 'Private Notes folder, Reading List.md & Sticky Note',
    badge: 'Private',
  },
  {
    id: 'blank',
    name: 'Blank Canvas',
    description: 'Start clean with just your theme',
    badge: 'Minimal',
  },
];

function buildStarterItems(spaceId: StarterSpaceId, username: string, existingItems: DesktopItem[]): DesktopItem[] {
  if (spaceId === 'blank') return [];
  const now = Date.now();
  const created: DesktopItem[] = [];
  const taken = [...existingItems];

  const nextPos = (parentId: string | null) => {
    const pos = findNextGridPosition(taken, parentId);
    return pos;
  };

  const pushItem = (item: DesktopItem) => {
    created.push(item);
    taken.push(item);
  };

  if (spaceId === 'portfolio') {
    const folderId = `folder-works-${now}`;
    pushItem({
      id: folderId,
      type: 'folder',
      name: 'Selected Works',
      parentId: null,
      position: nextPos(null),
      isPublic: true,
      createdAt: now,
      updatedAt: now,
    });
    pushItem({
      id: `text-about-${now}`,
      type: 'text',
      name: 'About Me.md',
      parentId: null,
      position: nextPos(null),
      isPublic: true,
      textContent: `# Hi, I'm @${username}\n\nWelcome to my corner of the internet.\n\n- Drag files, photos, or audio onto this desktop to add your work\n- Right-click any item → Get Info to toggle Public / Private\n- Open Special → Appearance to customize every pixel`,
      createdAt: now + 1,
      updatedAt: now + 1,
    });
    pushItem({
      id: `widget-guestbook-${now}`,
      type: 'widget',
      name: 'Guestbook',
      parentId: null,
      position: nextPos(null),
      isPublic: true,
      widgetType: 'guestbook',
      widgetConfig: {
        entries: [
          {
            name: 'EternalOS',
            message: `Welcome to /@${username}! Visitors can leave notes for you here.`,
            timestamp: now,
          },
        ],
      },
      createdAt: now + 2,
      updatedAt: now + 2,
    });
    pushItem({
      id: `widget-note-${now}`,
      type: 'widget',
      name: 'Welcome Note',
      parentId: null,
      position: nextPos(null),
      isPublic: true,
      widgetType: 'sticky-note',
      widgetConfig: {
        color: '#fff49c',
        text: `Your public desktop lives at:\n/@${username}\n\nClick Special → Preview as Visitor anytime!`,
      },
      createdAt: now + 3,
      updatedAt: now + 3,
    });
    return created;
  }

  if (spaceId === 'music') {
    pushItem({
      id: `folder-mixes-${now}`,
      type: 'folder',
      name: 'Mixes & Zines',
      parentId: null,
      position: nextPos(null),
      isPublic: true,
      createdAt: now,
      updatedAt: now,
    });
    pushItem({
      id: `widget-links-${now}`,
      type: 'widget',
      name: 'Favorite Links',
      parentId: null,
      position: nextPos(null),
      isPublic: true,
      widgetType: 'link-board',
      widgetConfig: {
        links: [
          { title: 'My Desktop', url: `https://eternalos.me/@${username}` },
        ],
      },
      createdAt: now + 1,
      updatedAt: now + 1,
    });
    pushItem({
      id: `widget-pixel-${now}`,
      type: 'widget',
      name: 'Pixel Pad',
      parentId: null,
      position: nextPos(null),
      isPublic: true,
      widgetType: 'pixel-canvas',
      widgetConfig: {
        palette: ['#ffffff', '#111318', '#0f3fb8', '#ff5f6d', '#2ec4b6', '#ffd166', '#9b5de5', '#888888'],
        grid: Array.from({ length: 16 }, () => Array.from({ length: 16 }, () => 0)),
      },
      createdAt: now + 2,
      updatedAt: now + 2,
    });
    pushItem({
      id: `widget-guestbook-${now}`,
      type: 'widget',
      name: 'Guestbook',
      parentId: null,
      position: nextPos(null),
      isPublic: true,
      widgetType: 'guestbook',
      widgetConfig: {
        entries: [
          {
            name: 'EternalOS',
            message: 'Drop MP3s, stickers, and zine PDFs right onto your desktop!',
            timestamp: now,
          },
        ],
      },
      createdAt: now + 3,
      updatedAt: now + 3,
    });
    return created;
  }

  // Quiet Notebook (all private by default)
  const notesFolderId = `folder-notes-${now}`;
  pushItem({
    id: notesFolderId,
    type: 'folder',
    name: 'Notes',
    parentId: null,
    position: nextPos(null),
    isPublic: false,
    createdAt: now,
    updatedAt: now,
  });
  pushItem({
    id: `text-reading-${now}`,
    type: 'text',
    name: 'Reading List.md',
    parentId: notesFolderId,
    position: nextPos(notesFolderId),
    isPublic: false,
    textContent: `# Reading List\n\n- [ ] A Pattern Language — Christopher Alexander\n- [ ] The Design of Everyday Things — Don Norman\n- [ ] Understanding Comics — Scott McCloud\n`,
    createdAt: now + 1,
    updatedAt: now + 1,
  });
  pushItem({
    id: `widget-note-${now}`,
    type: 'widget',
    name: 'Scratchpad',
    parentId: null,
    position: nextPos(null),
    isPublic: false,
    widgetType: 'sticky-note',
    widgetConfig: {
      color: '#fff49c',
      text: 'Private by default.\n\nTry Special → Appearance → Windows → Layout for tiling layouts!',
    },
    createdAt: now + 2,
    updatedAt: now + 2,
  });
  return created;
}

export function QuickStartWizard({ username, onComplete }: QuickStartWizardProps) {
  const [selectedId, setSelectedId] = useState<string>(THEME_PRESETS[0].id);
  const [selectedSpace, setSelectedSpace] = useState<StarterSpaceId>('portfolio');
  const [isApplying, setIsApplying] = useState(false);
  const { loadAppearance, updateAppearance, saveAppearance } = useAppearanceStore();
  const items = useDesktopStore((state) => state.items);
  const addItem = useDesktopStore((state) => state.addItem);
  const updateItem = useDesktopStore((state) => state.updateItem);
  const profile = useAuthStore((state) => state.profile);
  const wizardRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  const spaceHeadingId = useId();

  const selectedPreset = useMemo(
    () => THEME_PRESETS.find((preset) => preset.id === selectedId) ?? THEME_PRESETS[0],
    [selectedId]
  );

  const handleSelect = useCallback((preset: ThemePreset) => {
    setSelectedId(preset.id);
  }, []);

  const syncCustomCSSWorkspace = useCallback(async (preset: ThemePreset) => {
    const existingFolder = items.find(
      (item) =>
        item.type === 'folder' &&
        item.parentId === null &&
        !item.isTrashed &&
        item.name.toLowerCase() === CUSTOM_CSS_FOLDER_NAME.toLowerCase()
    );

    const now = Date.now();
    let folderId = existingFolder?.id ?? `folder-custom-css-${now}`;

    if (!existingFolder) {
      const createdFolder = await addItem({
        id: folderId,
        type: 'folder',
        name: CUSTOM_CSS_FOLDER_NAME,
        parentId: null,
        position: findNextGridPosition(items, null),
        isPublic: false,
        createdAt: now,
        updatedAt: now,
      });
      if (!createdFolder) return;
      folderId = createdFolder.id;
    }

    const cssSnapshot = buildPresetCSSSnapshot(preset);
    const existingThemeFile = items.find(
      (item) =>
        item.type === 'text' &&
        item.parentId === folderId &&
        !item.isTrashed &&
        item.name === ONBOARDING_THEME_FILENAME
    );

    if (existingThemeFile) {
      await updateItem(existingThemeFile.id, {
        textContent: cssSnapshot,
      });
      return;
    }

    await addItem({
      id: `text-onboarding-theme-${now}`,
      type: 'text',
      name: ONBOARDING_THEME_FILENAME,
      parentId: folderId,
      position: findNextGridPosition(items, folderId),
      isPublic: false,
      textContent: cssSnapshot,
      createdAt: now,
      updatedAt: now,
    });
  }, [addItem, items, updateItem]);

  const handleApply = useCallback(async () => {
    setIsApplying(true);

    // The pre-apply rice is the last server-acknowledged appearance (loaded
    // by the desktop sync) — the revert target if the preset save is refused.
    const before = useAppearanceStore.getState().appearance;

    // Phase 1 — the preset itself. Apply as an UNSAVED edit (loadAppearance
    // would commit the preset to localStorage and mark it saved before the
    // server had accepted it), then save; on refusal, revert.
    try {
      updateAppearance({ ...selectedPreset.appearance });
      await saveAppearance();
    } catch (error) {
      console.error('Failed to apply starter preset:', error);
      // The server refused (offline / 401 / 429 / 500): put the last
      // acknowledged rice back so nothing unaccepted stays looking applied
      // or saved — in the store, the DOM, or localStorage.
      loadAppearance(before);
      onComplete();
      return;
    }

    // Phase 2 — the CSS snapshot workspace, starter space items, and the
    // wallpaper / new-user flag. Await parent folders before child items so
    // server parentId validation always sees the folder first.
    try {
      await syncCustomCSSWorkspace(selectedPreset);
      const currentItems = useDesktopStore.getState().items;
      const starterItems = buildStarterItems(selectedSpace, username, currentItems);
      const rootStarters = starterItems.filter((item) => item.parentId === null);
      const childStarters = starterItems.filter((item) => item.parentId !== null);
      const idRemap = new Map<string, string>();
      for (const rootItem of rootStarters) {
        const created = await addItem(rootItem);
        if (created) {
          idRemap.set(rootItem.id, created.id);
        }
      }
      for (const child of childStarters) {
        const mappedParent = child.parentId ? idRemap.get(child.parentId) ?? child.parentId : null;
        await addItem({ ...child, parentId: mappedParent });
      }

      await updateProfile({
        wallpaper: selectedPreset.wallpaper,
        isNewUser: false,
      });
      if (profile) {
        useAuthStore.setState({
          profile: {
            ...profile,
            wallpaper: selectedPreset.wallpaper,
            isNewUser: false,
          },
        });
      }
    } catch (error) {
      console.error('Failed to finish starter preset:', error);
    }

    onComplete();
  }, [
    addItem,
    loadAppearance,
    onComplete,
    profile,
    saveAppearance,
    selectedPreset,
    selectedSpace,
    syncCustomCSSWorkspace,
    updateAppearance,
    username,
  ]);

  const handleSkip = useCallback(async () => {
    setIsApplying(true);
    try {
      await updateProfile({ isNewUser: false });
    } catch (error) {
      console.error('Failed to update profile:', error);
    }
    onComplete();
  }, [onComplete]);

  // Accessibility: move focus into the dialog on open, restore it on close,
  // and let Escape dismiss the wizard (same as clicking Skip).
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    wizardRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isApplying) {
        e.preventDefault();
        handleSkip();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [handleSkip, isApplying]);

  return (
    <div
      className={styles.overlay}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isApplying) {
          handleSkip();
        }
      }}
    >
      <div
        className={styles.wizard}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        ref={wizardRef}
      >
        <div className={styles.scrollArea}>
          <div className={styles.header}>
            <h1 id={titleId} className={styles.title}>Welcome, @{username}!</h1>
            <p id={descId} className={styles.subtitle}>
              Pick a look and a starter layout. Every color, window, and item can be changed anytime.
            </p>
          </div>

          <div className={styles.sectionLabel}>1. Choose a Theme</div>
          <div className={styles.presets} role="radiogroup" aria-labelledby={titleId}>
            {THEME_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={selectedId === preset.id}
                aria-label={`${preset.name}: ${preset.description}`}
                className={`${styles.presetCard} ${selectedId === preset.id ? styles.selected : ''}`}
                onClick={() => handleSelect(preset)}
                disabled={isApplying}
              >
                <div
                  className={styles.preview}
                  style={{ backgroundColor: preset.preview.desktop }}
                >
                  <div
                    className={styles.miniWindow}
                    style={{ backgroundColor: preset.preview.window }}
                  >
                    <div
                      className={styles.miniTitleBar}
                      style={{ backgroundColor: preset.preview.titleBar }}
                    >
                      <div
                        className={styles.miniCloseBox}
                        style={{ borderColor: preset.preview.accent }}
                      />
                    </div>
                    <div className={styles.miniContent}>
                      <div
                        className={styles.miniSelection}
                        style={{ backgroundColor: preset.preview.accent }}
                      />
                    </div>
                  </div>
                  <div className={styles.miniIcon} style={{ color: preset.preview.label }} />
                </div>

                <div className={styles.presetInfo}>
                  <span className={styles.presetName}>{preset.name}</span>
                  <span className={styles.presetDesc}>{preset.description}</span>
                </div>
              </button>
            ))}
          </div>

          <div id={spaceHeadingId} className={styles.sectionLabel}>2. Starter Space</div>
          <div className={styles.spaceGrid} role="radiogroup" aria-labelledby={spaceHeadingId}>
            {STARTER_SPACES.map((space) => (
              <button
                key={space.id}
                type="button"
                role="radio"
                aria-checked={selectedSpace === space.id}
                className={`${styles.spaceCard} ${selectedSpace === space.id ? styles.selected : ''}`}
                onClick={() => setSelectedSpace(space.id)}
                disabled={isApplying}
              >
                <div className={styles.spaceCardTop}>
                  <span className={styles.spaceName}>{space.name}</span>
                  <span className={styles.spaceBadge}>{space.badge}</span>
                </div>
                <span className={styles.spaceDesc}>{space.description}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.skipButton}
            onClick={handleSkip}
            disabled={isApplying}
          >
            Skip
          </button>
          <button
            type="button"
            className={styles.applyButton}
            onClick={handleApply}
            disabled={isApplying}
          >
            {isApplying ? 'Applying...' : 'Apply & Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
