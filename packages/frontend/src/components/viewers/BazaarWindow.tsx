/**
 * BazaarWindow — Community marketplace for sticker packs, icon packs, cursors,
 * sounds, effects, skins, and games.
 *
 * Users browse packs by category, preview them, one-click install (sticker packs
 * land straight in Sticker Book; icon packs apply per-type default icons across
 * desktop/folders/mobile), or publish their own packs with visual uploaders.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  bazaarBrowse,
  bazaarInstall,
  bazaarPublish,
  bazaarMyPacks,
  bazaarDelete,
  createItem,
  type BazaarPack,
  getApiUrl,
} from '../../services/api';
import { useAppearanceStore } from '../../stores/appearanceStore';
import type { CustomAppearance } from '../../stores/appearanceStore';
import { useAuthStore } from '../../stores/authStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { useWindowStore } from '../../stores/windowStore';
import { useStickerBookStore } from '../../stores/stickerBookStore';
import { openStickerBook } from '../../utils/openStickerBook';
import {
  DEFAULT_ICON_SLOTS,
  renderBuiltinTypeFallbackIcon,
  type DefaultIconItemType,
} from '../icons/defaultTypeIcons';
import { AlertDialog } from '../ui/AlertDialog';
import { errorText, isAbortError, SEARCH_DEBOUNCE_MS } from './bazaarRequests';
import { FEATURES } from '../../utils/features';
import styles from './BazaarWindow.module.css';

type PackType = 'cursor' | 'icon' | 'sticker' | 'sound' | 'effect' | 'skin' | 'game';
type View = 'browse' | 'publish' | 'my-packs';

const TABS: { id: PackType | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'sticker', label: 'Stickers' },
  { id: 'icon', label: 'Icons' },
  ...(FEATURES.cartridgeConsole ? [{ id: 'game' as const, label: 'Games' }] : []),
  { id: 'cursor', label: 'Cursors' },
  { id: 'sound', label: 'Sounds' },
  { id: 'effect', label: 'Effects' },
  ...(FEATURES.appSkins ? [{ id: 'skin' as const, label: 'Skins' }] : []),
];

const PACK_TYPE_BADGES: Record<PackType, string> = {
  sticker: 'Sticker Pack',
  icon: 'Icon Pack',
  cursor: 'Cursor Pack',
  sound: 'Sound Pack',
  effect: 'Effect',
  skin: 'Full Skin',
  game: 'Game',
};

const ICON_PACK_SLOTS: Array<{
  key: string;
  tokenKey: string;
  label: string;
  fallbackType?: DefaultIconItemType;
}> = [
  ...DEFAULT_ICON_SLOTS.map((s) => ({
    key: s.type,
    tokenKey: s.tokenKey,
    label: s.label,
    fallbackType: s.type,
  })),
  { key: 'trashEmpty', tokenKey: 'icon.trashEmpty', label: 'Trash (Empty)' },
  { key: 'trashFull', tokenKey: 'icon.trashFull', label: 'Trash (Full)' },
];

/** Open a console-player window for a published game. */
function openGameWindow(pack: BazaarPack) {
  useWindowStore.getState().openWindow({
    id: `console-player-${pack.packId}`,
    title: pack.name,
    position: { x: 140 + Math.random() * 60, y: 60 + Math.random() * 40 },
    size: { width: 420, height: 460 },
    minimized: false,
    maximized: false,
    contentType: 'console-player',
    contentId: pack.packId,
  });
}

