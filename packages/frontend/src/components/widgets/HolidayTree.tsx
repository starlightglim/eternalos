/**
 * HolidayTree Widget — Authentic Webamp / 1998 old-internet Holiday Tree desktop toy.
 *
 * Features crisp 16-bit pixel-art tree scenes, 16x16 pixel-art trinkets + custom
 * PNG/GIF Sticker Book uploads, sunken glowing LCD countdown + scrolling marquee,
 * Winamp transport pagination for unlimited trinkets (16 per page), and a
 * Winamp Playlist-style searchable All-Trinkets view.
 */

import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import type {
  HolidayCustomTrinket,
  HolidayTreeConfig,
  HolidayTreeOrnament,
  HolidayTreeStyle,
  HolidayTrinketKind,
} from '../../types';
import { useAuthStore } from '../../stores/authStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { useStickerBookStore, resolveStickerBookSrc } from '../../stores/stickerBookStore';
import { STARTER_STICKERS, getStickerArtworkUrl } from '../../utils/stickerCatalog';
import {
  defaultNextNewYearMs,
  hangHolidayTrinket,
  HOLIDAY_TRINKETS,
  MAX_CUSTOM_TREE_TRINKETS,
  ORNAMENTS_PER_PAGE,
  resolveCustomTrinketSrc,
  TREE_BRANCH_SLOTS,
} from '../../services/holidayTree';
import { RichTextWithEmbeds } from '../ui/RichTextWithEmbeds';
import { HolidayTrinketSvg } from './HolidayTrinketSvg';
import styles from './HolidayTree.module.css';

interface HolidayTreeProps {
  itemId: string;
  ownerUid: string;
  config?: HolidayTreeConfig;
  isOwner: boolean;
  onConfigUpdate?: (config: HolidayTreeConfig) => void;
}

const TREE_STYLES: Array<{ id: HolidayTreeStyle; code: string; label: string; swatch: string }> = [
  { id: 'classic', code: '98', label: 'XMAS98.WSZ (Classic)', swatch: '#1e7a44' },
  { id: 'snowy', code: 'IC', label: 'FROST95.WSZ (Ice)', swatch: '#6ba8c9' },
  { id: 'pink', code: '99', label: 'KAWAII99.WSZ (Pink)', swatch: '#e888b0' },
  { id: 'midnight', code: 'FX', label: 'AMP_CRT.WSZ (Aurora)', swatch: '#00d964' },
];

const TREE_ART_BY_STYLE: Record<HolidayTreeStyle, string> = {
  classic: '/holiday-tree/classic-px.webp',
  snowy: '/holiday-tree/snowy-px.webp',
  pink: '/holiday-tree/pink-px.webp',
  midnight: '/holiday-tree/midnight-px.webp',
};

const TRINKET_LABEL_BY_KIND = new Map<string, string>(
  HOLIDAY_TRINKETS.map((t) => [t.kind, t.label])
);

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(3, '0');
}

function formatLcdCountdown(msRemaining: number): { main: string; unit: string } {
  if (msRemaining <= 0) return { main: '00:00', unit: 'OPEN!' };
  const totalSec = Math.floor(msRemaining / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return { main: `${pad2(days)}D:${pad2(hrs)}H`, unit: 'JAN01' };
  return { main: `${pad2(hrs)}:${pad2(mins)}`, unit: 'JAN01' };
}

function parseHandle(author: string): string | null {
  const t = author.trim();
  if (!t.startsWith('@')) return null;
  const h = t.slice(1);
  return /^[a-zA-Z0-9_-]{1,32}$/.test(h) ? h : null;
}

function formatUnlockLabel(unlockAt: number): string {
  return new Date(unlockAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || 128;
      const height = img.naturalHeight || 128;
      URL.revokeObjectURL(objectUrl);
      resolve({ width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: 128, height: 128 });
    };
    img.src = objectUrl;
  });
}

function OrnamentVisual({
  ornament,
  size,
}: {
  ornament: Pick<HolidayTreeOrnament, 'trinket' | 'customTrinketUrl' | 'customTrinketLabel'>;
  size: number;
}) {
  if (ornament.trinket === 'custom' && ornament.customTrinketUrl) {
    return (
      <img
        src={resolveCustomTrinketSrc(ornament.customTrinketUrl)}
        alt={ornament.customTrinketLabel || 'Custom trinket'}
        className={styles.customTrinketImg}
        style={{ width: size, height: size }}
        draggable={false}
      />
    );
  }
  return <HolidayTrinketSvg kind={ornament.trinket === 'custom' ? 'star' : ornament.trinket} size={size} />;
}

