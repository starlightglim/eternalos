/**
 * StickerBook — Interactive EternalOS Sticker Binder App
 *
 * Peel & drag stickers straight out of your binder onto the desktop canvas,
 * claim airdropped / achievement holographic badges, and create your own
 * die-cut vinyl stickers.
 */

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useAppearanceStore } from '../../stores/appearanceStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { useWindowStore } from '../../stores/windowStore';
import {
  useStickerBookStore,
  type DraggingStickerPayload,
} from '../../stores/stickerBookStore';
import {
  ACHIEVEMENT_STICKERS,
  STARTER_STICKERS,
  getStickerArtworkUrl,
  type StickerCategory,
  type StickerRarity,
} from '../../utils/stickerCatalog';
import {
  STICKER_BOOK_TAB_EVENT,
  type StickerBookTab,
} from '../../utils/openStickerBook';
import {
  MAX_DESKTOP_STICKERS,
  placeStickerOnDesktop,
} from '../desktop/stickerPlacement';
import { getMenuBarHeight } from '../../utils/layout';
import { StickerCreatorStudio } from './StickerCreatorStudio';
import styles from './StickerBook.module.css';

const BOOK_TABS: Array<{ id: StickerBookTab; label: string }> = [
  { id: 'pack', label: 'Starter Pack' },
  { id: 'achievements', label: 'Drops & Badges' },
  { id: 'mine', label: 'My Stickers' },
  { id: 'create', label: '+ Create' },
];

const PACK_CATEGORIES: Array<{ id: StickerCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'cute', label: 'Cute' },
  { id: 'retro', label: 'Retro' },
  { id: 'celestial', label: 'Celestial' },
  { id: 'cozy', label: 'Cozy' },
];

const RARITY_LABELS: Record<StickerRarity, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

const hasNativeFocusGroup =
  typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype;