/** Generate a crisp 320×200 composite preview PNG from up to 4 uploaded images. */
async function generateCompositePreviewPng(files: File[]): Promise<File> {
  const sample = files.slice(0, 4);
  const loaded: HTMLImageElement[] = [];
  for (const file of sample) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = url;
      });
      loaded.push(img);
    } catch {
      // Skip unreadable images
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');
  if (!ctx) return files[0];

  ctx.fillStyle = '#f5f2eb';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle dot grid backdrop
  ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
  for (let x = 16; x < canvas.width; x += 20) {
    for (let y = 16; y < canvas.height; y += 20) {
      ctx.beginPath();
      ctx.arc(x, y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const drawContained = (img: HTMLImageElement, cx: number, cy: number, maxBox: number) => {
    const scale = Math.min(maxBox / (img.naturalWidth || 64), maxBox / (img.naturalHeight || 64));
    const dw = (img.naturalWidth || 64) * scale;
    const dh = (img.naturalHeight || 64) * scale;
    ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
  };

  if (loaded.length === 1) {
    drawContained(loaded[0], 160, 100, 132);
  } else if (loaded.length === 2) {
    drawContained(loaded[0], 100, 100, 108);
    drawContained(loaded[1], 220, 100, 108);
  } else if (loaded.length === 3) {
    drawContained(loaded[0], 70, 100, 82);
    drawContained(loaded[1], 160, 100, 82);
    drawContained(loaded[2], 250, 100, 82);
  } else if (loaded.length >= 4) {
    drawContained(loaded[0], 100, 56, 72);
    drawContained(loaded[1], 220, 56, 72);
    drawContained(loaded[2], 100, 144, 72);
    drawContained(loaded[3], 220, 144, 72);
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return files[0];
  return new File([blob], 'preview.png', { type: 'image/png' });
}

export function BazaarWindow() {
  const [view, setView] = useState<View>('browse');
  const [activeType, setActiveType] = useState<PackType | 'all'>('all');
  const [packs, setPacks] = useState<BazaarPack[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [loadError, setLoadError] = useState<string | null>(null);
  const browseRequest = useRef<AbortController | null>(null);
  const [installing, setInstalling] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    type: 'success' | 'error';
    text: string;
    openBookAction?: boolean;
  } | null>(null);

  const { user } = useAuthStore();

  const loadPacks = useCallback(async () => {
    browseRequest.current?.abort();
    const controller = new AbortController();
    browseRequest.current = controller;
    setLoading(true);
    setLoadError(null);
    try {
      const result = await bazaarBrowse({
        type: activeType === 'all' ? undefined : activeType,
        q: searchQuery || undefined,
        page,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const rawPacks = result.packs || [];
      const visiblePacks = rawPacks.filter((pack) => {
        if (pack.type === 'game' && !FEATURES.cartridgeConsole) return false;
        if (pack.type === 'skin' && !FEATURES.appSkins) return false;
        return true;
      });
      setPacks(visiblePacks);
      setTotal(visiblePacks.length === rawPacks.length ? result.total : visiblePacks.length);
      setPageSize(result.pageSize);
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) return;
      setPacks([]);
      setTotal(0);
      setLoadError(errorText(err, 'Could not load packs'));
    }
    if (browseRequest.current === controller) {
      browseRequest.current = null;
      setLoading(false);
    }
  }, [activeType, searchQuery, page]);

  useEffect(() => {
    const request = window.setTimeout(() => { void loadPacks(); }, 0);
    return () => window.clearTimeout(request);
  }, [loadPacks]);

  useEffect(() => () => browseRequest.current?.abort(), []);

  useEffect(() => {
    const next = searchInput.trim();
    if (next === searchQuery) return;
    const timer = window.setTimeout(() => {
      setSearchQuery(next);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput, searchQuery]);

  const handleInstall = useCallback(async (packId: string) => {
    if (!user) {
      setMessage({ type: 'error', text: 'Sign in to install packs' });
      return;
    }
    setInstalling(packId);
    try {
      const result = await bazaarInstall(packId);
      if (result.success && result.pack?.type === 'game') {
        const item = await createItem({
          type: 'cartridge',
          name: result.pack.name,
          parentId: null,
          position: { x: 80 + Math.random() * 240, y: 80 + Math.random() * 160 },
          cartridgeRef: { packId: result.pack.packId, coverUrl: result.pack.previewUrl },
        });
        useDesktopStore.getState().addItem(item);
        setMessage({ type: 'success', text: `"${result.pack.name}" added to your desktop!` });
        loadPacks();
      } else if (result.success && result.pack?.type === 'sticker') {
        await useStickerBookStore.getState().hydrateForUser(user.uid);
        const count = result.addedStickers ?? Object.keys(result.pack.assets || {}).length;
        setMessage({
          type: 'success',
          text: `Added ${count} sticker${count === 1 ? '' : 's'} from "${result.pack.name}" to your Sticker Book!`,
          openBookAction: true,
        });
        loadPacks();
      } else if (result.success && result.config) {
        const store = useAppearanceStore.getState();
        const currentTokens = store.appearance.designTokens || {};
        const newTokens = { ...currentTokens };
        const profileUpdates: Partial<CustomAppearance> = {};

        const legacyFields = new Set<keyof CustomAppearance>([
          'accentColor', 'desktopColor', 'windowBgColor', 'titleBarBgColor',
          'titleBarTextColor', 'windowBorderColor', 'buttonBgColor', 'buttonTextColor',
          'buttonBorderColor', 'labelColor', 'systemFont', 'bodyFont', 'monoFont',
          'windowBorderRadius', 'controlBorderRadius', 'windowShadow', 'windowOpacity',
        ]);
        for (const [key, value] of Object.entries(result.config)) {
          if (legacyFields.has(key as keyof CustomAppearance)) {
            profileUpdates[key as keyof CustomAppearance] = value as never;
          } else {
            newTokens[key] = value as string | number | boolean;
          }
        }

        store.updateAppearance({ ...profileUpdates, designTokens: newTokens });
        await store.saveAppearance();
        setMessage({ type: 'success', text: `Installed "${result.pack?.name || 'pack'}"!` });
        loadPacks();
      } else {
        setMessage({ type: 'error', text: result.error || 'Install failed' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Install failed' });
    }
    setInstalling(null);
  }, [user, loadPacks]);

  useEffect(() => {
    if (message) {
      const t = setTimeout(() => setMessage(null), 5000);
      return () => clearTimeout(t);
    }
  }, [message]);

  return (
    <div className={styles.shell}>
      <div className={styles.header}>
        <div className={styles.nav}>
          <button className={`${styles.navButton} ${view === 'browse' ? styles.navButtonActive : ''}`} onClick={() => setView('browse')}>Browse</button>
          {user && <button className={`${styles.navButton} ${view === 'my-packs' ? styles.navButtonActive : ''}`} onClick={() => setView('my-packs')}>My Packs</button>}
          {user && <button className={`${styles.navButton} ${view === 'publish' ? styles.navButtonActive : ''}`} onClick={() => setView('publish')}>+ Publish</button>}
        </div>
        {view === 'browse' && (
          <input
            className={styles.search}
            type="text"
            placeholder="Search..."
            aria-label="Search packs"
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
          />
        )}
      </div>

      {message && (
        <div className={`${styles.message} ${message.type === 'success' ? styles.successMessage : styles.errorMessage}`}>
          <span>{message.text}</span>
          {message.openBookAction && (
            <button
              type="button"
              className={styles.inlineMessageBtn}
              onClick={() => openStickerBook()}
            >
              Open Sticker Book
            </button>
          )}
        </div>
      )}

      <div className={styles.content}>
        {view === 'browse' && (
          <BrowseView
            packs={packs}
            loading={loading}
            activeType={activeType}
            setActiveType={t => { setActiveType(t); setPage(1); }}
            onInstall={handleInstall}
            installing={installing}
            page={page}
            setPage={setPage}
            total={total}
            pageSize={pageSize}
            error={loadError}
            onRetry={() => { void loadPacks(); }}
          />
        )}
        {view === 'publish' && (
          <PublishView
            onPublished={(publishedType) => {
              setActiveType(publishedType);
              setPage(1);
              setView('browse');
              void loadPacks();
            }}
          />
        )}
        {view === 'my-packs' && <MyPacksView onDeleted={loadPacks} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Browse view
// ---------------------------------------------------------------------------

function BrowseView({ packs, loading, activeType, setActiveType, onInstall, installing, page, setPage, total, pageSize, error, onRetry }: {
  packs: BazaarPack[]; loading: boolean; activeType: PackType | 'all';
  setActiveType: (t: PackType | 'all') => void;
  onInstall: (id: string) => void; installing: string | null;
  page: number; setPage: (p: number) => void; total: number; pageSize: number;
  error: string | null; onRetry: () => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <>
      <div className={styles.filterBar}>
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveType(tab.id)}
            className={`${styles.filterButton} ${activeType === tab.id ? styles.filterButtonActive : ''}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className={styles.loading}>Loading packs...</div>
      ) : error ? (
        <div className={styles.emptyState} role="alert">
          <strong>Couldn't load the Bazaar</strong>
          <span>{error}</span>
          <button className={styles.navButton} onClick={onRetry}>Try Again</button>
        </div>
      ) : packs.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}>✦</div>
          <strong>No packs found</strong>
          <span>Be the first to share a sticker pack, icon pack, or custom theme with the community.</span>
        </div>
      ) : (
        <div className={styles.packGrid}>
          {packs.map(pack => (
            <PackCard key={pack.packId} pack={pack} onInstall={onInstall} installing={installing === pack.packId} />
          ))}
        </div>
      )}

      {totalPages > 1 && !error && (
        <div className={styles.pagination}>
          <button onClick={() => setPage(Math.max(1, page - 1))} disabled={page === 1} className={styles.navButton}>Prev</button>
          <span className={styles.paginationLabel}>Page {page} of {totalPages}</span>
          <button onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page === totalPages} className={styles.navButton}>Next</button>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Pack card
// ---------------------------------------------------------------------------

function PackCard({ pack, onInstall, installing }: { pack: BazaarPack; onInstall: (id: string) => void; installing: boolean }) {
  const previewSrc = pack.previewUrl?.startsWith('/') ? getApiUrl(pack.previewUrl) : pack.previewUrl;
  const isGame = pack.type === 'game';
  const isSticker = pack.type === 'sticker';
  const isIcon = pack.type === 'icon';

  return (
    <article className={styles.packCard}>
      <div className={styles.packPreviewWrap}>
        <img
          src={previewSrc}
          alt={pack.name}
          className={`${styles.packPreview} ${isGame ? styles.gamePreview : ''}`}
          loading="lazy"
        />
        <span className={styles.packTypeBadge}>{PACK_TYPE_BADGES[pack.type] ?? pack.type}</span>
      </div>
      <div className={styles.packName}>{pack.name}</div>
      <div className={styles.packAuthor}>@{pack.authorUsername}</div>
      <div className={styles.packMeta}>{pack.installs} installs</div>
      {isGame ? (
        <div className={styles.packActions}>
          <button
            onClick={() => openGameWindow(pack)}
            className={`${styles.actionButton} ${styles.primaryAction}`}
          >
            ▶ Play
          </button>
          <button
            onClick={() => onInstall(pack.packId)}
            disabled={installing}
            className={styles.actionButton}
          >
            {installing ? '...' : 'Install'}
          </button>
        </div>
      ) : (
        <button
          onClick={() => onInstall(pack.packId)}
          disabled={installing}
          className={`${styles.actionButton} ${styles.primaryAction}`}
        >
          {installing
            ? 'Installing...'
            : isSticker
              ? '+ Add to Book'
              : isIcon
                ? 'Apply Icons'
                : 'Use'}
        </button>
      )}
    </article>
  );
}

// ---------------------------------------------------------------------------
// Publish view (Guided visual builders for Sticker Packs & Icon Packs!)
// ---------------------------------------------------------------------------

interface StagedStickerEntry {
  key: string;
  label: string;
  file: File;
  previewUrl: string;
}

interface StagedIconEntry {
  file: File;
  previewUrl: string;
}

function PublishView({ onPublished }: { onPublished: (type: PackType) => void }) {
  const [type, setType] = useState<PackType>('sticker');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [preview, setPreview] = useState<File | null>(null);

  // Guided Sticker Pack state
  const [stickers, setStickers] = useState<StagedStickerEntry[]>([]);
  const stickerInputRef = useRef<HTMLInputElement>(null);

  // Guided Icon Pack state (keyed by ICON_PACK_SLOTS[].key)
  const [iconSlots, setIconSlots] = useState<Record<string, StagedIconEntry>>({});
  const iconSlotInputRef = useRef<HTMLInputElement>(null);
  const pendingIconSlotRef = useRef<string | null>(null);

  // Generic state (cursor / sound / effect / skin)
  const [assets, setAssets] = useState<Record<string, File>>({});
  const [config, setConfig] = useState('{}');

  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Revoke object URLs on unmount
  const stickersRef = useRef(stickers);
  const iconSlotsRef = useRef(iconSlots);
  useEffect(() => {
    stickersRef.current = stickers;
  }, [stickers]);
  useEffect(() => {
    iconSlotsRef.current = iconSlots;
  }, [iconSlots]);
  useEffect(() => {
    return () => {
      for (const s of stickersRef.current) URL.revokeObjectURL(s.previewUrl);
      for (const slot of Object.values(iconSlotsRef.current)) URL.revokeObjectURL(slot.previewUrl);
    };
  }, []);

  const handleAddStickers = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length === 0) return;
    setError(null);
    const next = [...stickers];
    for (const file of picked) {
      if (next.length >= 20) break;
      if (file.size > 500 * 1024) {
        setError(`"${file.name}" is over 500KB — skipped.`);
        continue;
      }
      const cleanLabel =
        file.name
          .replace(/\.[^.]+$/, '')
          .replace(/[_-]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 32) || 'Sticker';
      const key = `s${next.length + 1}-${Date.now().toString(36).slice(-3)}`;
      next.push({
        key,
        label: cleanLabel,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }
    setStickers(next);
  };

  const handleRemoveSticker = (key: string) => {
    setStickers((prev) => {
      const target = prev.find((s) => s.key === key);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((s) => s.key !== key);
    });
  };

  const handleIconSlotFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const slotKey = pendingIconSlotRef.current;
    e.target.value = '';
    pendingIconSlotRef.current = null;
    if (!file || !slotKey) return;
    if (file.size > 500 * 1024) {
      setError(`"${file.name}" must be under 500KB.`);
      return;
    }
    setError(null);
    setIconSlots((prev) => {
      if (prev[slotKey]) URL.revokeObjectURL(prev[slotKey].previewUrl);
      return {
        ...prev,
        [slotKey]: { file, previewUrl: URL.createObjectURL(file) },
      };
    });
  };

  const handleClearIconSlot = (slotKey: string) => {
    setIconSlots((prev) => {
      const existing = prev[slotKey];
      if (!existing) return prev;
      URL.revokeObjectURL(existing.previewUrl);
      const next = { ...prev };
      delete next[slotKey];
      return next;
    });
  };

  const handleAddGenericAsset = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const newAssets = { ...assets };
    for (const file of Array.from(files)) {
      const key = file.name.replace(/\.[^.]+$/, '').replace(/\s+/g, '-').toLowerCase();
      newAssets[key] = file;
    }
    setAssets(newAssets);
    e.target.value = '';
  };

  const handlePublish = async () => {
    if (!name.trim()) {
      setError('Pack name is required');
      return;
    }

    let finalPreview: File | null = preview;
    let finalAssets: Record<string, File> = {};
    let configObj: Record<string, string | number | boolean> = {};

    if (type === 'sticker') {
      if (stickers.length === 0) {
        setError('Add at least 1 PNG/WebP/GIF sticker');
        return;
      }
      for (const s of stickers) {
        finalAssets[s.key] = s.file;
        configObj[`sticker.label.${s.key}`] = s.label.trim() || 'Sticker';
      }
      if (!finalPreview) {
        finalPreview = await generateCompositePreviewPng(stickers.map((s) => s.file));
      }
    } else if (type === 'icon') {
      const entries = Object.entries(iconSlots);
      if (entries.length === 0) {
        setError('Upload at least 1 icon (e.g. Folders, Notes, Trash)');
        return;
      }
      for (const [slotKey, staged] of entries) {
        const slotDef = ICON_PACK_SLOTS.find((s) => s.key === slotKey);
        if (!slotDef) continue;
        finalAssets[slotKey] = staged.file;
        configObj[slotDef.tokenKey] = `{asset:${slotKey}}`;
      }
      if (!finalPreview) {
        finalPreview = await generateCompositePreviewPng(entries.map(([, s]) => s.file));
      }
    } else {
      if (!finalPreview) {
        setError('Preview image required');
        return;
      }
      try {
        configObj = JSON.parse(config);
      } catch {
        setError('Invalid config JSON');
        return;
      }
      finalAssets = assets;
    }

    setPublishing(true);
    setError(null);
    const result = await bazaarPublish(
      {
        type,
        name: name.trim(),
        description: description.trim(),
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
        config: configObj,
      },
      finalPreview,
      finalAssets
    );
    setPublishing(false);
    if (result.success) {
      onPublished(type);
    } else {
      setError(result.error || 'Publish failed');
    }
  };

  return (
    <div className={styles.publishForm}>
      <div className={styles.formTitle}>Publish to Bazaar</div>

      <label className={styles.formLabel}>
        Pack Type
        <select
          className={styles.formControl}
          value={type}
          onChange={(e) => {
            setType(e.target.value as PackType);
            setError(null);
          }}
        >
          <option value="sticker">Sticker Pack</option>
          <option value="icon">Icon Pack</option>
          <option value="cursor">Cursor Pack</option>
          <option value="sound">Sound Pack</option>
          <option value="effect">Effect Preset</option>
          <option value="skin">Full Skin</option>
        </select>
      </label>

      <label className={styles.formLabel}>
        Pack Name
        <input
          className={styles.formControl}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={type === 'sticker' ? 'e.g. Cozy Desk Charms' : type === 'icon' ? 'e.g. Frosted Candy Icons' : ''}
          maxLength={80}
        />
      </label>

      <label className={styles.formLabel}>
        Description
        <textarea
          className={styles.formControl}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
          rows={2}
        />
      </label>

      <label className={styles.formLabel}>
        Tags (comma-separated)
        <input
          className={styles.formControl}
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="cute, retro, pixel, pastel"
        />
      </label>

      {/* Guided Sticker Pack Uploader */}
      {type === 'sticker' && (
        <div className={styles.builderSection}>
          <div className={styles.builderHeader}>
            <span className={styles.builderTitle}>Stickers ({stickers.length}/20)</span>
            <input
              ref={stickerInputRef}
              type="file"
              accept="image/png,image/webp,image/gif"
              multiple
              style={{ display: 'none' }}
              onChange={handleAddStickers}
            />
            <button
              type="button"
              className={styles.navButton}
              disabled={stickers.length >= 20}
              onClick={() => stickerInputRef.current?.click()}
            >
              + Add Sticker PNGs
            </button>
          </div>
          {stickers.length === 0 ? (
            <div className={styles.builderEmpty}>
              Upload up to 20 transparent PNGs (max 500KB each). Anyone who installs this pack gets all of them straight in their Sticker Book.
            </div>
          ) : (
            <div className={styles.stagedStickerGrid}>
              {stickers.map((s) => (
                <div key={s.key} className={styles.stagedStickerCard}>
                  <button
                    type="button"
                    className={styles.stagedRemoveCorner}
                    aria-label={`Remove ${s.label}`}
                    onClick={() => handleRemoveSticker(s.key)}
                  >
                    ×
                  </button>
                  <img src={s.previewUrl} alt={s.label} className={styles.stagedStickerImg} />
                  <input
                    type="text"
                    className={styles.stagedLabelInput}
                    value={s.label}
                    maxLength={32}
                    aria-label="Sticker label"
                    onChange={(e) => {
                      const val = e.target.value;
                      setStickers((prev) =>
                        prev.map((item) => (item.key === s.key ? { ...item, label: val } : item))
                      );
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Guided Icon Pack Slot Uploader */}
      {type === 'icon' && (
        <div className={styles.builderSection}>
          <div className={styles.builderHeader}>
            <span className={styles.builderTitle}>
              Icons by Type ({Object.keys(iconSlots).length}/{ICON_PACK_SLOTS.length} set)
            </span>
          </div>
          <input
            ref={iconSlotInputRef}
            type="file"
            accept="image/png,image/webp,image/gif,image/svg+xml"
            style={{ display: 'none' }}
            onChange={handleIconSlotFile}
          />
          <div className={styles.iconSlotGrid}>
            {ICON_PACK_SLOTS.map((slot) => {
              const staged = iconSlots[slot.key];
              return (
                <div
                  key={slot.key}
                  className={`${styles.iconSlotCard} ${staged ? styles.iconSlotCardFilled : ''}`}
                >
                  <div className={styles.iconSlotThumb}>
                    {staged ? (
                      <img src={staged.previewUrl} alt={slot.label} className={styles.stagedIconImg} />
                    ) : slot.fallbackType ? (
                      renderBuiltinTypeFallbackIcon(slot.fallbackType, 26)
                    ) : (
                      <span className={styles.trashGlyph}>🗑</span>
                    )}
                  </div>
                  <span className={styles.iconSlotLabel}>{slot.label}</span>
                  <div className={styles.iconSlotActions}>
                    <button
                      type="button"
                      className={styles.slotUploadBtn}
                      onClick={() => {
                        pendingIconSlotRef.current = slot.key;
                        iconSlotInputRef.current?.click();
                      }}
                    >
                      {staged ? 'Swap' : 'Upload'}
                    </button>
                    {staged && (
                      <button
                        type="button"
                        className={styles.removeButton}
                        aria-label={`Clear ${slot.label}`}
                        onClick={() => handleClearIconSlot(slot.key)}
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional custom cover (auto-generated for Sticker & Icon packs!) */}
      <label className={styles.formLabel}>
        {type === 'sticker' || type === 'icon'
          ? 'Cover Image (optional — auto-generated from your uploads if left empty)'
          : 'Preview image'}
        <input
          className={styles.fileInput}
          type="file"
          accept="image/*"
          onChange={(e) => setPreview(e.target.files?.[0] || null)}
        />
      </label>

      {/* Generic uploader for cursor / sound / effect / skin */}
      {type !== 'sticker' && type !== 'icon' && (
        <>
          <div>
            <label className={styles.formLabel}>Assets</label>
            <input
              className={styles.fileInput}
              type="file"
              accept="image/*,audio/*"
              multiple
              onChange={handleAddGenericAsset}
            />
            {Object.keys(assets).length > 0 && (
              <div className={styles.fileList}>
                {Object.entries(assets).map(([key, file]) => (
                  <div className={styles.fileItem} key={key}>
                    {key}: {file.name} ({Math.round(file.size / 1024)}KB)
                    <button
                      className={styles.removeButton}
                      onClick={() => {
                        const a = { ...assets };
                        delete a[key];
                        setAssets(a);
                      }}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <label className={styles.formLabel}>
            Config (JSON — token overrides applied on install)
            <textarea
              className={`${styles.formControl} ${styles.codeControl}`}
              value={config}
              onChange={(e) => setConfig(e.target.value)}
              rows={4}
            />
          </label>
        </>
      )}

      {error && <div className={styles.formError}>{error}</div>}

      <button
        onClick={() => void handlePublish()}
        disabled={publishing}
        className={`${styles.actionButton} ${styles.primaryAction} ${styles.publishButton}`}
      >
        {publishing ? 'Publishing...' : 'Publish to Bazaar'}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// My Packs view
// ---------------------------------------------------------------------------

function MyPacksView({ onDeleted }: { onDeleted: () => void }) {
  const [packs, setPacks] = useState<BazaarPack[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<BazaarPack | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    bazaarMyPacks().then(result => {
      if (!mounted.current) return;
      setPacks(result.packs);
      setLoading(false);
    }).catch((err: unknown) => {
      if (!mounted.current) return;
      setLoadError(errorText(err, 'Could not load your packs'));
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    const request = window.setTimeout(load, 0);
    return () => window.clearTimeout(request);
  }, [load]);

  const handleDelete = async (pack: BazaarPack) => {
    setConfirming(null);
    setDeleting(pack.packId);
    setDeleteError(null);
    const result = await bazaarDelete(pack.packId);
    if (!mounted.current) return;
    setDeleting(null);
    if (!result.success) {
      setDeleteError(`Couldn't delete "${pack.name}": ${result.error || 'Delete failed'}`);
      return;
    }
    setPacks(prev => prev.filter(p => p.packId !== pack.packId));
    onDeleted();
  };

  if (loading) return <div className={styles.loading}>Loading your packs...</div>;
  if (loadError) {
    return (
      <div className={styles.emptyState} role="alert">
        <strong>Couldn't load your packs</strong>
        <span>{loadError}</span>
        <button className={styles.navButton} onClick={load}>Try Again</button>
      </div>
    );
  }
  if (packs.length === 0) return <div className={styles.emptyState}><div className={styles.emptyIcon}>✦</div><strong>No published packs yet</strong><span>Your shared customizations will appear here.</span></div>;

  return (
    <div className={styles.myPacks}>
      {deleteError && <div className={`${styles.message} ${styles.formError}`} role="alert">{deleteError}</div>}
      {packs.map(pack => (
        <div className={styles.myPack} key={pack.packId}>
          <img className={styles.myPackPreview} src={pack.previewUrl?.startsWith('/') ? getApiUrl(pack.previewUrl) : pack.previewUrl} alt={pack.name} />
          <div className={styles.myPackInfo}>
            <div className={styles.packName}>{pack.name}</div>
            <div className={styles.packMeta}>{PACK_TYPE_BADGES[pack.type] ?? pack.type} &middot; {pack.installs} installs</div>
          </div>
          <button onClick={() => setConfirming(pack)} disabled={deleting !== null} className={`${styles.actionButton} ${styles.deleteButton}`}>
            {deleting === pack.packId ? '...' : 'Delete'}
          </button>
        </div>
      ))}
      {confirming && (
        <AlertDialog
          type="warning"
          title="Delete this pack?"
          message={`"${confirming.name}" will be removed from the Bazaar for everyone. This can't be undone.`}
          onClose={() => setConfirming(null)}
          buttons={[
            { label: 'Cancel', onClick: () => setConfirming(null), primary: true },
            { label: 'Delete', onClick: () => void handleDelete(confirming) },
          ]}
        />
      )}
    </div>
  );
}