export function HolidayTree({ itemId, ownerUid, config, isOwner, onConfigUpdate }: HolidayTreeProps) {
  const updateItem = useDesktopStore((s) => s.updateItem);
  const authUser = useAuthStore((s) => s.user);
  const signedInHandle = authUser?.username ? `@${authUser.username}` : null;

  const treeStyle: HolidayTreeStyle = config?.treeStyle || 'classic';
  const artSrc = TREE_ART_BY_STYLE[treeStyle] || TREE_ART_BY_STYLE.classic;
  const unlockAt = useMemo(
    () =>
      typeof config?.unlockAt === 'number' && Number.isFinite(config.unlockAt)
        ? config.unlockAt
        : defaultNextNewYearMs(),
    [config?.unlockAt]
  );

  const [localOrnaments, setLocalOrnaments] = useState<HolidayTreeOrnament[]>(config?.ornaments || []);
  useEffect(() => {
    setLocalOrnaments(config?.ornaments || []);
  }, [config?.ornaments]);

  const [customTrinkets, setCustomTrinkets] = useState<HolidayCustomTrinket[]>(config?.customTrinkets || []);
  useEffect(() => {
    setCustomTrinkets(config?.customTrinkets || []);
  }, [config?.customTrinkets]);

  const [includeDefaultTrinkets, setIncludeDefaultTrinkets] = useState<boolean>(
    config?.includeDefaultTrinkets !== false
  );
  useEffect(() => {
    setIncludeDefaultTrinkets(config?.includeDefaultTrinkets !== false);
  }, [config?.includeDefaultTrinkets]);

  const showBuiltInTrinkets = includeDefaultTrinkets || customTrinkets.length === 0;

  // Pagination & Playlist-style All-Trinkets view for infinite scalability
  const [viewMode, setViewMode] = useState<'tree' | 'list'>('tree');
  const [page, setPage] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredOrnament, setHoveredOrnament] = useState<HolidayTreeOrnament | null>(null);

  const totalPages = Math.max(1, Math.ceil(localOrnaments.length / ORNAMENTS_PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);

  const visibleOrnaments = useMemo(() => {
    const start = safePage * ORNAMENTS_PER_PAGE;
    return localOrnaments.slice(start, start + ORNAMENTS_PER_PAGE);
  }, [localOrnaments, safePage]);

  const filteredOrnaments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return localOrnaments;
    return localOrnaments.filter(
      (o) =>
        o.author.toLowerCase().includes(q) ||
        (o.customTrinketLabel && o.customTrinketLabel.toLowerCase().includes(q)) ||
        (TRINKET_LABEL_BY_KIND.get(o.trinket) || '').toLowerCase().includes(q) ||
        (o.message && o.message.toLowerCase().includes(q))
    );
  }, [localOrnaments, searchQuery]);

  // Sticker library store (owner-only trinket manager)
  const libraryCustomStickers = useStickerBookStore((s) => s.customStickers);
  const libraryAirdrops = useStickerBookStore((s) => s.airdrops);
  const libraryLoading = useStickerBookStore((s) => s.loading);
  const libraryUploading = useStickerBookStore((s) => s.uploading);
  const hydrateStickerBook = useStickerBookStore((s) => s.hydrateForUser);
  const uploadCustomSticker = useStickerBookStore((s) => s.uploadCustomSticker);

  const [showTrinketManager, setShowTrinketManager] = useState(false);
  const [managerTab, setManagerTab] = useState<'uploads' | 'classics'>('uploads');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showTrinketManager && isOwner) {
      void hydrateStickerBook(authUser?.uid);
    }
  }, [showTrinketManager, isOwner, hydrateStickerBook, authUser?.uid]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const isUnlocked = now >= unlockAt;
  const lcdTime = formatLcdCountdown(unlockAt - now);

  // Modals
  const [selectedOrnament, setSelectedOrnament] = useState<HolidayTreeOrnament | null>(null);
  const [showComposer, setShowComposer] = useState(false);
  const [trinket, setTrinket] = useState<HolidayTrinketKind>('bauble-red');
  const [selectedCustomUrl, setSelectedCustomUrl] = useState<string | null>(null);
  const [guestAuthor, setGuestAuthor] = useState('');
  const [message, setMessage] = useState('');
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFlash, setStatusFlash] = useState<string | null>(null);

  useEffect(() => {
    if (trinket === 'custom') {
      if (!selectedCustomUrl || !customTrinkets.some((t) => t.url === selectedCustomUrl)) {
        if (customTrinkets.length > 0) {
          setSelectedCustomUrl(customTrinkets[0].url);
        } else {
          setTrinket('bauble-red');
          setSelectedCustomUrl(null);
        }
      }
    } else if (!showBuiltInTrinkets && customTrinkets.length > 0) {
      setTrinket('custom');
      setSelectedCustomUrl(customTrinkets[0].url);
    }
  }, [trinket, selectedCustomUrl, customTrinkets, showBuiltInTrinkets]);

  const effectiveAuthor = signedInHandle ?? guestAuthor.trim();

  const buildConfig = useCallback(
    (overrides?: Partial<HolidayTreeConfig>): HolidayTreeConfig => ({
      treeStyle,
      unlockAt,
      ornaments: localOrnaments,
      ...(customTrinkets.length > 0 ? { customTrinkets } : {}),
      includeDefaultTrinkets,
      ...overrides,
    }),
    [treeStyle, unlockAt, localOrnaments, customTrinkets, includeDefaultTrinkets]
  );

  const persistTrinketSettings = useCallback(
    (nextCustom: HolidayCustomTrinket[], nextIncludeDefault: boolean) => {
      if (!isOwner) return;
      setCustomTrinkets(nextCustom);
      setIncludeDefaultTrinkets(nextIncludeDefault);
      const nextConfig: HolidayTreeConfig = {
        treeStyle,
        unlockAt,
        ornaments: localOrnaments,
        customTrinkets: nextCustom,
        includeDefaultTrinkets: nextIncludeDefault,
      };
      void updateItem(itemId, { widgetConfig: nextConfig });
      onConfigUpdate?.(nextConfig);
    },
    [isOwner, treeStyle, unlockAt, localOrnaments, updateItem, itemId, onConfigUpdate]
  );

  const toggleCustomTrinket = useCallback(
    (entry: HolidayCustomTrinket) => {
      setUploadError(null);
      const exists = customTrinkets.some((t) => t.url === entry.url);
      if (exists) {
        persistTrinketSettings(
          customTrinkets.filter((t) => t.url !== entry.url),
          includeDefaultTrinkets
        );
        return;
      }
      if (customTrinkets.length >= MAX_CUSTOM_TREE_TRINKETS) {
        setUploadError(`MAX ${MAX_CUSTOM_TREE_TRINKETS} CUSTOM TRINKETS REACHED.`);
        return;
      }
      persistTrinketSettings([entry, ...customTrinkets], includeDefaultTrinkets);
    },
    [customTrinkets, includeDefaultTrinkets, persistTrinketSettings]
  );

  const handleUploadCustomPng = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setUploadError(null);
      if (!/^image\/(png|gif|webp)$/i.test(file.type)) {
        setUploadError('ONLY PNG / GIF / WEBP FILES SUPPORTED.');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setUploadError('FILE EXCEEDS 5MB LIMIT.');
        return;
      }
      if (customTrinkets.length >= MAX_CUSTOM_TREE_TRINKETS) {
        setUploadError(`MAX ${MAX_CUSTOM_TREE_TRINKETS} CUSTOM TRINKETS — REMOVE ONE FIRST.`);
        return;
      }
      try {
        const dims = await readImageDimensions(file);
        const label = file.name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Custom Trinket';
        const created = await uploadCustomSticker(file, {
          label,
          width: dims.width,
          height: dims.height,
        });
        const newEntry: HolidayCustomTrinket = {
          id: created.id,
          label: created.label,
          url: created.url,
        };
        const nextCustom = [newEntry, ...customTrinkets.filter((t) => t.url !== newEntry.url)].slice(
          0,
          MAX_CUSTOM_TREE_TRINKETS
        );
        persistTrinketSettings(nextCustom, includeDefaultTrinkets);
        setStatusFlash(`LOADED "${created.label.toUpperCase()}" TO TREE + STICKER BOOK`);
        window.setTimeout(() => setStatusFlash(null), 3000);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'UPLOAD FAILED.');
      }
    },
    [customTrinkets, includeDefaultTrinkets, persistTrinketSettings, uploadCustomSticker]
  );

  const handleStyleChange = useCallback(
    (nextStyle: HolidayTreeStyle) => {
      if (!isOwner) return;
      const nextConfig = buildConfig({ treeStyle: nextStyle });
      void updateItem(itemId, { widgetConfig: nextConfig });
      onConfigUpdate?.(nextConfig);
    },
    [isOwner, buildConfig, updateItem, itemId, onConfigUpdate]
  );

  const handleRemoveOrnament = useCallback(
    (ornamentId: string) => {
      if (!isOwner) return;
      const nextOrnaments = localOrnaments.filter((o) => o.id !== ornamentId);
      setLocalOrnaments(nextOrnaments);
      setSelectedOrnament(null);
      const nextConfig = buildConfig({ ornaments: nextOrnaments });
      void updateItem(itemId, { widgetConfig: nextConfig });
      onConfigUpdate?.(nextConfig);
    },
    [isOwner, localOrnaments, buildConfig, updateItem, itemId, onConfigUpdate]
  );

  const handleTreeCanvasClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(18, Math.min(82, Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100)));
    const y = Math.max(22, Math.min(75, Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * 100)));
    setSpot({ x, y });
    setError(null);
    setShowComposer(true);
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);
      const author = effectiveAuthor.trim();
      const msg = message.trim();
      if (!author || !msg) {
        setError(signedInHandle ? 'ENTER A SECRET MESSAGE FIRST.' : 'ENTER YOUR HANDLE AND SECRET MESSAGE.');
        return;
      }
      setSubmitting(true);
      try {
        if (isOwner) {
          const slot = TREE_BRANCH_SLOTS[localOrnaments.length % TREE_BRANCH_SLOTS.length];
          const matchedCustom =
            trinket === 'custom' && selectedCustomUrl
              ? customTrinkets.find((t) => t.url === selectedCustomUrl)
              : undefined;
          const newOrnament: HolidayTreeOrnament = {
            id: `orn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            author: author.slice(0, 40),
            trinket: matchedCustom ? 'custom' : trinket === 'custom' ? 'star' : trinket,
            ...(matchedCustom
              ? { customTrinketUrl: matchedCustom.url, customTrinketLabel: matchedCustom.label }
              : {}),
            message: msg.slice(0, 300),
            x: spot?.x ?? slot.x,
            y: spot?.y ?? slot.y,
            createdAt: Date.now(),
          };
          const nextOrnaments = [...localOrnaments, newOrnament];
          const nextConfig = buildConfig({ ornaments: nextOrnaments });
          const ok = await updateItem(itemId, { widgetConfig: nextConfig });
          if (ok) {
            setLocalOrnaments(
              isUnlocked
                ? nextOrnaments
                : nextOrnaments.map((o) => {
                    const { message: _m, ...rest } = o;
                    void _m;
                    return rest;
                  })
            );
            onConfigUpdate?.(nextConfig);
            setPage(Math.max(0, Math.ceil(nextOrnaments.length / ORNAMENTS_PER_PAGE) - 1));
            setViewMode('tree');
            setMessage('');
            setSpot(null);
            setShowComposer(false);
            setStatusFlash(`SAVED TRINKET #${pad3(nextOrnaments.length)} — SEALED UNTIL JAN 01`);
            window.setTimeout(() => setStatusFlash(null), 3200);
          } else {
            setError('SAVE FAILED — RETRY.');
          }
          return;
        }

        const res = await hangHolidayTrinket(ownerUid, itemId, {
          author,
          trinket,
          ...(trinket === 'custom' && selectedCustomUrl ? { customTrinketUrl: selectedCustomUrl } : {}),
          message: msg,
          ...(spot ? { x: spot.x, y: spot.y } : {}),
        });
        if (res.success) {
          if (res.ornaments) {
            setLocalOrnaments(res.ornaments);
            onConfigUpdate?.(buildConfig({ ornaments: res.ornaments }));
            setPage(Math.max(0, Math.ceil(res.ornaments.length / ORNAMENTS_PER_PAGE) - 1));
            setViewMode('tree');
          }
          if (!signedInHandle) setGuestAuthor('');
          setMessage('');
          setSpot(null);
          setShowComposer(false);
          setStatusFlash('TRINKET HUNG! SECRET UNLOCKS JAN 01');
          window.setTimeout(() => setStatusFlash(null), 3200);
        } else {
          setError(res.error || 'COULD NOT HANG TRINKET.');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'COULD NOT HANG TRINKET.');
      } finally {
        setSubmitting(false);
      }
    },
    [
      effectiveAuthor,
      message,
      signedInHandle,
      isOwner,
      localOrnaments,
      trinket,
      selectedCustomUrl,
      customTrinkets,
      spot,
      buildConfig,
      updateItem,
      itemId,
      isUnlocked,
      onConfigUpdate,
      ownerUid,
    ]
  );

  const selectedHandle = selectedOrnament ? parseHandle(selectedOrnament.author) : null;

  const marqueeText = statusFlash
    ? `*** ${statusFlash} ***`
    : hoveredOrnament
      ? `>>> FROM ${hoveredOrnament.author.toUpperCase()} — ${isUnlocked ? 'CLICK TO READ MESSAGE' : `SEALED UNTIL ${formatUnlockLabel(unlockAt).toUpperCase()}`} <<<`
      : `*** XMAS_TREE.EXE v2.98 — ${pad3(localOrnaments.length)} TRINKETS HUNG — CLICK TREE TO LEAVE A SECRET NOTE (UNLOCKS JAN 01) ***`;

  return (
    <div
      className={`${styles.ampShell} ${styles[`skin_${treeStyle}`]}`}
      data-no-drag="true"
      data-theme-immune="true"
    >
      {/* Top Webamp LCD Console Deck */}
      <header className={styles.lcdDeck}>
        {/* Left Sunken LED Clock + Mini EQ Visualizer */}
        <div className={styles.lcdClockBox} title={`Unlocks ${formatUnlockLabel(unlockAt)}`}>
          <div className={styles.lcdTopRow}>
            <span className={styles.lcdTag}>{isUnlocked ? 'OPEN' : lcdTime.unit}</span>
            <span className={styles.lcdDigits}>{lcdTime.main}</span>
          </div>
          <div className={styles.lcdBotRow}>
            <div className={styles.miniEq} aria-hidden="true">
              <span className={styles.eqBar1} />
              <span className={styles.eqBar2} />
              <span className={styles.eqBar3} />
              <span className={styles.eqBar4} />
              <span className={styles.eqBar5} />
              <span className={styles.eqBar6} />
            </div>
            <span className={styles.lcdCount}>TRK {pad3(localOrnaments.length)}</span>
          </div>
        </div>

        {/* Right Sunken Marquee + Beveled Utility Strip */}
        <div className={styles.deckRight}>
          <div className={styles.marqueeScreen} aria-live="polite">
            <div className={styles.marqueeTrack}>
              <span>{marqueeText}</span>
              <span aria-hidden="true">{marqueeText}</span>
            </div>
          </div>

          <div className={styles.microBar}>
            <button
              type="button"
              className={`${styles.microBtn} ${viewMode === 'list' ? styles.microBtnLit : ''}`}
              onClick={() => setViewMode((m) => (m === 'tree' ? 'list' : 'tree'))}
              title="Toggle Playlist / All Trinkets view"
            >
              PL:{localOrnaments.length}
            </button>

            {isOwner && (
              <button
                type="button"
                className={`${styles.microBtn} ${customTrinkets.length > 0 ? styles.microBtnAccent : ''}`}
                onClick={() => {
                  setUploadError(null);
                  setShowTrinketManager(true);
                }}
                title="Upload PNG/GIF or choose Sticker Book trinkets"
              >
                TRINKETS{customTrinkets.length > 0 ? `(${customTrinkets.length})` : ''}
              </button>
            )}

            {isOwner && (
              <div className={styles.skinGroup} role="group" aria-label="Tree skin">
                {TREE_STYLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`${styles.skinBtn} ${treeStyle === s.id ? styles.skinBtnActive : ''}`}
                    title={s.label}
                    aria-label={s.label}
                    onClick={() => handleStyleChange(s.id)}
                  >
                    <span className={styles.skinDot} style={{ backgroundColor: s.swatch }} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Center Sunken Viewport — Pixel-Art Tree OR Winamp Playlist View */}
      <div className={styles.viewportBezel}>
        {viewMode === 'list' ? (
          <div className={styles.playlistView}>
            <div className={styles.playlistBar}>
              <span className={styles.playlistLabel}>FIND:</span>
              <input
                type="search"
                className={styles.playlistInput}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter trinkets by handle or label..."
                aria-label="Search trinkets"
              />
              <button
                type="button"
                className={styles.microBtn}
                onClick={() => setViewMode('tree')}
              >
                TREE
              </button>
            </div>

            <div className={styles.playlistScreen}>
              {filteredOrnaments.length === 0 ? (
                <div className={styles.playlistEmpty}>
                  {localOrnaments.length === 0
                    ? '000. [EMPTY TREE] — CLICK "+ HANG TRINKET" BELOW'
                    : 'NO MATCHING TRINKETS FOUND.'}
                </div>
              ) : (
                filteredOrnaments.map((orn, i) => {
                  const trinketName =
                    orn.trinket === 'custom'
                      ? orn.customTrinketLabel || 'Custom Sticker'
                      : TRINKET_LABEL_BY_KIND.get(orn.trinket) || orn.trinket;
                  return (
                    <button
                      key={orn.id}
                      type="button"
                      className={styles.playlistRow}
                      onClick={() => setSelectedOrnament(orn)}
                    >
                      <span className={styles.playlistNum}>{pad3(i + 1)}.</span>
                      <span className={styles.playlistIcon}>
                        <OrnamentVisual ornament={orn} size={18} />
                      </span>
                      <span className={styles.playlistName}>
                        {orn.author} — {trinketName}
                      </span>
                      <span className={styles.playlistState}>
                        {isUnlocked && orn.message ? '[READ]' : '[SEALED]'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <div className={styles.treeViewport}>
            {/* Crisp pixel snowfall */}
            <div className={styles.snowLayer} aria-hidden="true">
              <span className={styles.pixelFlake} style={{ left: '10%', animationDelay: '0s', animationDuration: '9s' }} />
              <span className={styles.pixelFlake} style={{ left: '25%', animationDelay: '2.1s', animationDuration: '11s' }} />
              <span className={styles.pixelFlake} style={{ left: '43%', animationDelay: '0.9s', animationDuration: '8.5s' }} />
              <span className={styles.pixelFlake} style={{ left: '61%', animationDelay: '3.1s', animationDuration: '10.5s' }} />
              <span className={styles.pixelFlake} style={{ left: '78%', animationDelay: '1.5s', animationDuration: '9.5s' }} />
              <span className={styles.pixelFlake} style={{ left: '91%', animationDelay: '2.7s', animationDuration: '11.5s' }} />
            </div>

            {/* Edge-to-edge full-viewport pixel tree canvas */}
            <div
              className={styles.treeCanvas}
              onClick={handleTreeCanvasClick}
              title="Click on the tree to hang a secret trinket"
            >
              <img src={artSrc} alt="Pixel Holiday Tree" className={styles.treeArt} draggable={false} />

              {visibleOrnaments.map((orn, idx) => (
                <button
                  key={orn.id}
                  type="button"
                  className={styles.ornamentBtn}
                  style={{
                    left: `${orn.x}%`,
                    top: `${orn.y}%`,
                    animationDelay: `${(idx % 5) * 0.45}s`,
                  }}
                  onMouseEnter={() => setHoveredOrnament(orn)}
                  onMouseLeave={() => setHoveredOrnament((cur) => (cur?.id === orn.id ? null : cur))}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedOrnament(orn);
                  }}
                  title={`From ${orn.author} — ${isUnlocked ? 'click to read' : 'sealed until Jan 1'}`}
                  aria-label={`Trinket from ${orn.author}`}
                >
                  <span className={styles.pixelHook} aria-hidden="true" />
                  <span className={styles.ornamentSprite}>
                    <OrnamentVisual ornament={orn} size={32} />
                  </span>
                  <span className={styles.retroTag}>{orn.author}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Winamp Transport & Hang Deck */}
      <footer className={styles.transportDeck}>
        <div className={styles.transportGroup} aria-label="Tree pages">
          <button
            type="button"
            className={styles.transportBtn}
            disabled={safePage === 0}
            onClick={() => setPage(0)}
            title="First page"
            aria-label="First tree page"
          >
            |&lt;
          </button>
          <button
            type="button"
            className={styles.transportBtn}
            disabled={safePage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            title="Previous page"
            aria-label="Previous tree page"
          >
            &lt;
          </button>
          <div className={styles.pageLcd} title={`Page ${safePage + 1} of ${totalPages} (${ORNAMENTS_PER_PAGE} per page)`}>
            {pad2(safePage + 1)}/{pad2(totalPages)}
          </div>
          <button
            type="button"
            className={styles.transportBtn}
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            title="Next page"
            aria-label="Next tree page"
          >
            &gt;
          </button>
          <button
            type="button"
            className={styles.transportBtn}
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage(totalPages - 1)}
            title="Last page"
            aria-label="Last tree page"
          >
            &gt;|
          </button>
        </div>

        <button
          type="button"
          className={styles.hangActionBtn}
          onClick={() => {
            setSpot(null);
            setError(null);
            setShowComposer(true);
          }}
        >
          + HANG TRINKET
        </button>
      </footer>

      {/* Classic 1998 Beveled Modal: Inspect / Sealed Secret Note */}
      {selectedOrnament && (
        <div className={styles.modalBackdrop} onClick={() => setSelectedOrnament(null)}>
          <div className={styles.winDialog} onClick={(e) => e.stopPropagation()}>
            <div className={styles.dialogTitleBar}>
              <span className={styles.dialogTitle}>SECRET_NOTE.TXT</span>
              <button
                type="button"
                className={styles.dialogCloseBtn}
                onClick={() => setSelectedOrnament(null)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className={styles.dialogBody}>
              <div className={styles.noteHeader}>
                <div className={styles.spriteWell}>
                  <OrnamentVisual ornament={selectedOrnament} size={32} />
                </div>
                <div className={styles.noteMeta}>
                  <div className={styles.noteAuthor}>
                    {selectedHandle ? (
                      <a
                        href={`/@${encodeURIComponent(selectedHandle)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.handleLink}
                      >
                        @{selectedHandle}
                      </a>
                    ) : (
                      selectedOrnament.author
                    )}
                  </div>
                  <div className={styles.noteDate}>
                    HUNG {new Date(selectedOrnament.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()}
                  </div>
                </div>
              </div>

              {isUnlocked && selectedOrnament.message ? (
                <div className={styles.revealedScreen}>
                  <RichTextWithEmbeds
                    text={selectedOrnament.message}
                    enableWebPreviews={Boolean(authUser)}
                    maxEmbeds={1}
                  />
                </div>
              ) : (
                <div className={styles.sealedLcd}>
                  <div className={styles.sealedLcdTitle}>[LOCKED] SEALED UNTIL {formatUnlockLabel(unlockAt).toUpperCase()}</div>
                  <div className={styles.sealedLcdSub}>
                    TIME LEFT: {lcdTime.main} — CHECK BACK JAN 01 TO DECRYPT!
                  </div>
                </div>
              )}

              <div className={styles.dialogFooter}>
                {isOwner ? (
                  <button
                    type="button"
                    className={styles.dangerBtn}
                    onClick={() => handleRemoveOrnament(selectedOrnament.id)}
                  >
                    DELETE
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  className={styles.winBtn}
                  onClick={() => setSelectedOrnament(null)}
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Classic 1998 Beveled Modal: Hang a Secret Trinket */}
      {showComposer && (
        <div className={styles.modalBackdrop} onClick={() => setShowComposer(false)}>
          <form
            className={styles.winDialog}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
          >
            <div className={styles.dialogTitleBar}>
              <span className={styles.dialogTitle}>HANG_TRINKET.EXE</span>
              <button
                type="button"
                className={styles.dialogCloseBtn}
                onClick={() => setShowComposer(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className={styles.dialogBody}>
              <div className={styles.fieldLabel}>SELECT TRINKET:</div>
              <div className={styles.trinketWell} role="radiogroup" aria-label="Choose a trinket">
                {customTrinkets.map((ct) => {
                  const active = trinket === 'custom' && selectedCustomUrl === ct.url;
                  return (
                    <button
                      key={`custom-${ct.id}`}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`${styles.trinketCell} ${active ? styles.trinketCellActive : ''}`}
                      onClick={() => {
                        setTrinket('custom');
                        setSelectedCustomUrl(ct.url);
                      }}
                      title={ct.label}
                    >
                      <img
                        src={resolveCustomTrinketSrc(ct.url)}
                        alt={ct.label}
                        className={styles.cellImg}
                        draggable={false}
                      />
                    </button>
                  );
                })}
                {showBuiltInTrinkets &&
                  HOLIDAY_TRINKETS.map((t) => {
                    const active = trinket === t.kind;
                    return (
                      <button
                        key={t.kind}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`${styles.trinketCell} ${active ? styles.trinketCellActive : ''}`}
                        onClick={() => {
                          setTrinket(t.kind);
                          setSelectedCustomUrl(null);
                        }}
                        title={t.label}
                      >
                        <HolidayTrinketSvg kind={t.kind} size={24} />
                      </button>
                    );
                  })}
              </div>

              {signedInHandle ? (
                <div className={styles.signedRow}>
                  FROM: <strong>{signedInHandle}</strong>
                </div>
              ) : (
                <div className={styles.guestRow}>
                  <input
                    type="text"
                    className={styles.sunkenInput}
                    value={guestAuthor}
                    onChange={(e) => setGuestAuthor(e.target.value)}
                    placeholder="Your handle / name..."
                    maxLength={40}
                    disabled={submitting}
                    aria-label="Your name"
                  />
                  <Link to="/login" className={styles.signInLink}>
                    LOGIN
                  </Link>
                </div>
              )}

              <textarea
                className={styles.sunkenTextarea}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a secret note (unlocks Jan 01)..."
                maxLength={300}
                rows={3}
                disabled={submitting}
                aria-label="Secret message"
              />

              {error && (
                <div className={styles.winError} role="alert">
                  {error}
                </div>
              )}

              <div className={styles.dialogFooter}>
                <span className={styles.byteCount}>{pad3(message.length)}/300 B</span>
                <div className={styles.footerBtns}>
                  <button
                    type="button"
                    className={styles.winBtn}
                    onClick={() => setShowComposer(false)}
                  >
                    CANCEL
                  </button>
                  <button
                    type="submit"
                    className={styles.winBtnPrimary}
                    disabled={submitting || !effectiveAuthor || !message.trim()}
                  >
                    {submitting ? 'SAVING...' : 'HANG'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Classic 1998 Beveled Modal: Owner Trinket & Sticker Book Loader */}
      {showTrinketManager && isOwner && (
        <div className={styles.modalBackdrop} onClick={() => setShowTrinketManager(false)}>
          <div className={`${styles.winDialog} ${styles.managerDialog}`} onClick={(e) => e.stopPropagation()}>
            <div className={styles.dialogTitleBar}>
              <span className={styles.dialogTitle}>
                TRINKET_LOADER.EXE [{pad2(customTrinkets.length)}/{MAX_CUSTOM_TREE_TRINKETS}]
              </span>
              <button
                type="button"
                className={styles.dialogCloseBtn}
                onClick={() => setShowTrinketManager(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className={styles.dialogBody}>
              <div className={styles.uploadRow}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/gif,image/webp"
                  className={styles.hiddenFileInput}
                  onChange={handleUploadCustomPng}
                />
                <button
                  type="button"
                  className={styles.winBtn}
                  disabled={libraryUploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {libraryUploading ? 'UPLOADING...' : '+ UPLOAD PNG/GIF'}
                </button>
                <label className={styles.retroCheck}>
                  <input
                    type="checkbox"
                    checked={includeDefaultTrinkets}
                    onChange={(e) => persistTrinketSettings(customTrinkets, e.target.checked)}
                  />
                  <span>USE BUILT-INS</span>
                </label>
              </div>

              {uploadError && (
                <div className={styles.winError} role="alert">
                  {uploadError}
                </div>
              )}

              <div className={styles.tabStrip} role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={managerTab === 'uploads'}
                  className={`${styles.tabBtn} ${managerTab === 'uploads' ? styles.tabBtnActive : ''}`}
                  onClick={() => setManagerTab('uploads')}
                >
                  STICKER BOOK ({libraryCustomStickers.length + libraryAirdrops.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={managerTab === 'classics'}
                  className={`${styles.tabBtn} ${managerTab === 'classics' ? styles.tabBtnActive : ''}`}
                  onClick={() => setManagerTab('classics')}
                >
                  CLASSICS ({STARTER_STICKERS.length})
                </button>
              </div>

              <div className={styles.libraryWell}>
                {managerTab === 'uploads' ? (
                  libraryLoading && libraryCustomStickers.length === 0 ? (
                    <div className={styles.libraryEmpty}>LOADING STICKER BOOK...</div>
                  ) : libraryCustomStickers.length === 0 && libraryAirdrops.length === 0 ? (
                    <div className={styles.libraryEmpty}>
                      NO CUSTOM STICKERS YET. CLICK "+ UPLOAD PNG/GIF" ABOVE OR ADD SOME IN STICKER BOOK!
                    </div>
                  ) : (
                    <div className={styles.libraryGrid}>
                      {libraryCustomStickers.map((st) => {
                        const selected = customTrinkets.some((t) => t.url === st.url);
                        return (
                          <button
                            key={st.id}
                            type="button"
                            className={`${styles.libTile} ${selected ? styles.libTileActive : ''}`}
                            onClick={() =>
                              toggleCustomTrinket({ id: st.id, label: st.label, url: st.url })
                            }
                            title={`${selected ? 'Remove' : 'Enable'} ${st.label}`}
                          >
                            <img
                              src={resolveStickerBookSrc(st)}
                              alt={st.label}
                              className={styles.libImg}
                              draggable={false}
                            />
                            <span className={styles.libName}>{st.label}</span>
                            {selected && <span className={styles.libBadge} aria-hidden="true">ON</span>}
                          </button>
                        );
                      })}
                      {libraryAirdrops.map((drop) => {
                        const selected = customTrinkets.some((t) => t.url === drop.artworkId);
                        return (
                          <button
                            key={drop.id}
                            type="button"
                            className={`${styles.libTile} ${selected ? styles.libTileActive : ''}`}
                            onClick={() =>
                              toggleCustomTrinket({ id: drop.id, label: drop.label, url: drop.artworkId })
                            }
                            title={`${selected ? 'Remove' : 'Enable'} ${drop.label}`}
                          >
                            <img
                              src={resolveCustomTrinketSrc(drop.artworkId)}
                              alt={drop.label}
                              className={styles.libImg}
                              draggable={false}
                            />
                            <span className={styles.libName}>{drop.label}</span>
                            {selected && <span className={styles.libBadge} aria-hidden="true">ON</span>}
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <div className={styles.libraryGrid}>
                    {STARTER_STICKERS.map((st) => {
                      const selected = customTrinkets.some((t) => t.url === st.id);
                      return (
                        <button
                          key={st.id}
                          type="button"
                          className={`${styles.libTile} ${selected ? styles.libTileActive : ''}`}
                          onClick={() =>
                            toggleCustomTrinket({ id: st.id, label: st.label, url: st.id })
                          }
                          title={`${selected ? 'Remove' : 'Enable'} ${st.label}`}
                        >
                          <img
                            src={getStickerArtworkUrl(st.id) || ''}
                            alt={st.label}
                            className={styles.libImg}
                            draggable={false}
                          />
                          <span className={styles.libName}>{st.label}</span>
                          {selected && <span className={styles.libBadge} aria-hidden="true">ON</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className={styles.dialogFooter}>
                <span className={styles.byteCount}>ACTIVE ON TREE PICKER</span>
                <button
                  type="button"
                  className={styles.winBtnPrimary}
                  onClick={() => setShowTrinketManager(false)}
                >
                  DONE
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
