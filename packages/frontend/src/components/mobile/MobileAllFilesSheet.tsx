/**
 * MobileAllFilesSheet — Secondary full-directory drawer so every desktop file &
 * folder remains searchable, uploadable, toggleable (Public/Private), and pinnable
 * onto the Mobile Home Board without cluttering the main board.
 */

import { useMemo, useRef, useState } from 'react';
import type { DesktopItem, MobileBlockStyle } from '../../types';
import { getFileUrl } from '../../services/api';
import {
  AudioFileIcon,
  FolderIcon,
  ImageFileIcon,
  LinkIcon,
  PDFFileIcon,
  TextFileIcon,
  VideoFileIcon,
  WidgetIcon,
} from '../icons/PixelIcons';
import styles from './MobileAllFilesSheet.module.css';

interface MobileAllFilesSheetProps {
  items: DesktopItem[];
  pinnedItemIds: ReadonlySet<string>;
  themeStyle: MobileBlockStyle;
  isVisitorMode: boolean;
  onClose: () => void;
  onOpenItem: (item: DesktopItem) => void;
  onTogglePin?: (item: DesktopItem) => void;
  onTogglePublic?: (item: DesktopItem) => void;
  onUploadFile?: (file: File) => Promise<void>;
}

export function MobileAllFilesSheet({
  items,
  pinnedItemIds,
  themeStyle,
  isVisitorMode,
  onClose,
  onOpenItem,
  onTogglePin,
  onTogglePublic,
  onUploadFile,
}: MobileAllFilesSheetProps) {
  const [query, setQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter(
        (it) =>
          !it.isTrashed &&
          it.type !== 'sticker' &&
          (!isVisitorMode || it.isPublic) &&
          (!q || it.name.toLowerCase().includes(q) || it.type.toLowerCase().includes(q))
      )
      .sort((a, b) => {
        if (a.type === 'folder' && b.type !== 'folder') return -1;
        if (a.type !== 'folder' && b.type === 'folder') return 1;
        return a.name.localeCompare(b.name);
      });
  }, [items, isVisitorMode, query]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadFile) return;
    setUploading(true);
    try {
      await onUploadFile(file);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={styles.backdrop} onClick={onClose} data-theme-immune="true">
      <div
        className={`${styles.sheet} ${styles[`style_${themeStyle}`]}`}
        role="dialog"
        aria-modal="true"
        aria-label="All Files"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.handle} aria-hidden="true" />
        <header className={styles.header}>
          <span className={styles.title}>All Files ({visible.length})</span>
          <div className={styles.headerActions}>
            {!isVisitorMode && onUploadFile && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*,audio/*,video/*,.pdf,.txt,.md"
                  className={styles.hiddenInput}
                  onChange={handleFile}
                />
                <button
                  type="button"
                  className={styles.uploadBtn}
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                >
                  {uploading ? 'Uploading…' : '+ Upload'}
                </button>
              </>
            )}
            <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">
              ×
            </button>
          </div>
        </header>

        <div className={styles.searchWrap}>
          <input
            type="search"
            className={styles.searchInput}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search files, folders, widgets…"
            aria-label="Search files"
          />
        </div>

        <div className={styles.list}>
          {visible.length === 0 ? (
            <div className={styles.empty}>No files match your search.</div>
          ) : (
            visible.map((item) => {
              const pinned = pinnedItemIds.has(item.id);
              return (
                <div key={item.id} className={styles.row}>
                  <button
                    type="button"
                    className={styles.rowMain}
                    onClick={() => {
                      onClose();
                      onOpenItem(item);
                    }}
                  >
                    <div className={styles.thumb}>
                      {item.type === 'image' && item.r2Key ? (
                        <img src={getFileUrl(item.r2Key)} alt="" className={styles.thumbImg} loading="lazy" />
                      ) : item.type === 'video' && item.r2Key ? (
                        <video
                          src={`${getFileUrl(item.r2Key)}#t=0.1`}
                          className={styles.thumbImg}
                          muted
                          playsInline
                          preload="metadata"
                        />
                      ) : item.type === 'folder' ? (
                        <FolderIcon size={22} />
                      ) : item.type === 'audio' ? (
                        <AudioFileIcon size={20} />
                      ) : item.type === 'video' ? (
                        <VideoFileIcon size={20} />
                      ) : item.type === 'pdf' ? (
                        <PDFFileIcon size={20} />
                      ) : item.type === 'link' ? (
                        <LinkIcon size={20} />
                      ) : item.type === 'widget' ? (
                        <WidgetIcon size={20} />
                      ) : item.type === 'image' ? (
                        <ImageFileIcon size={20} />
                      ) : (
                        <TextFileIcon size={20} />
                      )}
                    </div>
                    <div className={styles.info}>
                      <span className={styles.name}>{item.name}</span>
                      <span className={styles.meta}>
                        {item.type.toUpperCase()}
                        {!isVisitorMode ? (item.isPublic ? ' · Public' : ' · Private') : ''}
                      </span>
                    </div>
                  </button>

                  {!isVisitorMode && (
                    <div className={styles.rowActions}>
                      {onTogglePublic && (
                        <button
                          type="button"
                          className={`${styles.chipBtn} ${item.isPublic ? styles.chipPublic : ''}`}
                          onClick={() => onTogglePublic(item)}
                          title={item.isPublic ? 'Make private' : 'Make public on /@username'}
                        >
                          {item.isPublic ? 'Public' : 'Private'}
                        </button>
                      )}
                      {onTogglePin && (
                        <button
                          type="button"
                          className={`${styles.chipBtn} ${pinned ? styles.chipPinned : ''}`}
                          onClick={() => onTogglePin(item)}
                        >
                          {pinned ? 'On Board ✓' : '+ Board'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
