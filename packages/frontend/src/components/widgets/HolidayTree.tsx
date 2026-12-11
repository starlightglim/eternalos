/**
 * HolidayTree Widget — Illustrated storybook Decorate-My-Tree widget.
 *
 * Friends & visitors hang custom PNG/GIF stickers or enamel holiday trinkets
 * with secret messages onto your tree. Messages stay sealed server-side until
 * New Year's Day (Jan 1st). Scales effortlessly to unlimited trinkets via
 * 16-slot branch pages and a searchable All-Trinkets gallery.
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

const TREE_STYLES: Array<{ id: HolidayTreeStyle; label: string; swatch: string; art: string }> = [
  { id: 'classic', label: 'Classic Pine', swatch: '#236943', art: '/holiday-tree/classic.webp' },
  { id: 'snowy', label: 'Frost Spruce', swatch: '#7fa7c4', art: '/holiday-tree/snowy.webp' },
  { id: 'pink', label: 'Sakura Winter', swatch: '#e592b0', art: '/holiday-tree/pink.webp' },
  { id: 'midnight', label: 'Aurora Night', swatch: '#2f6e78', art: '/holiday-tree/midnight.webp' },
];

const TREE_ART_BY_STYLE: Record<HolidayTreeStyle, string> = {
  classic: '/holiday-tree/classic.webp',
  snowy: '/holiday-tree/snowy.webp',
  pink: '/holiday-tree/pink.webp',
  midnight: '/holiday-tree/midnight.webp',
};

function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return 'Unlocked!';
  const totalSec = Math.floor(msRemaining / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return `${days}d ${hrs}h`;
  const secs = totalSec % 60;
  return `${hrs}h ${mins}m ${secs}s`;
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

  // Pagination & All-Trinkets gallery for infinite scalability
  const [viewMode, setViewMode] = useState<'tree' | 'list'>('tree');
  const [page, setPage] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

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
  const countdown = formatCountdown(unlockAt - now);

  // Selected ornament modal
  const [selectedOrnament, setSelectedOrnament] = useState<HolidayTreeOrnament | null>(null);

  // Compose / hang trinket modal
  const [showComposer, setShowComposer] = useState(false);
  const [trinket, setTrinket] = useState<HolidayTrinketKind>('bauble-red');
  const [selectedCustomUrl, setSelectedCustomUrl] = useState<string | null>(null);
  const [guestAuthor, setGuestAuthor] = useState('');
  const [message, setMessage] = useState('');
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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
        setUploadError(`You can pick up to ${MAX_CUSTOM_TREE_TRINKETS} custom trinkets per tree.`);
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
        setUploadError('Please upload a PNG, GIF, or WebP image.');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setUploadError('Image must be 5 MB or smaller.');
        return;
      }
      if (customTrinkets.length >= MAX_CUSTOM_TREE_TRINKETS) {
        setUploadError(`Remove one first — max ${MAX_CUSTOM_TREE_TRINKETS} custom trinkets.`);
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
        setToast('Added to your tree & Sticker Book');
        window.setTimeout(() => setToast(null), 2600);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Upload failed. Try again.');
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
    const y = Math.max(22, Math.min(74, Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * 100)));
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
        setError(signedInHandle ? 'Write a secret note first!' : 'Enter your name and a secret note!');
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
            setToast('Trinket hung on your tree');
            window.setTimeout(() => setToast(null), 2600);
          } else {
            setError('Could not save your trinket. Try again.');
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
          setToast('Secret trinket hung — unlocks Jan 1st');
          window.setTimeout(() => setToast(null), 3000);
        } else {
          setError(res.error || 'Could not hang trinket.');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not hang trinket.');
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

  return (
    <div
      className={`${styles.treeWidget} ${styles[`style_${treeStyle}`]}`}
      data-no-drag="true"
      data-theme-immune="true"
    >
      {/* Seamless soft blurred backdrop so ultra-wide/tall window resizing never shows empty bars */}
      <img src={artSrc} alt="" aria-hidden="true" className={styles.bgBlurFill} draggable={false} />

      {/* Full-bleed Illustrated Scene */}
      <div className={styles.scene}>
        {/* Gentle drifting snow */}
        <div className={styles.snowLayer} aria-hidden="true">
          <span className={styles.flake} style={{ left: '9%', animationDelay: '0s', animationDuration: '9.5s' }} />
          <span className={styles.flake} style={{ left: '23%', animationDelay: '2.1s', animationDuration: '11.5s' }} />
          <span className={styles.flake} style={{ left: '39%', animationDelay: '1s', animationDuration: '8.8s' }} />
          <span className={styles.flake} style={{ left: '57%', animationDelay: '3.2s', animationDuration: '10.8s' }} />
          <span className={styles.flake} style={{ left: '74%', animationDelay: '0.6s', animationDuration: '9.2s' }} />
          <span className={styles.flake} style={{ left: '89%', animationDelay: '2.6s', animationDuration: '12s' }} />
        </div>

        {/* Aspect-locked 3:4 Tree Canvas so ornaments stay pinned cleanly to pine boughs at every size */}
        <div
          className={styles.treeCanvas}
          onClick={handleTreeCanvasClick}
          title="Click anywhere on the tree to hang a secret trinket"
        >
          <img src={artSrc} alt="Holiday Tree" className={styles.treeArtwork} draggable={false} />

          {/* Hanging Ornaments (16 well-spaced slots per page) */}
          {visibleOrnaments.map((orn, idx) => (
            <button
              key={orn.id}
              type="button"
              className={styles.ornamentBtn}
              style={{
                left: `${orn.x}%`,
                top: `${orn.y}%`,
                animationDelay: `${(idx % 6) * 0.4}s`,
              }}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedOrnament(orn);
              }}
              title={`From ${orn.author} — click to ${isUnlocked ? 'read' : 'inspect'}`}
              aria-label={`Trinket from ${orn.author}`}
            >
              <span className={styles.ornamentHook} aria-hidden="true" />
              <span className={styles.ornamentBody}>
                <OrnamentVisual ornament={orn} size={38} />
              </span>
              <span className={styles.ornamentTag}>{orn.author}</span>
            </button>
          ))}
        </div>

        {/* Left / Right Page Arrows when >16 trinkets */}
        {viewMode === 'tree' && totalPages > 1 && (
          <>
            <button
              type="button"
              className={`${styles.pageArrow} ${styles.pageArrowLeft}`}
              disabled={safePage === 0}
              onClick={(e) => {
                e.stopPropagation();
                setPage((p) => Math.max(0, p - 1));
              }}
              aria-label="Previous tree page"
              title="Previous page"
            >
              ‹
            </button>
            <button
              type="button"
              className={`${styles.pageArrow} ${styles.pageArrowRight}`}
              disabled={safePage >= totalPages - 1}
              onClick={(e) => {
                e.stopPropagation();
                setPage((p) => Math.min(totalPages - 1, p + 1));
              }}
              aria-label="Next tree page"
              title="Next page"
            >
              ›
            </button>
          </>
        )}
      </div>

      {/* Floating Top HUD Pills */}
      <header className={styles.topHud}>
        <div className={styles.hudGroup}>
          <span className={styles.creamPill} title={`Unlocks ${formatUnlockLabel(unlockAt)}`}>
            {isUnlocked ? '✨ Unlocked' : `🔒 Jan 1 · ${countdown}`}
          </span>
          <button
            type="button"
            className={`${styles.creamPillBtn} ${viewMode === 'list' ? styles.creamPillBtnActive : ''}`}
            onClick={() => setViewMode((m) => (m === 'tree' ? 'list' : 'tree'))}
            title={viewMode === 'tree' ? 'Browse & search all trinkets' : 'Return to tree'}
          >
            {viewMode === 'tree' ? `All · ${localOrnaments.length}` : '← Tree'}
          </button>
        </div>

        {isOwner && (
          <div className={styles.hudGroup}>
            <button
              type="button"
              className={styles.creamPillBtn}
              onClick={() => {
                setUploadError(null);
                setShowTrinketManager(true);
              }}
              title="Upload PNGs or pick stickers from your Sticker Book"
            >
              ✦ Trinkets{customTrinkets.length > 0 ? ` (${customTrinkets.length})` : ''}
            </button>
            <div className={styles.swatchCapsule} role="group" aria-label="Tree theme">
              {TREE_STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`${styles.swatchBtn} ${treeStyle === s.id ? styles.swatchBtnActive : ''}`}
                  style={{ backgroundColor: s.swatch }}
                  title={s.label}
                  aria-label={s.label}
                  onClick={() => handleStyleChange(s.id)}
                />
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Scalable All-Trinkets Gallery Overlay */}
      {viewMode === 'list' && (
        <div className={styles.listOverlay}>
          <div className={styles.listHeader}>
            <input
              type="search"
              className={styles.searchInput}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${localOrnaments.length} trinkets by name...`}
              aria-label="Search trinkets"
            />
          </div>

          {filteredOrnaments.length === 0 ? (
            <div className={styles.listEmpty}>
              {localOrnaments.length === 0
                ? 'No trinkets hung yet — tap below to hang the first secret note!'
                : 'No trinkets match your search.'}
            </div>
          ) : (
            <div className={styles.listGrid}>
              {filteredOrnaments.map((orn) => (
                <button
                  key={orn.id}
                  type="button"
                  className={styles.listCard}
                  onClick={() => setSelectedOrnament(orn)}
                >
                  <div className={styles.listCardVisual}>
                    <OrnamentVisual ornament={orn} size={40} />
                  </div>
                  <div className={styles.listCardAuthor}>{orn.author}</div>
                  <div className={styles.listCardStatus}>
                    {isUnlocked && orn.message ? '✨ Open' : '🔒 Sealed'}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Floating Bottom Action Pill Bar */}
      <footer className={styles.bottomHud}>
        {viewMode === 'tree' && totalPages > 1 && (
          <div className={styles.pagePill} aria-label="Tree page">
            <button
              type="button"
              className={styles.pageMiniBtn}
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              aria-label="Previous page"
            >
              ‹
            </button>
            <span>
              {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              className={styles.pageMiniBtn}
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              aria-label="Next page"
            >
              ›
            </button>
          </div>
        )}
        <button
          type="button"
          className={styles.ctaButton}
          onClick={() => {
            setSpot(null);
            setError(null);
            setShowComposer(true);
          }}
        >
          {localOrnaments.length === 0 ? '+ Hang the First Secret Trinket' : '+ Hang a Secret Trinket'}
        </button>
      </footer>

      {toast && (
        <div className={styles.toast} role="status" aria-live="polite">
          {toast}
        </div>
      )}

      {/* Ornament Inspect / Revealed Letter Modal — covers full widget */}
      {selectedOrnament && (
        <div className={styles.modalBackdrop} onClick={() => setSelectedOrnament(null)}>
          <div className={styles.postcardModal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalTop}>
              <div className={styles.modalAuthorRow}>
                <div className={styles.trinketMedallion}>
                  <OrnamentVisual ornament={selectedOrnament} size={36} />
                </div>
                <div className={styles.modalMeta}>
                  <div className={styles.modalAuthor}>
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
                  <div className={styles.modalDate}>
                    Hung{' '}
                    {new Date(selectedOrnament.createdAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setSelectedOrnament(null)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {isUnlocked && selectedOrnament.message ? (
              <div className={styles.revealedMessage}>
                <RichTextWithEmbeds
                  text={selectedOrnament.message}
                  enableWebPreviews={Boolean(authUser)}
                  maxEmbeds={1}
                />
              </div>
            ) : (
              <div className={styles.sealedBox}>
                <span className={styles.waxSeal} aria-hidden="true">🔒</span>
                <div className={styles.sealedTitle}>Sealed until {formatUnlockLabel(unlockAt)}</div>
                <div className={styles.sealedSub}>
                  Opens on New Year&apos;s Day ({countdown}) to reveal this secret note.
                </div>
              </div>
            )}

            {isOwner && (
              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.removeBtn}
                  onClick={() => handleRemoveOrnament(selectedOrnament.id)}
                >
                  Remove trinket
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Hang a Secret Trinket Composer Modal — warm holiday postcard */}
      {showComposer && (
        <div className={styles.modalBackdrop} onClick={() => setShowComposer(false)}>
          <form
            className={styles.postcardModal}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
          >
            <div className={styles.modalTop}>
              <span className={styles.modalTitle}>Hang a Secret Trinket</span>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setShowComposer(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className={styles.trinketGrid} role="radiogroup" aria-label="Choose a trinket">
              {customTrinkets.map((ct) => {
                const active = trinket === 'custom' && selectedCustomUrl === ct.url;
                return (
                  <button
                    key={`custom-${ct.id}`}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`${styles.trinketChoice} ${active ? styles.trinketChoiceActive : ''}`}
                    onClick={() => {
                      setTrinket('custom');
                      setSelectedCustomUrl(ct.url);
                    }}
                    title={ct.label}
                  >
                    <img
                      src={resolveCustomTrinketSrc(ct.url)}
                      alt={ct.label}
                      className={styles.customChoiceImg}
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
                      className={`${styles.trinketChoice} ${active ? styles.trinketChoiceActive : ''}`}
                      onClick={() => {
                        setTrinket(t.kind);
                        setSelectedCustomUrl(null);
                      }}
                      title={t.label}
                    >
                      <HolidayTrinketSvg kind={t.kind} size={28} />
                    </button>
                  );
                })}
            </div>

            {signedInHandle ? (
              <div className={styles.signedAs}>
                Signed by <strong>{signedInHandle}</strong>
              </div>
            ) : (
              <div className={styles.guestRow}>
                <input
                  type="text"
                  className={styles.input}
                  value={guestAuthor}
                  onChange={(e) => setGuestAuthor(e.target.value)}
                  placeholder="Your name or nickname..."
                  maxLength={40}
                  disabled={submitting}
                  aria-label="Your name"
                />
                <Link to="/login" className={styles.signInLink}>
                  Sign in
                </Link>
              </div>
            )}

            <textarea
              className={styles.textarea}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write a secret note (sealed until Jan 1)..."
              maxLength={300}
              rows={3}
              disabled={submitting}
              aria-label="Secret message"
            />

            {error && (
              <div className={styles.error} role="alert">
                {error}
              </div>
            )}

            <div className={styles.composerFooter}>
              <span className={styles.charCount}>{message.length} / 300</span>
              <button
                type="submit"
                className={styles.primaryBtn}
                disabled={submitting || !effectiveAuthor || !message.trim()}
              >
                {submitting ? 'Hanging…' : 'Hang on Tree'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Owner Trinket Manager Modal — Upload PNGs or pick from Sticker Library */}
      {showTrinketManager && isOwner && (
        <div className={styles.modalBackdrop} onClick={() => setShowTrinketManager(false)}>
          <div className={`${styles.postcardModal} ${styles.managerModal}`} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalTop}>
              <span className={styles.modalTitle}>
                Tree Trinkets · {customTrinkets.length}/{MAX_CUSTOM_TREE_TRINKETS}
              </span>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => setShowTrinketManager(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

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
                className={styles.uploadBtn}
                disabled={libraryUploading}
                onClick={() => fileInputRef.current?.click()}
              >
                {libraryUploading ? 'Uploading…' : '+ Upload PNG / GIF'}
              </button>
              <label className={styles.defaultToggle}>
                <input
                  type="checkbox"
                  checked={includeDefaultTrinkets}
                  onChange={(e) => persistTrinketSettings(customTrinkets, e.target.checked)}
                />
                <span>Include built-in</span>
              </label>
            </div>

            {uploadError && (
              <div className={styles.error} role="alert">
                {uploadError}
              </div>
            )}

            <div className={styles.managerTabs} role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={managerTab === 'uploads'}
                className={`${styles.managerTab} ${managerTab === 'uploads' ? styles.managerTabActive : ''}`}
                onClick={() => setManagerTab('uploads')}
              >
                My Sticker Book ({libraryCustomStickers.length + libraryAirdrops.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={managerTab === 'classics'}
                className={`${styles.managerTab} ${managerTab === 'classics' ? styles.managerTabActive : ''}`}
                onClick={() => setManagerTab('classics')}
              >
                Sticker Classics ({STARTER_STICKERS.length})
              </button>
            </div>

            <div className={styles.libraryScroll}>
              {managerTab === 'uploads' ? (
                libraryLoading && libraryCustomStickers.length === 0 ? (
                  <div className={styles.libraryEmpty}>Loading your Sticker Book…</div>
                ) : libraryCustomStickers.length === 0 && libraryAirdrops.length === 0 ? (
                  <div className={styles.libraryEmpty}>
                    No custom stickers yet. Upload a PNG/GIF above or add stickers in your Sticker Book!
                  </div>
                ) : (
                  <div className={styles.libraryGrid}>
                    {libraryCustomStickers.map((st) => {
                      const selected = customTrinkets.some((t) => t.url === st.url);
                      return (
                        <button
                          key={st.id}
                          type="button"
                          className={`${styles.libraryTile} ${selected ? styles.libraryTileSelected : ''}`}
                          onClick={() =>
                            toggleCustomTrinket({ id: st.id, label: st.label, url: st.url })
                          }
                          title={`${selected ? 'Remove' : 'Add'} ${st.label}`}
                        >
                          <img
                            src={resolveStickerBookSrc(st)}
                            alt={st.label}
                            className={styles.libraryImg}
                            draggable={false}
                          />
                          <span className={styles.libraryLabel}>{st.label}</span>
                          {selected && <span className={styles.libraryCheck} aria-hidden="true">✓</span>}
                        </button>
                      );
                    })}
                    {libraryAirdrops.map((drop) => {
                      const selected = customTrinkets.some((t) => t.url === drop.artworkId);
                      return (
                        <button
                          key={drop.id}
                          type="button"
                          className={`${styles.libraryTile} ${selected ? styles.libraryTileSelected : ''}`}
                          onClick={() =>
                            toggleCustomTrinket({ id: drop.id, label: drop.label, url: drop.artworkId })
                          }
                          title={`${selected ? 'Remove' : 'Add'} ${drop.label}`}
                        >
                          <img
                            src={resolveCustomTrinketSrc(drop.artworkId)}
                            alt={drop.label}
                            className={styles.libraryImg}
                            draggable={false}
                          />
                          <span className={styles.libraryLabel}>{drop.label}</span>
                          {selected && <span className={styles.libraryCheck} aria-hidden="true">✓</span>}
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
                        className={`${styles.libraryTile} ${selected ? styles.libraryTileSelected : ''}`}
                        onClick={() =>
                          toggleCustomTrinket({ id: st.id, label: st.label, url: st.id })
                        }
                        title={`${selected ? 'Remove' : 'Add'} ${st.label}`}
                      >
                        <img
                          src={getStickerArtworkUrl(st.id) || ''}
                          alt={st.label}
                          className={styles.libraryImg}
                          draggable={false}
                        />
                        <span className={styles.libraryLabel}>{st.label}</span>
                        {selected && <span className={styles.libraryCheck} aria-hidden="true">✓</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className={styles.managerFooter}>
              <span className={styles.managerHint}>Shown in your tree&apos;s trinket picker</span>
              <button
                type="button"
                className={styles.primaryBtn}
                onClick={() => setShowTrinketManager(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