export function StickerBook() {
  const uid = useAuthStore((s) => s.user?.uid);
  const accentColor = useAppearanceStore((s) => s.appearance.accentColor);
  const borderColor = useAppearanceStore((s) => s.appearance.windowBorderColor);
  const customCSS = useAppearanceStore((s) => s.appearance.customCSS);
  const desktopItems = useDesktopStore((s) => s.items);

  const customStickers = useStickerBookStore((s) => s.customStickers);
  const claimedAirdrops = useStickerBookStore((s) => s.claimedAirdrops);
  const extraAirdrops = useStickerBookStore((s) => s.extraAirdrops);
  const hydrateForUser = useStickerBookStore((s) => s.hydrateForUser);
  const addCustomSticker = useStickerBookStore((s) => s.addCustomSticker);
  const removeCustomSticker = useStickerBookStore((s) => s.removeCustomSticker);
  const claimAirdrop = useStickerBookStore((s) => s.claimAirdrop);
  const startDrag = useStickerBookStore((s) => s.startDrag);

  const [activeTab, setActiveTab] = useState<StickerBookTab>('pack');
  const [packCategory, setPackCategory] = useState<StickerCategory>('all');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isDocked, setIsDocked] = useState(false);

  const preDockRectRef = useRef<{
    position: { x: number; y: number };
    size: { width: number; height: number };
  } | null>(null);
  const tablistRef = useRef<HTMLDivElement>(null);
  const pendingDragRef = useRef<{
    payload: DraggingStickerPayload;
    startX: number;
    startY: number;
    started: boolean;
  } | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const tabIdPrefix = useId();

  useEffect(() => {
    hydrateForUser(uid);
  }, [hydrateForUser, uid]);

  useEffect(() => {
    const onTabEvent = (e: Event) => {
      const next = (e as CustomEvent<StickerBookTab>).detail;
      if (next) setActiveTab(next);
    };
    window.addEventListener(STICKER_BOOK_TAB_EVENT, onTabEvent);
    return () => {
      window.removeEventListener(STICKER_BOOK_TAB_EVENT, onTabEvent);
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  const flashStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
    if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
      statusTimerRef.current = null;
    }, 3200);
  }, []);

  // Desktop counts for live achievement evaluation + cap display
  const activeDesktopStickers = useMemo(
    () => desktopItems.filter((i) => i.type === 'sticker' && !i.isTrashed),
    [desktopItems]
  );
  const publicItemsCount = useMemo(
    () => desktopItems.filter((i) => i.isPublic && !i.isTrashed && i.type !== 'sticker').length,
    [desktopItems]
  );

  // Evaluate unlocked achievements & claimable airdrops live
  const achievementStatus = useMemo(() => {
    return ACHIEVEMENT_STICKERS.map((def) => {
      if (def.source === 'airdrop') {
        const claimed = claimedAirdrops.includes(def.id);
        return {
          ...def,
          unlocked: claimed,
          claimable: !claimed,
          progress: claimed ? 'Claimed' : 'Ready to claim',
        };
      }

      let unlocked = false;
      let progress = def.requirement;

      if (def.id === 'badge:first-stamp') {
        unlocked = activeDesktopStickers.length >= 1;
        progress = unlocked ? 'Unlocked' : '0 / 1 sticker placed';
      } else if (def.id === 'badge:sticker-maker') {
        unlocked = customStickers.length >= 1;
        progress = unlocked ? 'Unlocked' : '0 / 1 created';
      } else if (def.id === 'badge:css-wizard') {
        unlocked = Boolean(customCSS && customCSS.trim().length > 0);
        progress = unlocked ? 'Unlocked' : 'Save any Custom CSS';
      } else if (def.id === 'badge:curator') {
        unlocked = publicItemsCount >= 3;
        progress = unlocked ? 'Unlocked' : `${publicItemsCount} / 3 public items`;
      } else if (def.id === 'badge:collector') {
        unlocked = activeDesktopStickers.length >= 5;
        progress = unlocked ? 'Unlocked' : `${activeDesktopStickers.length} / 5 stickers`;
      }

      return { ...def, unlocked, claimable: false, progress };
    });
  }, [
    activeDesktopStickers.length,
    claimedAirdrops,
    customCSS,
    customStickers.length,
    publicItemsCount,
  ]);

  const unclaimedDropCount = useMemo(
    () =>
      achievementStatus.filter((a) => a.claimable).length +
      extraAirdrops.filter((d) => !d.claimed).length,
    [achievementStatus, extraAirdrops]
  );

  const handleQuickPlace = useCallback(
    async (payload: DraggingStickerPayload) => {
      const result = await placeStickerOnDesktop(payload);
      if (result.ok) {
        flashStatus(`Placed "${payload.label}" on your desktop!`);
      } else {
        flashStatus(result.message);
      }
    },
    [flashStatus]
  );

  // Pointer drag initiation (4px threshold peels the sticker off the page)
  const beginStickerPointerDrag = useCallback(
    (e: React.PointerEvent, payload: DraggingStickerPayload) => {
      if (e.button !== 0) return;
      if (activeDesktopStickers.length >= MAX_DESKTOP_STICKERS) {
        flashStatus(`Desktop sticker limit reached (${MAX_DESKTOP_STICKERS} max).`);
        return;
      }

      const startX = e.clientX;
      const startY = e.clientY;
      pendingDragRef.current = { payload, startX, startY, started: false };

      const onMove = (moveEvt: PointerEvent) => {
        const pending = pendingDragRef.current;
        if (!pending || pending.started) return;
        const dist = Math.hypot(moveEvt.clientX - pending.startX, moveEvt.clientY - pending.startY);
        if (dist >= 4) {
          pending.started = true;
          startDrag(pending.payload, moveEvt.clientX, moveEvt.clientY);
          cleanup();
        }
      };

      const onUp = () => {
        pendingDragRef.current = null;
        cleanup();
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
      };

      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
    },
    [activeDesktopStickers.length, flashStatus, startDrag]
  );

  const toggleDocked = useCallback(() => {
    const store = useWindowStore.getState();
    const win = store.windows.find((w) => w.contentType === 'sticker-book');
    if (!win) return;

    if (!isDocked) {
      preDockRectRef.current = {
        position: { ...win.position },
        size: { ...win.size },
      };
      const drawerWidth = Math.min(384, Math.max(336, Math.round(window.innerWidth * 0.3)));
      const menuH = getMenuBarHeight();
      const drawerHeight = Math.max(400, window.innerHeight - menuH - 16);
      store.setWindowGeometries({
        [win.id]: {
          position: { x: Math.max(8, window.innerWidth - drawerWidth - 8), y: 8 },
          size: { width: drawerWidth, height: drawerHeight },
        },
      });
      setIsDocked(true);
    } else {
      const prev = preDockRectRef.current ?? {
        position: { x: 140, y: 40 },
        size: { width: 580, height: 520 },
      };
      store.setWindowGeometries({ [win.id]: prev });
      setIsDocked(false);
    }
  }, [isDocked]);

  const handleTablistKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (hasNativeFocusGroup) return;
    const list = tablistRef.current;
    if (!list) return;
    const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const currentIndex = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (currentIndex === -1) return;

    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (currentIndex + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;

    if (nextIdx !== -1) {
      e.preventDefault();
      const targetTab = BOOK_TABS[nextIdx];
      if (targetTab) setActiveTab(targetTab.id);
      tabs[nextIdx].focus();
    }
  }, []);

  const filteredPack = useMemo(
    () =>
      packCategory === 'all'
        ? STARTER_STICKERS
        : STARTER_STICKERS.filter((s) => s.category === packCategory),
    [packCategory]
  );

  const handleSaveCreatedSticker = useCallback(
    async (label: string, dataUrl: string, placeImmediately: boolean) => {
      const saved = addCustomSticker({
        label,
        dataUrl,
        width: 96,
        height: 96,
      });

      if (placeImmediately) {
        const res = await placeStickerOnDesktop({
          kind: 'custom',
          dataUrl: saved.dataUrl,
          label: saved.label,
          previewSrc: saved.dataUrl,
          size: 96,
        });
        flashStatus(
          res.ok
            ? `Created & placed "${saved.label}" on your desktop!`
            : `Saved "${saved.label}" to My Stickers (${res.message})`
        );
      } else {
        flashStatus(`Saved "${saved.label}" to My Stickers! Drag it onto your desktop anytime.`);
      }
      setActiveTab('mine');
    },
    [addCustomSticker, flashStatus]
  );

  return (
    <div className={styles.book} data-theme-immune="true" data-no-drag="true">
      {/* Binder Header */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <span className={styles.binderTitle}>Sticker Book</span>
          <span className={styles.desktopCount}>
            {activeDesktopStickers.length} / {MAX_DESKTOP_STICKERS} on desktop
          </span>
        </div>
        <div className={styles.headerRight}>
          <span className={styles.dragHint}>Drag any sticker onto your desktop</span>
          <button
            type="button"
            className={styles.dockBtn}
            aria-pressed={isDocked}
            onClick={toggleDocked}
            title={isDocked ? 'Float Sticker Book window' : 'Dock to right side for easy dragging'}
          >
            {isDocked ? '❐ Float' : '◫ Dock'}
          </button>
        </div>
      </div>

      {/* Single-row Binder Tabs */}
      <div
        ref={tablistRef}
        role="tablist"
        aria-label="Sticker Book pages"
        className={styles.tablist}
        onKeyDown={handleTablistKeyDown}
        {...({ focusgroup: 'tablist nomemory' } as Record<string, string>)}
      >
        {BOOK_TABS.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              id={`${tabIdPrefix}-tab-${tab.id}`}
              role="tab"
              aria-selected={isSelected}
              tabIndex={hasNativeFocusGroup ? undefined : isSelected ? 0 : -1}
              className={styles.tabBtn}
              onClick={() => setActiveTab(tab.id)}
              {...(isSelected ? ({ focusgroupstart: '' } as Record<string, string>) : {})}
            >
              <span>{tab.label}</span>
              {tab.id === 'achievements' && unclaimedDropCount > 0 && (
                <span className={styles.dropPip} aria-label={`${unclaimedDropCount} unclaimed drop`}>
                  {unclaimedDropCount}
                </span>
              )}
              {tab.id === 'mine' && customStickers.length > 0 && (
                <span className={styles.countChip}>{customStickers.length}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Scrapbook Sheet Body */}
      <div
        role="tabpanel"
        aria-labelledby={`${tabIdPrefix}-tab-${activeTab}`}
        className={styles.sheetScroll}
      >
        {/* TAB 1: STARTER PACK */}
        {activeTab === 'pack' && (
          <div className={styles.sheetInner}>
            <div className={styles.filterBar}>
              {PACK_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={styles.filterPill}
                  aria-pressed={packCategory === cat.id}
                  onClick={() => setPackCategory(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className={styles.stickerGrid}>
              {filteredPack.map((sticker) => {
                const src = getStickerArtworkUrl(sticker.id, accentColor, borderColor) ?? '';
                const payload: DraggingStickerPayload = {
                  kind: 'builtin',
                  stickerId: sticker.id,
                  label: sticker.label,
                  previewSrc: src,
                  size: sticker.defaultSize ?? 88,
                };
                return (
                  <div
                    key={sticker.id}
                    className={styles.stickerTile}
                    onPointerDown={(e) => beginStickerPointerDrag(e, payload)}
                    onDoubleClick={() => void handleQuickPlace(payload)}
                    title={`Drag "${sticker.label}" onto your desktop (or double-click to stamp)`}
                  >
                    <div className={styles.vinylWrap}>
                      {src && (
                        <img
                          src={src}
                          alt={sticker.label}
                          className={styles.stickerImg}
                          draggable={false}
                        />
                      )}
                    </div>
                    <span className={styles.tileLabel}>{sticker.label}</span>
                    <button
                      type="button"
                      className={styles.quickPlaceBtn}
                      aria-label={`Place ${sticker.label} on desktop`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => void handleQuickPlace(payload)}
                    >
                      + Place
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: ACHIEVEMENTS & AIRDROPS */}
        {activeTab === 'achievements' && (
          <div className={styles.sheetInner}>
            <div className={styles.dropBanner}>
              <div>
                <div className={styles.dropBannerTitle}>Achievements &amp; Airdrops</div>
                <div className={styles.dropBannerSub}>
                  Unlock foil stickers by building your room — future community airdrops will land right here.
                </div>
              </div>
            </div>

            <div className={styles.achievementGrid}>
              {achievementStatus.map((ach) => {
                const src = getStickerArtworkUrl(ach.id, accentColor, borderColor) ?? '';
                const payload: DraggingStickerPayload = {
                  kind: 'builtin',
                  stickerId: ach.id,
                  label: ach.label,
                  previewSrc: src,
                  size: 92,
                };

                return (
                  <div
                    key={ach.id}
                    className={`${styles.achCard} ${
                      ach.unlocked
                        ? styles.achCardUnlocked
                        : ach.claimable
                          ? styles.achCardClaimable
                          : styles.achCardLocked
                    }`}
                    onPointerDown={
                      ach.unlocked ? (e) => beginStickerPointerDrag(e, payload) : undefined
                    }
                    onDoubleClick={ach.unlocked ? () => void handleQuickPlace(payload) : undefined}
                  >
                    <div className={styles.achTop}>
                      <span className={`${styles.rarityBadge} ${styles[`rarity_${ach.rarity}`]}`}>
                        {ach.airdropLabel ?? RARITY_LABELS[ach.rarity]}
                      </span>
                      <span className={styles.achProgress}>{ach.progress}</span>
                    </div>

                    <div className={styles.achBody}>
                      <div className={styles.achArtWrap}>
                        {src && (
                          <img
                            src={src}
                            alt={ach.label}
                            className={`${styles.achImg} ${!ach.unlocked && !ach.claimable ? styles.achImgLocked : ''}`}
                            draggable={false}
                          />
                        )}
                      </div>
                      <div className={styles.achMeta}>
                        <div className={styles.achTitle}>{ach.label}</div>
                        <div className={styles.achDesc}>{ach.description}</div>
                      </div>
                    </div>

                    <div className={styles.achActions}>
                      {ach.claimable ? (
                        <button
                          type="button"
                          className={styles.claimBtn}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => {
                            claimAirdrop(ach.id);
                            flashStatus(`Claimed "${ach.label}" airdrop! Drag it onto your desktop.`);
                          }}
                        >
                          ✦ Claim Airdrop
                        </button>
                      ) : ach.unlocked ? (
                        <button
                          type="button"
                          className={styles.quickPlaceBtn}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => void handleQuickPlace(payload)}
                        >
                          + Place (or Drag)
                        </button>
                      ) : (
                        <span className={styles.lockedHint}>{ach.requirement}</span>
                      )}
                    </div>
                  </div>
                );
              })}

              {extraAirdrops.map((drop) => {
                const src =
                  drop.artworkId.startsWith('data:') || drop.artworkId.startsWith('/')
                    ? drop.artworkId
                    : getStickerArtworkUrl(drop.artworkId, accentColor, borderColor) ?? '';
                const isCustomUrl = src.startsWith('data:image/png') || src.startsWith('data:image/webp');
                const payload: DraggingStickerPayload = isCustomUrl
                  ? {
                      kind: 'custom',
                      dataUrl: src,
                      label: drop.label,
                      previewSrc: src,
                      size: 92,
                    }
                  : {
                      kind: 'builtin',
                      stickerId: drop.artworkId,
                      label: drop.label,
                      previewSrc: src,
                      size: 92,
                    };

                return (
                  <div
                    key={drop.id}
                    className={`${styles.achCard} ${
                      drop.claimed ? styles.achCardUnlocked : styles.achCardClaimable
                    }`}
                    onPointerDown={
                      drop.claimed ? (e) => beginStickerPointerDrag(e, payload) : undefined
                    }
                  >
                    <div className={styles.achTop}>
                      <span className={`${styles.rarityBadge} ${styles[`rarity_${drop.rarity}`]}`}>
                        {drop.airdropLabel}
                      </span>
                      <span className={styles.achProgress}>
                        {drop.claimed ? 'Claimed' : 'New Airdrop'}
                      </span>
                    </div>
                    <div className={styles.achBody}>
                      <div className={styles.achArtWrap}>
                        {src && <img src={src} alt={drop.label} className={styles.achImg} draggable={false} />}
                      </div>
                      <div className={styles.achMeta}>
                        <div className={styles.achTitle}>{drop.label}</div>
                        <div className={styles.achDesc}>{drop.description}</div>
                      </div>
                    </div>
                    <div className={styles.achActions}>
                      {!drop.claimed ? (
                        <button
                          type="button"
                          className={styles.claimBtn}
                          onClick={() => {
                            claimAirdrop(drop.id);
                            flashStatus(`Claimed "${drop.label}" airdrop!`);
                          }}
                        >
                          ✦ Claim Airdrop
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={styles.quickPlaceBtn}
                          onClick={() => void handleQuickPlace(payload)}
                        >
                          + Place (or Drag)
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: MY STICKERS */}
        {activeTab === 'mine' && (
          <div className={styles.sheetInner}>
            {customStickers.length === 0 ? (
              <div className={styles.emptyMine}>
                <div className={styles.emptyTitle}>No custom stickers yet</div>
                <p className={styles.emptySub}>
                  Draw your own vinyl sticker, stamp emojis, or turn any photo into a die-cut heart, star, or circle cutout.
                </p>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => setActiveTab('create')}
                >
                  + Create Your First Sticker
                </button>
              </div>
            ) : (
              <div className={styles.stickerGrid}>
                {customStickers.map((sticker) => {
                  const payload: DraggingStickerPayload = {
                    kind: 'custom',
                    dataUrl: sticker.dataUrl,
                    label: sticker.label,
                    previewSrc: sticker.dataUrl,
                    size: sticker.width || 96,
                  };
                  return (
                    <div
                      key={sticker.id}
                      className={styles.stickerTile}
                      onPointerDown={(e) => beginStickerPointerDrag(e, payload)}
                      onDoubleClick={() => void handleQuickPlace(payload)}
                      title={`Drag "${sticker.label}" onto your desktop`}
                    >
                      <button
                        type="button"
                        className={styles.deleteTileBtn}
                        aria-label={`Remove ${sticker.label} from Sticker Book`}
                        title="Remove from Sticker Book"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => {
                          removeCustomSticker(sticker.id);
                          flashStatus(`Removed "${sticker.label}" from Sticker Book.`);
                        }}
                      >
                        ×
                      </button>
                      <div className={styles.vinylWrap}>
                        <img
                          src={sticker.dataUrl}
                          alt={sticker.label}
                          className={styles.stickerImg}
                          draggable={false}
                        />
                      </div>
                      <span className={styles.tileLabel}>{sticker.label}</span>
                      <button
                        type="button"
                        className={styles.quickPlaceBtn}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => void handleQuickPlace(payload)}
                      >
                        + Place
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: CREATE STICKER STUDIO */}
        {activeTab === 'create' && (
          <div className={styles.sheetInner}>
            <StickerCreatorStudio onSaveSticker={handleSaveCreatedSticker} />
          </div>
        )}
      </div>

      {/* Live Feedback Bar */}
      <div className={styles.footer} role="status">
        <span>
          {statusMessage ??
            'Tip: Drag any sticker straight out of this window onto your desktop, or click a placed sticker to rotate, flip & resize.'}
        </span>
      </div>
    </div>
  );
}
