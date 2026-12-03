/**
 * StickerBook — Skeuomorphic Open Hardcover & Spiral-Bound Sticker Album
 *
 * Designed like a real physical childhood/scrapbook sticker album lying open:
 *   - Stitched faux-leather hardcover peeking around stacked paper page edges
 *   - Physical pastel index divider tabs protruding from the top edge
 *   - Two-page spread on cream glossy release paper with 3D metallic twin-wire
 *     spiral rings, satin ribbon bookmark, curved spine shadows, and page-turn
 *     dog-ear corners (folds cleanly to a single spiral page when docked!)
 *   - Stickers stick directly onto the release paper with subtle organic tilt
 *     and realistic peel-up lift on hover/drag
 *   - Wax-sealed Airdrop Envelope + debossed Achievement peel slots
 *   - Craft-mat & ink-well Creator Studio spread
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
  type CatalogSticker,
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
import { StickerCreatorSpread } from './StickerCreatorStudio';
import styles from './StickerBook.module.css';

const BOOK_TABS: Array<{ id: StickerBookTab; label: string; colorClass: string }> = [
  { id: 'pack', label: 'Starter Pack', colorClass: 'tabPink' },
  { id: 'achievements', label: 'Drops & Badges', colorClass: 'tabGold' },
  { id: 'mine', label: 'My Stickers', colorClass: 'tabMint' },
  { id: 'create', label: '+ Create', colorClass: 'tabSky' },
];

const RARITY_LABELS: Record<StickerRarity, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

const TILT_ANGLES = [-3.2, 2.4, -1.5, 3.1, -2.2, 1.8, -2.8, 2.0, 1.2, -1.9];
const BINDER_RINGS = [0, 1, 2, 3, 4, 5];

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
  const [packSpread, setPackSpread] = useState<0 | 1>(0);
  const [pageTurnAnim, setPageTurnAnim] = useState<'none' | 'next' | 'prev'>('none');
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
  const turnTimerRef = useRef<number | null>(null);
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
      if (turnTimerRef.current !== null) window.clearTimeout(turnTimerRef.current);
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

  const triggerTurn = useCallback((dir: 'next' | 'prev', nextSpread: 0 | 1) => {
    setPackSpread(nextSpread);
    setPageTurnAnim(dir);
    if (turnTimerRef.current !== null) window.clearTimeout(turnTimerRef.current);
    turnTimerRef.current = window.setTimeout(() => {
      setPageTurnAnim('none');
      turnTimerRef.current = null;
    }, 280);
  }, []);

  const activeDesktopStickers = useMemo(
    () => desktopItems.filter((i) => i.type === 'sticker' && !i.isTrashed),
    [desktopItems]
  );
  const publicItemsCount = useMemo(
    () => desktopItems.filter((i) => i.isPublic && !i.isTrashed && i.type !== 'sticker').length,
    [desktopItems]
  );

  // Split starter pack into 4 curated physical pages (2 two-page spreads)
  const cuteStickers = useMemo(() => STARTER_STICKERS.filter((s) => s.category === 'cute'), []);
  const retroStickers = useMemo(() => STARTER_STICKERS.filter((s) => s.category === 'retro'), []);
  const celestialStickers = useMemo(
    () => STARTER_STICKERS.filter((s) => s.category === 'celestial'),
    []
  );
  const cozyStickers = useMemo(() => STARTER_STICKERS.filter((s) => s.category === 'cozy'), []);

  // Split user's own stickers across left & right pages evenly
  const myLeftStickers = useMemo(
    () => customStickers.filter((_, idx) => idx % 2 === 0),
    [customStickers]
  );
  const myRightStickers = useMemo(
    () => customStickers.filter((_, idx) => idx % 2 === 1),
    [customStickers]
  );

  const achievementStatus = useMemo(() => {
    return ACHIEVEMENT_STICKERS.map((def) => {
      if (def.source === 'airdrop') {
        const claimed = claimedAirdrops.includes(def.id);
        return {
          ...def,
          unlocked: claimed,
          claimable: !claimed,
          progress: claimed ? 'Claimed' : 'Sealed Drop',
        };
      }

      let unlocked = false;
      let progress = def.requirement;

      if (def.id === 'badge:first-stamp') {
        unlocked = activeDesktopStickers.length >= 1;
        progress = unlocked ? 'Earned' : '0 / 1 placed';
      } else if (def.id === 'badge:sticker-maker') {
        unlocked = customStickers.length >= 1;
        progress = unlocked ? 'Earned' : '0 / 1 created';
      } else if (def.id === 'badge:css-wizard') {
        unlocked = Boolean(customCSS && customCSS.trim().length > 0);
        progress = unlocked ? 'Earned' : 'Save Custom CSS';
      } else if (def.id === 'badge:curator') {
        unlocked = publicItemsCount >= 3;
        progress = unlocked ? 'Earned' : `${publicItemsCount} / 3 public`;
      } else if (def.id === 'badge:collector') {
        unlocked = activeDesktopStickers.length >= 5;
        progress = unlocked ? 'Earned' : `${activeDesktopStickers.length} / 5 placed`;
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

  const builtInAirdrops = useMemo(
    () => achievementStatus.filter((a) => a.source === 'airdrop'),
    [achievementStatus]
  );
  const milestoneBadges = useMemo(
    () => achievementStatus.filter((a) => a.source === 'achievement'),
    [achievementStatus]
  );

  const unclaimedDropCount = useMemo(
    () =>
      builtInAirdrops.filter((a) => a.claimable).length +
      extraAirdrops.filter((d) => !d.claimed).length,
    [builtInAirdrops, extraAirdrops]
  );

  const handleQuickPlace = useCallback(
    async (payload: DraggingStickerPayload) => {
      const result = await placeStickerOnDesktop(payload);
      if (result.ok) {
        flashStatus(`Peeled & stuck "${payload.label}" onto your desktop!`);
      } else {
        flashStatus(result.message);
      }
    },
    [flashStatus]
  );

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
        const pending = pendingDragRef.current;
        pendingDragRef.current = null;
        cleanup();
        if (pending && !pending.started) {
          void handleQuickPlace(pending.payload);
        }
      };

      const onCancel = () => {
        pendingDragRef.current = null;
        cleanup();
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onCancel, true);
      };

      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onCancel, true);
    },
    [activeDesktopStickers.length, flashStatus, handleQuickPlace, startDrag]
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
      const drawerWidth = Math.min(392, Math.max(344, Math.round(window.innerWidth * 0.31)));
      const menuH = getMenuBarHeight();
      const drawerHeight = Math.max(440, window.innerHeight - menuH - 16);
      store.setWindowGeometries({
        [win.id]: {
          position: { x: Math.max(8, window.innerWidth - drawerWidth - 8), y: 8 },
          size: { width: drawerWidth, height: drawerHeight },
        },
      });
      setIsDocked(true);
    } else {
      const prev = preDockRectRef.current ?? {
        position: { x: 180, y: 38 },
        size: { width: 740, height: 530 },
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
            ? `Peeled & placed "${saved.label}" on your desktop!`
            : `Tucked "${saved.label}" into My Stickers (${res.message})`
        );
      } else {
        flashStatus(`Tucked "${saved.label}" into My Stickers! Peel & drag it anytime.`);
      }
      setActiveTab('mine');
    },
    [addCustomSticker, flashStatus]
  );

  const spineNode = (
    <div className={styles.spineColumn} aria-hidden="true">
      <div className={styles.spineCrease} />
      <div className={styles.ringStack}>
        {BINDER_RINGS.map((ring) => (
          <div key={ring} className={styles.binderRingUnit}>
            <span className={styles.punchHoleLeft} />
            <span className={styles.wireCoil} />
            <span className={styles.punchHoleRight} />
          </div>
        ))}
      </div>
    </div>
  );

  const renderPeelSticker = (sticker: CatalogSticker, index: number) => {
    const src = getStickerArtworkUrl(sticker.id, accentColor, borderColor) ?? '';
    const payload: DraggingStickerPayload = {
      kind: 'builtin',
      stickerId: sticker.id,
      label: sticker.label,
      previewSrc: src,
      size: sticker.defaultSize ?? 88,
    };
    const tilt = TILT_ANGLES[index % TILT_ANGLES.length];

    return (
      <div
        key={sticker.id}
        role="button"
        tabIndex={0}
        className={styles.peelSlot}
        style={{ '--tilt': `${tilt}deg` } as React.CSSProperties}
        onPointerDown={(e) => beginStickerPointerDrag(e, payload)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            void handleQuickPlace(payload);
          }
        }}
        title={sticker.label}
      >
        <div className={styles.peelArtwork}>
          {src && (
            <img
              src={src}
              alt={sticker.label}
              className={styles.vinylImg}
              draggable={false}
            />
          )}
        </div>
        <span className={styles.handwrittenCaption}>{sticker.label}</span>
      </div>
    );
  };

  const leftPageNum =
    activeTab === 'pack'
      ? packSpread === 0
        ? '01'
        : '03'
      : activeTab === 'achievements'
        ? '05'
        : activeTab === 'mine'
          ? '07'
          : '09';

  const rightPageNum =
    activeTab === 'pack'
      ? packSpread === 0
        ? '02'
        : '04'
      : activeTab === 'achievements'
        ? '06'
        : activeTab === 'mine'
          ? '08'
          : '10';

  return (
    <div className={styles.bookShell} data-theme-immune="true" data-no-drag="true">
      {/* Top Leather Cover Edge + Physical Protruding Paper Index Tabs */}
      <div className={styles.topRail}>
        <div
          ref={tablistRef}
          role="tablist"
          aria-label="Sticker Book index tabs"
          className={styles.indexTabList}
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
                className={`${styles.indexTab} ${styles[tab.colorClass]}`}
                onClick={() => setActiveTab(tab.id)}
                {...(isSelected ? ({ focusgroupstart: '' } as Record<string, string>) : {})}
              >
                <span>{tab.label}</span>
                {tab.id === 'achievements' && unclaimedDropCount > 0 && (
                  <span
                    className={styles.waxPip}
                    aria-label={`${unclaimedDropCount} sealed airdrop`}
                  >
                    {unclaimedDropCount}
                  </span>
                )}
                {tab.id === 'mine' && customStickers.length > 0 && (
                  <span className={styles.tabCount}>{customStickers.length}</span>
                )}
              </button>
            );
          })}
        </div>

        <div className={styles.coverTools}>
          <span className={styles.brassCounter} title="Stickers currently placed on your desktop">
            {activeDesktopStickers.length}/{MAX_DESKTOP_STICKERS}
          </span>
          <button
            type="button"
            className={styles.brassDockBtn}
            aria-pressed={isDocked}
            onClick={toggleDocked}
            title={isDocked ? 'Open full two-page book spread' : 'Fold to single spiral page on right'}
          >
            {isDocked ? '❐ Spread' : '◫ Dock'}
          </button>
        </div>
      </div>

      {/* Hardcover Frame enclosing the Open Two-Page Book */}
      <div className={styles.leatherCover}>
        {/* Gold embossed corner protectors */}
        <span className={`${styles.cornerBrass} ${styles.cornerTL}`} aria-hidden="true" />
        <span className={`${styles.cornerBrass} ${styles.cornerTR}`} aria-hidden="true" />
        <span className={`${styles.cornerBrass} ${styles.cornerBL}`} aria-hidden="true" />
        <span className={`${styles.cornerBrass} ${styles.cornerBR}`} aria-hidden="true" />

        {/* Satin ribbon bookmark draped from the top spine */}
        <div className={styles.ribbonBookmark} aria-hidden="true" />

        {/* Stacked paper deck on outer left/right edges */}
        <div
          role="tabpanel"
          aria-labelledby={`${tabIdPrefix}-tab-${activeTab}`}
          className={`${styles.openBook} ${
            pageTurnAnim === 'next'
              ? styles.turnNext
              : pageTurnAnim === 'prev'
                ? styles.turnPrev
                : ''
          }`}
        >
          {activeTab === 'create' ? (
            <StickerCreatorSpread
              onSaveSticker={handleSaveCreatedSticker}
              spine={spineNode}
              leftPageNum={leftPageNum}
              rightPageNum={rightPageNum}
            />
          ) : (
            <>
              {/* ================= LEFT PAGE ================= */}
              <div className={`${styles.page} ${styles.leftPage}`}>
                <div className={styles.pageScroll}>
                  {activeTab === 'pack' && (
                <>
                  <div className={styles.washiHeader}>
                    <span className={`${styles.washiTape} ${styles.washiPink}`}>
                      {packSpread === 0 ? 'Cute & Sweet' : 'Celestial & Sky'}
                    </span>
                  </div>
                  <div className={styles.releaseGrid}>
                    {(packSpread === 0 ? cuteStickers : celestialStickers).map((s, i) =>
                      renderPeelSticker(s, i)
                    )}
                  </div>
                </>
              )}

              {activeTab === 'achievements' && (
                <>
                  <div className={styles.washiHeader}>
                    <span className={`${styles.washiTape} ${styles.washiGold}`}>
                      Airdrop Pocket
                    </span>
                    <span className={styles.pageNote}>Special creator drops</span>
                  </div>

                  <div className={styles.airdropStack}>
                    {builtInAirdrops.map((drop) => {
                      const src = getStickerArtworkUrl(drop.id, accentColor, borderColor) ?? '';
                      const payload: DraggingStickerPayload = {
                        kind: 'builtin',
                        stickerId: drop.id,
                        label: drop.label,
                        previewSrc: src,
                        size: 94,
                      };
                      return (
                        <div
                          key={drop.id}
                          role={drop.unlocked ? 'button' : undefined}
                          tabIndex={drop.unlocked ? 0 : undefined}
                          className={`${styles.airdropEnvelope} ${
                            drop.unlocked ? styles.airdropOpened : styles.airdropSealed
                          }`}
                          onPointerDown={
                            drop.unlocked ? (e) => beginStickerPointerDrag(e, payload) : undefined
                          }
                          onKeyDown={
                            drop.unlocked
                              ? (e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    void handleQuickPlace(payload);
                                  }
                                }
                              : undefined
                          }
                        >
                          <div className={styles.envelopeTop}>
                            <span className={`${styles.foilTag} ${styles[`rarity_${drop.rarity}`]}`}>
                              {drop.airdropLabel ?? 'Airdrop'}
                            </span>
                            <span className={styles.envelopeState}>{drop.progress}</span>
                          </div>
                          <div className={styles.envelopeCenter}>
                            {src && (
                              <img
                                src={src}
                                alt={drop.label}
                                className={`${styles.foilStickerImg} ${
                                  !drop.unlocked ? styles.foilPreviewDim : ''
                                }`}
                                draggable={false}
                              />
                            )}
                            <div className={styles.envelopeText}>
                              <div className={styles.envelopeTitle}>{drop.label}</div>
                              <div className={styles.envelopeDesc}>{drop.description}</div>
                            </div>
                          </div>
                          {drop.claimable && (
                            <div className={styles.envelopeFooter}>
                              <button
                                type="button"
                                className={styles.waxSealBtn}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => {
                                  claimAirdrop(drop.id);
                                  flashStatus(`Claimed "${drop.label}"!`);
                                }}
                              >
                                ✦ Claim Airdrop
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {extraAirdrops.map((drop) => {
                      const src =
                        drop.artworkId.startsWith('data:') || drop.artworkId.startsWith('/')
                          ? drop.artworkId
                          : getStickerArtworkUrl(drop.artworkId, accentColor, borderColor) ?? '';
                      const isCustomUrl =
                        src.startsWith('data:image/png') || src.startsWith('data:image/webp');
                      const payload: DraggingStickerPayload = isCustomUrl
                        ? {
                            kind: 'custom',
                            dataUrl: src,
                            label: drop.label,
                            previewSrc: src,
                            size: 94,
                          }
                        : {
                            kind: 'builtin',
                            stickerId: drop.artworkId,
                            label: drop.label,
                            previewSrc: src,
                            size: 94,
                          };
                      return (
                        <div
                          key={drop.id}
                          role={drop.claimed ? 'button' : undefined}
                          tabIndex={drop.claimed ? 0 : undefined}
                          className={`${styles.airdropEnvelope} ${
                            drop.claimed ? styles.airdropOpened : styles.airdropSealed
                          }`}
                          onPointerDown={
                            drop.claimed ? (e) => beginStickerPointerDrag(e, payload) : undefined
                          }
                          onKeyDown={
                            drop.claimed
                              ? (e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    void handleQuickPlace(payload);
                                  }
                                }
                              : undefined
                          }
                        >
                          <div className={styles.envelopeTop}>
                            <span className={`${styles.foilTag} ${styles[`rarity_${drop.rarity}`]}`}>
                              {drop.airdropLabel}
                            </span>
                            <span className={styles.envelopeState}>
                              {drop.claimed ? 'Claimed' : 'New Drop'}
                            </span>
                          </div>
                          <div className={styles.envelopeCenter}>
                            {src && (
                              <img
                                src={src}
                                alt={drop.label}
                                className={styles.foilStickerImg}
                                draggable={false}
                              />
                            )}
                            <div className={styles.envelopeText}>
                              <div className={styles.envelopeTitle}>{drop.label}</div>
                              <div className={styles.envelopeDesc}>{drop.description}</div>
                            </div>
                          </div>
                          {!drop.claimed && (
                            <div className={styles.envelopeFooter}>
                              <button
                                type="button"
                                className={styles.waxSealBtn}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => {
                                  claimAirdrop(drop.id);
                                  flashStatus(`Claimed "${drop.label}" airdrop!`);
                                }}
                              >
                                ✦ Claim Airdrop
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    <div className={styles.futureDropNote}>
                      Future community airdrops &amp; seasonal event stickers arrive sealed right here.
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'mine' && (
                <>
                  <div className={styles.washiHeader}>
                    <span className={`${styles.washiTape} ${styles.washiMint}`}>
                      My Vinyl Sheet
                    </span>
                    <span className={styles.pageNote}>{customStickers.length} saved</span>
                  </div>
                  {customStickers.length === 0 ? (
                    <div className={styles.emptyPaperNote}>
                      <div className={styles.emptyHeadline}>Your personal pages are blank!</div>
                      <p className={styles.emptyCopy}>
                        Sketch a doodle, stamp an emoji, or punch out a photo with a glossy white die-cut edge.
                      </p>
                      <button
                        type="button"
                        className={styles.primaryPaperBtn}
                        onClick={() => setActiveTab('create')}
                      >
                        ✎ Open Sticker Maker
                      </button>
                    </div>
                  ) : (
                    <div className={styles.releaseGrid}>
                      {myLeftStickers.map((sticker, idx) => {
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
                            role="button"
                            tabIndex={0}
                            className={styles.peelSlot}
                            style={{ '--tilt': `${TILT_ANGLES[idx % TILT_ANGLES.length]}deg` } as React.CSSProperties}
                            onPointerDown={(e) => beginStickerPointerDrag(e, payload)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                void handleQuickPlace(payload);
                              }
                            }}
                            title={sticker.label}
                          >
                            <button
                              type="button"
                              className={styles.removeCornerBtn}
                              aria-label={`Remove ${sticker.label} from Sticker Book`}
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={() => {
                                removeCustomSticker(sticker.id);
                                flashStatus(`Removed "${sticker.label}" from Sticker Book.`);
                              }}
                            >
                              ×
                            </button>
                            <div className={styles.peelArtwork}>
                              <img
                                src={sticker.dataUrl}
                                alt={sticker.label}
                                className={styles.vinylImg}
                                draggable={false}
                              />
                            </div>
                            <span className={styles.handwrittenCaption}>{sticker.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

                </div>

                {/* Bottom Left Page Folio + Curled Previous-Page Corner */}
                <div className={styles.pageFooter}>
                  <span className={styles.pageFolio}>— {leftPageNum} —</span>
                </div>
                {activeTab === 'pack' && packSpread === 1 && (
                  <button
                    type="button"
                    className={styles.pageCurlLeft}
                    aria-label="Flip to previous page"
                    title="Flip to previous page"
                    onClick={() => triggerTurn('prev', 0)}
                  >
                    <span className={styles.curlArrowLeft} aria-hidden="true">↶</span>
                  </button>
                )}
              </div>

              {/* ================= METALLIC SPIRAL RING SPINE ================= */}
              {spineNode}

              {/* ================= RIGHT PAGE ================= */}
              <div className={`${styles.page} ${styles.rightPage}`}>
                <div className={styles.pageScroll}>
              {activeTab === 'pack' && (
                <>
                  <div className={styles.washiHeader}>
                    <span className={`${styles.washiTape} ${styles.washiSky}`}>
                      {packSpread === 0 ? 'Retro Tech' : 'Cozy & Vibes'}
                    </span>
                    <span className={styles.pageNote}>
                      Spread {packSpread + 1} of 2
                    </span>
                  </div>
                  <div className={styles.releaseGrid}>
                    {(packSpread === 0 ? retroStickers : cozyStickers).map((s, i) =>
                      renderPeelSticker(s, i + 3)
                    )}
                  </div>
                </>
              )}

              {activeTab === 'achievements' && (
                <>
                  <div className={styles.washiHeader}>
                    <span className={`${styles.washiTape} ${styles.washiPink}`}>
                      Achievement Badges
                    </span>
                    <span className={styles.pageNote}>
                      {milestoneBadges.filter((b) => b.unlocked).length}/{milestoneBadges.length} unlocked
                    </span>
                  </div>
                  <div className={styles.badgePageGrid}>
                    {milestoneBadges.map((ach, idx) => {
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
                          role={ach.unlocked ? 'button' : undefined}
                          tabIndex={ach.unlocked ? 0 : undefined}
                          className={`${styles.badgeSlot} ${
                            ach.unlocked ? styles.badgeSlotUnlocked : styles.badgeSlotLocked
                          }`}
                          style={{ '--tilt': `${TILT_ANGLES[(idx + 2) % TILT_ANGLES.length]}deg` } as React.CSSProperties}
                          onPointerDown={
                            ach.unlocked ? (e) => beginStickerPointerDrag(e, payload) : undefined
                          }
                          onKeyDown={
                            ach.unlocked
                              ? (e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    void handleQuickPlace(payload);
                                  }
                                }
                              : undefined
                          }
                          title={ach.unlocked ? ach.label : ach.requirement}
                        >
                          <div className={styles.badgeTopRow}>
                            <span className={`${styles.foilTag} ${styles[`rarity_${ach.rarity}`]}`}>
                              {RARITY_LABELS[ach.rarity]}
                            </span>
                            <span className={styles.badgeProgressText}>{ach.progress}</span>
                          </div>
                          <div className={styles.badgeArtBox}>
                            {src && (
                              <img
                                src={src}
                                alt={ach.label}
                                className={`${styles.badgeImg} ${!ach.unlocked ? styles.badgeImgLocked : ''}`}
                                draggable={false}
                              />
                            )}
                          </div>
                          <div className={styles.badgeName}>{ach.label}</div>
                          {!ach.unlocked && <span className={styles.badgeReq}>{ach.requirement}</span>}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {activeTab === 'mine' && (
                <>
                  <div className={styles.washiHeader}>
                    <span className={`${styles.washiTape} ${styles.washiGold}`}>
                      More Custom Cuts
                    </span>
                    <button
                      type="button"
                      className={styles.tinyLinkBtn}
                      onClick={() => setActiveTab('create')}
                    >
                      + New Sticker
                    </button>
                  </div>
                  {myRightStickers.length === 0 ? (
                    <div className={styles.emptyPaperNote}>
                      <div className={styles.emptyCopy}>
                        {customStickers.length === 0
                          ? 'Drag your custom stickers right off these pages onto your desktop wallpaper.'
                          : 'Make another custom sticker to fill up the right page too!'}
                      </div>
                    </div>
                  ) : (
                    <div className={styles.releaseGrid}>
                      {myRightStickers.map((sticker, idx) => {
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
                            role="button"
                            tabIndex={0}
                            className={styles.peelSlot}
                            style={{ '--tilt': `${TILT_ANGLES[(idx + 4) % TILT_ANGLES.length]}deg` } as React.CSSProperties}
                            onPointerDown={(e) => beginStickerPointerDrag(e, payload)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                void handleQuickPlace(payload);
                              }
                            }}
                            title={sticker.label}
                          >
                            <button
                              type="button"
                              className={styles.removeCornerBtn}
                              aria-label={`Remove ${sticker.label} from Sticker Book`}
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={() => {
                                removeCustomSticker(sticker.id);
                                flashStatus(`Removed "${sticker.label}" from Sticker Book.`);
                              }}
                            >
                              ×
                            </button>
                            <div className={styles.peelArtwork}>
                              <img
                                src={sticker.dataUrl}
                                alt={sticker.label}
                                className={styles.vinylImg}
                                draggable={false}
                              />
                            </div>
                            <span className={styles.handwrittenCaption}>{sticker.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

                </div>

                {/* Bottom Right Page Folio + Curled Next-Page Corner */}
                <div className={`${styles.pageFooter} ${styles.pageFooterRight}`}>
                  <span className={styles.pageFolio}>— {rightPageNum} —</span>
                </div>
                {activeTab === 'pack' && packSpread === 0 && (
                  <button
                    type="button"
                    className={styles.pageCurlRight}
                    aria-label="Flip to next page"
                    title="Flip to next page"
                    onClick={() => triggerTurn('next', 1)}
                  >
                    <span className={styles.curlArrowRight} aria-hidden="true">↷</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Transient feedback toast only when an action happens (no static bottom instructions) */}
      {statusMessage && (
        <div className={styles.statusToast} role="status">
          {statusMessage}
        </div>
      )}
    </div>
  );
}
