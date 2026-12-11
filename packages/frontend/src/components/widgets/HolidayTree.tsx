/**
 * HolidayTree Widget — Decorate-My-Tree style secret trinket tree!
 *
 * Friends & visitors hang custom stickers or holiday trinkets with secret
 * messages onto your tree. Messages stay sealed server-side until Jan 1st.
 * Scales smoothly to unlimited trinkets via 16-slot tree pages + searchable All view.
 */

import { useState, useCallback, useEffect, useMemo, useRef, useId } from 'react';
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

const TREE_STYLES: Array<{ id: HolidayTreeStyle; label: string; swatch: string }> = [
  { id: 'classic', label: 'Classic Pine', swatch: '#1c6b42' },
  { id: 'snowy', label: 'Frost Spruce', swatch: '#528fa3' },
  { id: 'pink', label: 'Sakura', swatch: '#e57ca8' },
  { id: 'midnight', label: 'Aurora', swatch: '#3946a8' },
];

const TREE_PALETTES: Record<
  HolidayTreeStyle,
  {
    boughTop: string;
    boughMid: string;
    boughDark: string;
    boughEdge: string;
    frost: string;
    garland: string;
    halo: string;
  }
> = {
  classic: {
    boughTop: '#2e8f58',
    boughMid: '#1f6e42',
    boughDark: '#124a2b',
    boughEdge: '#0b331d',
    frost: 'rgba(232, 248, 238, 0.28)',
    garland: '#f6c85f',
    halo: 'rgba(255, 224, 130, 0.24)',
  },
  snowy: {
    boughTop: '#64a3b5',
    boughMid: '#457e91',
    boughDark: '#2b596b',
    boughEdge: '#1c3e4c',
    frost: 'rgba(241, 250, 255, 0.62)',
    garland: '#e2e8f0',
    halo: 'rgba(186, 230, 253, 0.28)',
  },
  pink: {
    boughTop: '#f3a4c7',
    boughMid: '#db76a3',
    boughDark: '#a84c78',
    boughEdge: '#782f53',
    frost: 'rgba(255, 241, 247, 0.5)',
    garland: '#fde68a',
    halo: 'rgba(251, 207, 232, 0.3)',
  },
  midnight: {
    boughTop: '#3e7f91',
    boughMid: '#2a587a',
    boughDark: '#1c385c',
    boughEdge: '#11223d',
    frost: 'rgba(167, 243, 208, 0.35)',
    garland: '#93c5fd',
    halo: 'rgba(110, 231, 183, 0.24)',
  },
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
  const svgId = useId().replace(/:/g, '');
  const updateItem = useDesktopStore((s) => s.updateItem);
  const authUser = useAuthStore((s) => s.user);
  const signedInHandle = authUser?.username ? `@${authUser.username}` : null;

  const treeStyle: HolidayTreeStyle = config?.treeStyle || 'classic';
  const palette = TREE_PALETTES[treeStyle];
  const unlockAt = useMemo(
    () => (typeof config?.unlockAt === 'number' && Number.isFinite(config.unlockAt) ? config.unlockAt : defaultNextNewYearMs()),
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

  // Pagination & view mode for infinite scalability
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

  // Keep selected trinket valid whenever the owner's custom trinket config changes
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
        setUploadError(`You can select up to ${MAX_CUSTOM_TREE_TRINKETS} custom trinkets per tree.`);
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
        setUploadError(`Remove one first — max ${MAX_CUSTOM_TREE_TRINKETS} custom trinkets per tree.`);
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

  const handleTreeStageClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(18, Math.min(82, Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100)));
    const y = Math.max(19, Math.min(78, Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * 100)));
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
        setError(signedInHandle ? 'Write a secret message first!' : 'Enter your name and a secret message!');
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
      {/* Top Frosted HUD */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <span className={styles.countdownBadge} title={`Unlocks ${formatUnlockLabel(unlockAt)}`}>
            {isUnlocked ? '✨ Unlocked' : `🔒 Jan 1 · ${countdown}`}
          </span>
          <button
            type="button"
            className={`${styles.viewToggleBtn} ${viewMode === 'list' ? styles.viewToggleBtnActive : ''}`}
            onClick={() => setViewMode((m) => (m === 'tree' ? 'list' : 'tree'))}
            title={viewMode === 'tree' ? 'Browse all trinkets' : 'Back to tree view'}
          >
            {viewMode === 'tree' ? `All (${localOrnaments.length})` : 'Tree View'}
          </button>
        </div>

        {isOwner && (
          <div className={styles.headerRight}>
            <button
              type="button"
              className={styles.trinketsBtn}
              onClick={() => {
                setUploadError(null);
                setShowTrinketManager(true);
              }}
              title="Upload PNGs or pick stickers from your Sticker Book for this tree"
            >
              ✦ Trinkets{customTrinkets.length > 0 ? ` (${customTrinkets.length})` : ''}
            </button>
            <div className={styles.styleSwatches} role="group" aria-label="Tree style">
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

      {/* Main Stage — Tree View or Scalable All-Trinkets List View */}
      <div className={styles.stageWrap}>
        {viewMode === 'list' ? (
          <div className={styles.listView}>
            <div className={styles.listToolbar}>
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
                  ? 'No trinkets hung yet. Be the first to decorate this tree!'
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
                      <OrnamentVisual ornament={orn} size={36} />
                    </div>
                    <div className={styles.listCardAuthor}>{orn.author}</div>
                    <div className={styles.listCardStatus}>
                      {isUnlocked && orn.message ? '✨ Read' : '🔒 Sealed'}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div
            className={styles.scene}
            onClick={handleTreeStageClick}
            title="Click anywhere on the tree to hang a secret trinket"
          >
            {/* Ambient starry sky + snowfall */}
            <div className={styles.skyDecor} aria-hidden="true">
              <span className={styles.skyStar} style={{ left: '14%', top: '12%', animationDelay: '0.2s' }} />
              <span className={styles.skyStar} style={{ left: '24%', top: '24%', animationDelay: '1.3s' }} />
              <span className={styles.skyStar} style={{ left: '78%', top: '10%', animationDelay: '0.7s' }} />
              <span className={styles.skyStar} style={{ left: '88%', top: '22%', animationDelay: '1.9s' }} />
              <span className={styles.skyStar} style={{ left: '66%', top: '6%', animationDelay: '2.4s' }} />
              <span className={styles.skyStar} style={{ left: '34%', top: '7%', animationDelay: '1.1s' }} />
            </div>

            <div className={styles.snowLayer} aria-hidden="true">
              <span className={styles.flake} style={{ left: '8%', animationDelay: '0s', animationDuration: '9s' }} />
              <span className={styles.flake} style={{ left: '21%', animationDelay: '2.2s', animationDuration: '11s' }} />
              <span className={styles.flake} style={{ left: '37%', animationDelay: '1.1s', animationDuration: '8.5s' }} />
              <span className={styles.flake} style={{ left: '54%', animationDelay: '3.4s', animationDuration: '10.5s' }} />
              <span className={styles.flake} style={{ left: '72%', animationDelay: '0.7s', animationDuration: '9.5s' }} />
              <span className={styles.flake} style={{ left: '86%', animationDelay: '2.8s', animationDuration: '12s' }} />
              <span className={styles.flake} style={{ left: '94%', animationDelay: '1.6s', animationDuration: '8s' }} />
            </div>

            {/* Responsive Tree Canvas — keeps ornaments locked accurately to branches at any window size */}
            <div className={styles.treeCanvas}>
              <svg
                className={styles.treeSvg}
                viewBox="0 0 300 360"
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
              >
                <defs>
                  <radialGradient id={`${svgId}-halo`} cx="50%" cy="44%" r="48%">
                    <stop offset="0%" stopColor={palette.halo} />
                    <stop offset="100%" stopColor="rgba(0,0,0,0)" />
                  </radialGradient>
                  <radialGradient id={`${svgId}-starGlow`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#fff7cc" stopOpacity="0.95" />
                    <stop offset="45%" stopColor="#fde047" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#fde047" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id={`${svgId}-boughA`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={palette.boughTop} />
                    <stop offset="65%" stopColor={palette.boughMid} />
                    <stop offset="100%" stopColor={palette.boughDark} />
                  </linearGradient>
                  <linearGradient id={`${svgId}-boughB`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={palette.boughMid} />
                    <stop offset="100%" stopColor={palette.boughDark} />
                  </linearGradient>
                  <linearGradient id={`${svgId}-snow`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f8fafc" />
                    <stop offset="100%" stopColor="#cbd5e1" />
                  </linearGradient>
                  <linearGradient id={`${svgId}-trunk`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#4a2818" />
                    <stop offset="45%" stopColor="#754328" />
                    <stop offset="100%" stopColor="#3b1f12" />
                  </linearGradient>
                  <radialGradient id={`${svgId}-lightWarm`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#fffbeb" stopOpacity="1" />
                    <stop offset="45%" stopColor="#fde047" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id={`${svgId}-lightRose`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#fff1f2" stopOpacity="1" />
                    <stop offset="45%" stopColor="#fda4af" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#f43f5e" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id={`${svgId}-lightIce`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#f0f9ff" stopOpacity="1" />
                    <stop offset="45%" stopColor="#7dd3fc" stopOpacity="0.85" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Soft ambient glow behind tree */}
                <ellipse cx="150" cy="170" rx="132" ry="138" fill={`url(#${svgId}-halo)`} />

                {/* Layered snowdrifts */}
                <ellipse cx="150" cy="346" rx="146" ry="34" fill={`url(#${svgId}-snow)`} opacity="0.96" />
                <ellipse cx="150" cy="322" rx="78" ry="11" fill="rgba(15, 23, 42, 0.22)" />

                {/* Trunk & cozy wooden planter */}
                <rect x="135" y="282" width="30" height="36" rx="4" fill={`url(#${svgId}-trunk)`} />
                <path
                  d="M122 308 L178 308 L172 332 Q150 337 128 332 Z"
                  fill="#991b1b"
                  stroke="#450a0a"
                  strokeWidth="1.5"
                />
                <rect x="119" y="303" width="62" height="8" rx="3" fill="#b91c1c" stroke="#450a0a" strokeWidth="1.2" />
                <line x1="126" y1="319" x2="174" y2="319" stroke="#facc15" strokeWidth="2" opacity="0.8" />

                {/* Cozy wrapped presents under the tree */}
                <g>
                  {/* Left gift */}
                  <rect x="78" y="308" width="30" height="23" rx="3" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.2" />
                  <rect x="90" y="308" width="6" height="23" fill="#fde047" />
                  <rect x="78" y="317" width="30" height="5" fill="#fde047" />
                  <path d="M93 308 C87 301 82 305 88 308 M93 308 C99 301 104 305 98 308" fill="none" stroke="#fde047" strokeWidth="2" strokeLinecap="round" />
                  {/* Right gift */}
                  <rect x="192" y="311" width="28" height="20" rx="3" fill="#0d9488" stroke="#115e59" strokeWidth="1.2" />
                  <rect x="203" y="311" width="5" height="20" fill="#fbcfe8" />
                  <rect x="192" y="319" width="28" height="4" fill="#fbcfe8" />
                  {/* Small front gift */}
                  <rect x="172" y="320" width="20" height="15" rx="2.5" fill="#fef3c7" stroke="#b45309" strokeWidth="1.1" />
                  <rect x="180" y="320" width="4" height="15" fill="#e11d48" />
                </g>

                {/* Tier 5 (bottom scalloped boughs) */}
                <path
                  d="M150 202 C188 228 226 254 252 280 C236 290 218 286 206 280 C196 294 172 296 150 288 C128 296 104 294 94 280 C82 286 64 290 48 280 C74 254 112 228 150 202 Z"
                  fill={`url(#${svgId}-boughB)`}
                  stroke={palette.boughEdge}
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <path
                  d="M54 278 C66 286 82 283 94 277 C106 289 128 291 150 284 C172 291 194 289 206 277 C218 283 234 286 246 278"
                  fill="none"
                  stroke={palette.frost}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />

                {/* Tier 4 */}
                <path
                  d="M150 156 C182 180 214 206 236 232 C222 242 204 238 194 232 C184 246 168 248 150 241 C132 248 116 246 106 232 C96 238 78 242 64 232 C86 206 118 180 150 156 Z"
                  fill={`url(#${svgId}-boughA)`}
                  stroke={palette.boughEdge}
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <path
                  d="M70 230 C80 237 95 235 106 229 C116 241 133 243 150 237 C167 243 184 241 194 229 C205 235 220 237 230 230"
                  fill="none"
                  stroke={palette.frost}
                  strokeWidth="3"
                  strokeLinecap="round"
                />

                {/* Tier 3 */}
                <path
                  d="M150 116 C176 138 202 162 220 186 C208 195 192 192 183 186 C175 198 164 200 150 194 C136 200 125 198 117 186 C108 192 92 195 80 186 C98 162 124 138 150 116 Z"
                  fill={`url(#${svgId}-boughA)`}
                  stroke={palette.boughEdge}
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <path
                  d="M86 184 C95 190 108 188 117 183 C126 193 137 195 150 190 C163 195 174 193 183 183 C192 188 205 190 214 184"
                  fill="none"
                  stroke={palette.frost}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />

                {/* Tier 2 */}
                <path
                  d="M150 80 C170 100 188 120 202 142 C192 150 179 148 172 143 C166 152 158 154 150 149 C142 154 134 152 128 143 C121 148 108 150 98 142 C112 120 130 100 150 80 Z"
                  fill={`url(#${svgId}-boughA)`}
                  stroke={palette.boughEdge}
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <path
                  d="M104 140 C112 145 121 144 128 140 C135 148 143 149 150 145 C157 149 165 148 172 140 C179 144 188 145 196 140"
                  fill="none"
                  stroke={palette.frost}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />

                {/* Tier 1 (top crown) */}
                <path
                  d="M150 48 C163 65 174 82 184 102 C175 109 166 107 160 103 C156 109 144 109 140 103 C134 107 125 109 116 102 C126 82 137 65 150 48 Z"
                  fill={`url(#${svgId}-boughA)`}
                  stroke={palette.boughEdge}
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />

                {/* Draped golden bead garlands */}
                <path
                  d="M122 100 Q150 116 178 100"
                  fill="none"
                  stroke={palette.garland}
                  strokeWidth="2.2"
                  strokeDasharray="1 5"
                  strokeLinecap="round"
                  opacity="0.82"
                />
                <path
                  d="M104 142 Q150 164 196 142"
                  fill="none"
                  stroke={palette.garland}
                  strokeWidth="2.4"
                  strokeDasharray="1 5.5"
                  strokeLinecap="round"
                  opacity="0.82"
                />
                <path
                  d="M86 186 Q150 214 214 186"
                  fill="none"
                  stroke={palette.garland}
                  strokeWidth="2.6"
                  strokeDasharray="1 6"
                  strokeLinecap="round"
                  opacity="0.82"
                />
                <path
                  d="M68 234 Q150 266 232 234"
                  fill="none"
                  stroke={palette.garland}
                  strokeWidth="2.8"
                  strokeDasharray="1 6.5"
                  strokeLinecap="round"
                  opacity="0.82"
                />

                {/* Warm glowing fairy light bokeh */}
                <g className={styles.lightsGroup}>
                  <circle cx="136" cy="106" r="8" fill={`url(#${svgId}-lightWarm)`} className={styles.lightPulse1} />
                  <circle cx="164" cy="105" r="7.5" fill={`url(#${svgId}-lightRose)`} className={styles.lightPulse2} />
                  <circle cx="122" cy="150" r="8" fill={`url(#${svgId}-lightIce)`} className={styles.lightPulse3} />
                  <circle cx="150" cy="155" r="9" fill={`url(#${svgId}-lightWarm)`} className={styles.lightPulse1} />
                  <circle cx="179" cy="149" r="8" fill={`url(#${svgId}-lightRose)`} className={styles.lightPulse2} />
                  <circle cx="105" cy="196" r="8.5" fill={`url(#${svgId}-lightWarm)`} className={styles.lightPulse2} />
                  <circle cx="138" cy="202" r="8" fill={`url(#${svgId}-lightIce)`} className={styles.lightPulse3} />
                  <circle cx="168" cy="201" r="8.5" fill={`url(#${svgId}-lightWarm)`} className={styles.lightPulse1} />
                  <circle cx="198" cy="194" r="8" fill={`url(#${svgId}-lightRose)`} className={styles.lightPulse3} />
                  <circle cx="88" cy="246" r="9" fill={`url(#${svgId}-lightIce)`} className={styles.lightPulse1} />
                  <circle cx="124" cy="254" r="9" fill={`url(#${svgId}-lightWarm)`} className={styles.lightPulse2} />
                  <circle cx="160" cy="256" r="8.5" fill={`url(#${svgId}-lightRose)`} className={styles.lightPulse3} />
                  <circle cx="195" cy="251" r="9" fill={`url(#${svgId}-lightWarm)`} className={styles.lightPulse1} />
                  <circle cx="222" cy="242" r="8" fill={`url(#${svgId}-lightIce)`} className={styles.lightPulse2} />
                </g>

                {/* Radiant Star Topper */}
                <circle cx="150" cy="36" r="28" fill={`url(#${svgId}-starGlow)`} className={styles.topperGlow} />
                <path
                  d="M150 16 L154.8 29.2 L168.8 30.2 L157.8 39 L161.4 52.6 L150 44.8 L138.6 52.6 L142.2 39 L131.2 30.2 L145.2 29.2 Z"
                  fill="#fef08a"
                  stroke="#d97706"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                  className={styles.topperStar}
                />
                <circle cx="150" cy="35" r="4" fill="#ffffff" opacity="0.85" />
              </svg>

              {/* Hanging Ornaments (current page of up to 16 well-spaced trinkets) */}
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
                    <OrnamentVisual ornament={orn} size={36} />
                  </span>
                  <span className={styles.ornamentTag}>{orn.author}</span>
                </button>
              ))}
            </div>

            {/* Left / Right Page Arrows when tree has >16 trinkets */}
            {totalPages > 1 && (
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
                  title="Previous branch page"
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
                  title="Next branch page"
                >
                  ›
                </button>
              </>
            )}

            {localOrnaments.length === 0 && !showComposer && (
              <div className={styles.emptyHint}>
                Tap anywhere on the tree to hang the first secret trinket
              </div>
            )}
          </div>
        )}

        {toast && (
          <div className={styles.toast} role="status" aria-live="polite">
            {toast}
          </div>
        )}

        {/* Ornament Read / Sealed Modal */}
        {selectedOrnament && (
          <div className={styles.modalBackdrop} onClick={() => setSelectedOrnament(null)}>
            <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
              <div className={styles.modalTop}>
                <div className={styles.modalAuthorRow}>
                  <OrnamentVisual ornament={selectedOrnament} size={34} />
                  <div>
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
                      Hung {new Date(selectedOrnament.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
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
                  <span className={styles.sealedIcon} aria-hidden="true">🔒</span>
                  <div className={styles.sealedTitle}>Sealed until {formatUnlockLabel(unlockAt)}</div>
                  <div className={styles.sealedSub}>
                    Unlocks on New Year&apos;s Day ({countdown}) to reveal this secret note.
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

        {/* Hang a Trinket Composer Modal */}
        {showComposer && (
          <div className={styles.modalBackdrop} onClick={() => setShowComposer(false)}>
            <form
              className={styles.modalCard}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSubmit}
            >
              <div className={styles.modalTop}>
                <span className={styles.composerTitle}>Hang a Secret Trinket</span>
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
                        <HolidayTrinketSvg kind={t.kind} size={26} />
                      </button>
                    );
                  })}
              </div>

              {signedInHandle ? (
                <div className={styles.signedAs}>
                  From <strong>{signedInHandle}</strong>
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
                  <Link to="/login" className={styles.signInLink}>Sign in</Link>
                </div>
              )}

              <textarea
                className={styles.textarea}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a secret message (stays sealed until Jan 1st)..."
                maxLength={300}
                rows={3}
                disabled={submitting}
                aria-label="Secret message"
              />

              {error && <div className={styles.error} role="alert">{error}</div>}

              <div className={styles.composerFooter}>
                <span className={styles.charCount}>{message.length}/300</span>
                <button
                  type="submit"
                  className={styles.hangBtn}
                  disabled={submitting || !effectiveAuthor || !message.trim()}
                >
                  {submitting ? 'Hanging…' : 'Hang on Tree ✨'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Owner Trinket Manager Modal — Upload PNGs or pick from Sticker Library */}
        {showTrinketManager && isOwner && (
          <div className={styles.modalBackdrop} onClick={() => setShowTrinketManager(false)}>
            <div className={`${styles.modalCard} ${styles.managerCard}`} onClick={(e) => e.stopPropagation()}>
              <div className={styles.modalTop}>
                <span className={styles.composerTitle}>Tree Trinkets ({customTrinkets.length}/{MAX_CUSTOM_TREE_TRINKETS})</span>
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
                  <span>Include built-in trinkets</span>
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
                <span className={styles.managerHint}>
                  Visitors pick from these when decorating your tree.
                </span>
                <button
                  type="button"
                  className={styles.hangBtn}
                  onClick={() => setShowTrinketManager(false)}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom CTA + Pagination Bar */}
      <footer className={styles.footer}>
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
          + Hang a Secret Trinket
        </button>
      </footer>
    </div>
  );
}
