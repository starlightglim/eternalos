/**
 * MobileFolderSheet — Rethought mobile folder experience.
 *
 * Opens a folder as a tactile slide-up album/collection sheet instead of
 * replacing the entire home page with file-tree breadcrumbs. Photo-heavy folders
 * automatically render as a crisp visual gallery (tap to swipe in MobileLightbox),
 * while mixed folders display rich readable cards.
 */

import { useMemo, useRef, useState } from 'react';
import type { DesktopItem, MobileBlockStyle } from '../../types';
import { getFileUrl } from '../../services/api';
import {
  AudioFileIcon,
  FolderIcon,
  LinkIcon,
  PDFFileIcon,
  TextFileIcon,
  VideoFileIcon,
  WidgetIcon,
} from '../icons/PixelIcons';
import styles from './MobileFolderSheet.module.css';

interface MobileFolderSheetProps {
  rootFolder: DesktopItem;
  allItems: DesktopItem[];
  themeStyle: MobileBlockStyle;
  isVisitorMode: boolean;
  onClose: () => void;
  onOpenItem: (item: DesktopItem, folderImages?: DesktopItem[], imageIdx?: number) => void;
  onUploadPhotoToFolder?: (folderId: string, file: File) => Promise<void>;
}

export function MobileFolderSheet({
  rootFolder,
  allItems,
  themeStyle,
  isVisitorMode,
  onClose,
  onOpenItem,
  onUploadPhotoToFolder,
}: MobileFolderSheetProps) {
  const [stack, setStack] = useState<DesktopItem[]>([rootFolder]);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const currentFolder = stack[stack.length - 1] ?? rootFolder;

  const children = useMemo(() => {
    return allItems
      .filter(
        (it) =>
          it.parentId === currentFolder.id &&
          !it.isTrashed &&
          it.type !== 'sticker' &&
          (!isVisitorMode || it.isPublic)
      )
      .sort((a, b) => {
        if (a.type === 'folder' && b.type !== 'folder') return -1;
        if (a.type !== 'folder' && b.type === 'folder') return 1;
        return a.name.localeCompare(b.name);
      });
  }, [allItems, currentFolder.id, isVisitorMode]);

  const folderImages = useMemo(
    () => children.filter((c) => c.type === 'image' && Boolean(c.r2Key)),
    [children]
  );

  const folderMediaCount = useMemo(
    () => children.filter((c) => (c.type === 'image' || c.type === 'video') && Boolean(c.r2Key)).length,
    [children]
  );

  const isGalleryMode =
    children.length > 0 && folderMediaCount / children.length >= 0.5;

  const handleBack = () => {
    if (stack.length > 1) {
      setStack((prev) => prev.slice(0, -1));
    } else {
      onClose();
    }
  };

  const handleTap = (item: DesktopItem) => {
    if (item.type === 'folder') {
      setStack((prev) => [...prev, item]);
      return;
    }
    if (item.type === 'image' && item.r2Key) {
      const idx = folderImages.findIndex((img) => img.id === item.id);
      onOpenItem(item, folderImages, Math.max(0, idx));
      return;
    }
    onOpenItem(item);
  };

  const handleUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadPhotoToFolder) return;
    setUploading(true);
    try {
      await onUploadPhotoToFolder(currentFolder.id, file);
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
        aria-label={currentFolder.name}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.handle} aria-hidden="true" />

        <header className={styles.header}>
          <button type="button" className={styles.backBtn} onClick={handleBack}>
            {stack.length > 1 ? '‹ Back' : '‹ Close'}
          </button>

          <div className={styles.titleBlock}>
            <span className={styles.title}>{currentFolder.name}</span>
            <span className={styles.subtitle}>
              {children.length} {children.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          {!isVisitorMode && onUploadPhotoToFolder ? (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,audio/*,video/*"
                className={styles.hiddenInput}
                onChange={handleUploadChange}
              />
              <button
                type="button"
                className={styles.addBtn}
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
              >
                {uploading ? '…' : '+ Add'}
              </button>
            </>
          ) : (
            <button type="button" className={styles.closeIconBtn} onClick={onClose} aria-label="Close">
              ×
            </button>
          )}
        </header>

        <div className={styles.scrollBody}>
          {children.length === 0 ? (
            <div className={styles.empty}>
              <FolderIcon size={36} />
              <strong>{currentFolder.name} is empty</strong>
              {!isVisitorMode && (
                <span>Tap + Add to drop photos, audio, or files into this folder.</span>
              )}
            </div>
          ) : isGalleryMode ? (
            <div className={styles.galleryGrid}>
              {children.map((item) => {
                if (item.type === 'image' && item.r2Key) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={styles.galleryTile}
                      onClick={() => handleTap(item)}
                      aria-label={item.name}
                    >
                      <img
                        src={getFileUrl(item.r2Key)}
                        alt={item.name}
                        className={styles.galleryImg}
                        loading="lazy"
                      />
                    </button>
                  );
                }
                if (item.type === 'video' && item.r2Key) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={styles.galleryTile}
                      onClick={() => handleTap(item)}
                      aria-label={item.name}
                    >
                      <video
                        src={`${getFileUrl(item.r2Key)}#t=0.1`}
                        className={styles.galleryImg}
                        muted
                        playsInline
                        preload="metadata"
                      />
                      <span className={styles.galleryVideoBadge} aria-hidden="true">
                        <svg width="10" height="10" viewBox="0 0 12 12" fill="currentColor">
                          <path d="M3 1.8v8.4L10.2 6 3 1.8Z" />
                        </svg>
                      </span>
                    </button>
                  );
                }
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.galleryOtherTile}
                    onClick={() => handleTap(item)}
                  >
                    {item.type === 'folder' ? <FolderIcon size={28} /> : <TextFileIcon size={26} />}
                    <span className={styles.galleryOtherName}>{item.name}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className={styles.cardList}>
              {children.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.richCard}
                  onClick={() => handleTap(item)}
                >
                  <div className={styles.cardThumb}>
                    {item.type === 'image' && item.r2Key ? (
                      <img
                        src={getFileUrl(item.r2Key)}
                        alt={item.name}
                        className={styles.cardThumbImg}
                        loading="lazy"
                      />
                    ) : item.type === 'video' && item.r2Key ? (
                      <video
                        src={`${getFileUrl(item.r2Key)}#t=0.1`}
                        className={styles.cardThumbImg}
                        muted
                        playsInline
                        preload="metadata"
                      />
                    ) : item.type === 'folder' ? (
                      <FolderIcon size={26} />
                    ) : item.type === 'audio' ? (
                      <AudioFileIcon size={24} />
                    ) : item.type === 'video' ? (
                      <VideoFileIcon size={24} />
                    ) : item.type === 'pdf' ? (
                      <PDFFileIcon size={24} />
                    ) : item.type === 'link' ? (
                      <LinkIcon size={24} />
                    ) : item.type === 'widget' ? (
                      <WidgetIcon size={24} />
                    ) : (
                      <TextFileIcon size={24} />
                    )}
                  </div>
                  <div className={styles.cardInfo}>
                    <div className={styles.cardTitle}>{item.name}</div>
                    <div className={styles.cardMeta}>
                      {item.type === 'text' && item.textContent
                        ? item.textContent.replace(/^#+\s*/gm, '').slice(0, 64)
                        : item.type === 'link' && item.url
                          ? item.url.replace(/^https?:\/\//, '')
                          : item.type.toUpperCase()}
                    </div>
                  </div>
                  <span className={styles.chevron} aria-hidden="true">›</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
