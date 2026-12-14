/**
 * MobileAddBlockSheet — Add photos, audio, modules, widgets, existing desktop
 * items, or freeform stickers directly from a phone!
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import type { DesktopItem } from '../../types';
import { useAuthStore } from '../../stores/authStore';
import { resolveStickerBookSrc, useStickerBookStore } from '../../stores/stickerBookStore';
import { STARTER_STICKERS, getStickerArtworkUrl } from '../../utils/stickerCatalog';
import { resolveMobileStickerSrc } from './mobileLayout';
import styles from './MobileSheets.module.css';

interface MobileAddBlockSheetProps {
  allItems: DesktopItem[];
  pinnedItemIds: ReadonlySet<string>;
  onUploadPhoto: (file: File) => Promise<void>;
  onUploadAudio: (file: File) => Promise<void>;
  onAddMusicModule: () => void;
  onAddStatusCard: () => void;
  onCreateFolder: (name: string) => Promise<void>;
  onCreateStickyNote: () => Promise<void>;
  onCreateLink: (title: string, url: string) => Promise<void>;
  onCreateWidget: (widgetType: 'guestbook' | 'holiday-tree') => Promise<void>;
  onPinExistingItem: (item: DesktopItem) => void;
  onAddStickerOverlay: (src: string) => void;
  onClose: () => void;
}

export function MobileAddBlockSheet({
  allItems,
  pinnedItemIds,
  onUploadPhoto,
  onUploadAudio,
  onAddMusicModule,
  onAddStatusCard,
  onCreateFolder,
  onCreateStickyNote,
  onCreateLink,
  onCreateWidget,
  onPinExistingItem,
  onAddStickerOverlay,
  onClose,
}: MobileAddBlockSheetProps) {
  const [tab, setTab] = useState<'create' | 'pin' | 'stickers'>('create');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [folderName, setFolderName] = useState('');
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [showLinkForm, setShowLinkForm] = useState(false);

  const photoRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLInputElement>(null);

  const uid = useAuthStore((s) => s.user?.uid);
  const customStickers = useStickerBookStore((s) => s.customStickers);
  const airdrops = useStickerBookStore((s) => s.airdrops);
  const hydrateStickerBook = useStickerBookStore((s) => s.hydrateForUser);

  useEffect(() => {
    if (tab === 'stickers') {
      void hydrateStickerBook(uid);
    }
  }, [tab, hydrateStickerBook, uid]);

  const unpinnedItems = useMemo(
    () =>
      allItems
        .filter((it) => !it.isTrashed && it.type !== 'sticker' && !pinnedItemIds.has(it.id))
        .sort((a, b) => b.createdAt - a.createdAt),
    [allItems, pinnedItemIds]
  );

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await onUploadPhoto(file);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await onUploadAudio(file);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Audio upload failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.backdrop} onClick={onClose} data-theme-immune="true">
      <div className={styles.sheet} role="dialog" aria-modal="true" aria-label="Add to Mobile Board" onClick={(e) => e.stopPropagation()}>
        <div className={styles.handle} aria-hidden="true" />
        <header className={styles.header}>
          <span className={styles.title}>Add to Your Board</span>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">×</button>
        </header>

        <div className={styles.body}>
          <div className={styles.tabs} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'create'}
              className={`${styles.tab} ${tab === 'create' ? styles.tabActive : ''}`}
              onClick={() => setTab('create')}
            >
              + Create
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'stickers'}
              className={`${styles.tab} ${tab === 'stickers' ? styles.tabActive : ''}`}
              onClick={() => setTab('stickers')}
            >
              ✦ Stickers
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'pin'}
              className={`${styles.tab} ${tab === 'pin' ? styles.tabActive : ''}`}
              onClick={() => setTab('pin')}
            >
              Desktop ({unpinnedItems.length})
            </button>
          </div>

          {error && <div className={styles.errorBox} role="alert">{error}</div>}

          {tab === 'create' && (
            <>
              <input ref={photoRef} type="file" accept="image/*" className={styles.hiddenInput} onChange={handlePhotoFile} />
              <input ref={audioRef} type="file" accept="audio/*" className={styles.hiddenInput} onChange={handleAudioFile} />

              <div className={styles.createGrid}>
                <button type="button" className={styles.createCard} disabled={busy} onClick={() => photoRef.current?.click()}>
                  <span className={styles.createIcon}>🖼</span>
                  <div className={styles.createMeta}>
                    <span className={styles.createTitle}>Upload Photo</span>
                    <span className={styles.createSub}>Camera roll tile</span>
                  </div>
                </button>

                <button type="button" className={styles.createCard} disabled={busy} onClick={() => audioRef.current?.click()}>
                  <span className={styles.createIcon}>🎵</span>
                  <div className={styles.createMeta}>
                    <span className={styles.createTitle}>Upload Music</span>
                    <span className={styles.createSub}>MP3 / audio deck</span>
                  </div>
                </button>

                <button
                  type="button"
                  className={styles.createCard}
                  disabled={busy}
                  onClick={() => {
                    onAddMusicModule();
                    onClose();
                  }}
                >
                  <span className={styles.createIcon}>📻</span>
                  <div className={styles.createMeta}>
                    <span className={styles.createTitle}>Music Module</span>
                    <span className={styles.createSub}>Inline mini player</span>
                  </div>
                </button>

                <button
                  type="button"
                  className={styles.createCard}
                  disabled={busy}
                  onClick={() => {
                    setShowFolderForm((v) => !v);
                    setShowLinkForm(false);
                  }}
                >
                  <span className={styles.createIcon}>📁</span>
                  <div className={styles.createMeta}>
                    <span className={styles.createTitle}>Folder Portal</span>
                    <span className={styles.createSub}>Album or collection</span>
                  </div>
                </button>

                <button
                  type="button"
                  className={styles.createCard}
                  disabled={busy}
                  onClick={() => {
                    onAddStatusCard();
                    onClose();
                  }}
                >
                  <span className={styles.createIcon}>✦</span>
                  <div className={styles.createMeta}>
                    <span className={styles.createTitle}>Status / Blurb</span>
                    <span className={styles.createSub}>Compact bio tile</span>
                  </div>
                </button>

                <button
                  type="button"
                  className={styles.createCard}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onCreateStickyNote();
                      onClose();
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <span className={styles.createIcon}>📝</span>
                  <div className={styles.createMeta}>
                    <span className={styles.createTitle}>Sticky Note</span>
                    <span className={styles.createSub}>Editable note card</span>
                  </div>
                </button>

                <button
                  type="button"
                  className={styles.createCard}
                  disabled={busy}
                  onClick={() => {
                    setShowLinkForm((v) => !v);
                    setShowFolderForm(false);
                  }}
                >
                  <span className={styles.createIcon}>🔗</span>
                  <div className={styles.createMeta}>
                    <span className={styles.createTitle}>Link Block</span>
                    <span className={styles.createSub}>External URL tile</span>
                  </div>
                </button>

                <button
                  type="button"
                  className={styles.createCard}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onCreateWidget('holiday-tree');
                      onClose();
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <span className={styles.createIcon}>🎄</span>
                  <div className={styles.createMeta}>
                    <span className={styles.createTitle}>Holiday Tree</span>
                    <span className={styles.createSub}>Secret Jan 1 notes</span>
                  </div>
                </button>

                <button
                  type="button"
                  className={styles.createCard}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onCreateWidget('guestbook');
                      onClose();
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <span className={styles.createIcon}>📖</span>
                  <div className={styles.createMeta}>
                    <span className={styles.createTitle}>Guestbook</span>
                    <span className={styles.createSub}>Visitor notes</span>
                  </div>
                </button>
              </div>

              {showFolderForm && (
                <div className={styles.section}>
                  <span className={styles.label}>New Folder Name</span>
                  <div className={styles.actionRow}>
                    <input
                      type="text"
                      className={styles.input}
                      value={folderName}
                      onChange={(e) => setFolderName(e.target.value)}
                      placeholder="Photos, Mixes, Zines…"
                      maxLength={40}
                    />
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      disabled={busy || !folderName.trim()}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onCreateFolder(folderName.trim());
                          onClose();
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Create
                    </button>
                  </div>
                </div>
              )}

              {showLinkForm && (
                <div className={styles.section}>
                  <span className={styles.label}>Add Link</span>
                  <input
                    type="text"
                    className={styles.input}
                    value={linkTitle}
                    onChange={(e) => setLinkTitle(e.target.value)}
                    placeholder="Title (e.g. SoundCloud, Are.na)"
                    maxLength={60}
                  />
                  <input
                    type="url"
                    className={styles.input}
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://…"
                  />
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    disabled={busy || !linkTitle.trim() || !linkUrl.trim()}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const normalized = /^https?:\/\//i.test(linkUrl.trim())
                          ? linkUrl.trim()
                          : `https://${linkUrl.trim()}`;
                        await onCreateLink(linkTitle.trim(), normalized);
                        onClose();
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Add Link Block
                  </button>
                </div>
              )}
            </>
          )}

          {tab === 'stickers' && (
            <>
              {customStickers.length + airdrops.length > 0 && (
                <div className={styles.section}>
                  <span className={styles.label}>My Sticker Book</span>
                  <div className={styles.stickerGrid}>
                    {customStickers.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        className={styles.stickerTile}
                        onClick={() => {
                          onAddStickerOverlay(st.url);
                          onClose();
                        }}
                      >
                        <img src={resolveStickerBookSrc(st)} alt={st.label} className={styles.stickerImg} />
                        <span className={styles.stickerLabel}>{st.label}</span>
                      </button>
                    ))}
                    {airdrops.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        className={styles.stickerTile}
                        onClick={() => {
                          onAddStickerOverlay(d.artworkId);
                          onClose();
                        }}
                      >
                        <img src={resolveMobileStickerSrc(d.artworkId)} alt={d.label} className={styles.stickerImg} />
                        <span className={styles.stickerLabel}>{d.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className={styles.section}>
                <span className={styles.label}>Sticker Classics</span>
                <div className={styles.stickerGrid}>
                  {STARTER_STICKERS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      className={styles.stickerTile}
                      onClick={() => {
                        onAddStickerOverlay(st.id);
                        onClose();
                      }}
                    >
                      <img src={getStickerArtworkUrl(st.id) || ''} alt={st.label} className={styles.stickerImg} />
                      <span className={styles.stickerLabel}>{st.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'pin' && (
            <div className={styles.pinList}>
              {unpinnedItems.length === 0 ? (
                <div className={styles.createSub}>All your desktop items are already on your mobile board!</div>
              ) : (
                unpinnedItems.map((it) => (
                  <div key={it.id} className={styles.pinRow}>
                    <span className={styles.pinName}>
                      {it.name} ({it.type})
                    </span>
                    <button
                      type="button"
                      className={styles.pinBtn}
                      onClick={() => {
                        onPinExistingItem(it);
                        onClose();
                      }}
                    >
                      + Pin
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
