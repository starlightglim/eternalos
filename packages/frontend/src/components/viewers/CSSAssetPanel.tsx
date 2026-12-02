/**
 * CSSAssetPanel - Upload, drag-and-drop, and manage images for Custom CSS url()
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import {
  uploadCSSAsset,
  listCSSAssets,
  deleteCSSAsset,
  getCSSAssetUrl,
  type CSSAsset,
} from '../../services/api';
import styles from './CSSAssetPanel.module.css';

const MAX_ASSETS = 10;

interface CSSAssetPanelProps {
  onInsertUrl?: (url: string) => void;
}

export function CSSAssetPanel({ onInsertUrl }: CSSAssetPanelProps) {
  const [assets, setAssets] = useState<CSSAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadAssets = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await listCSSAssets();
      setAssets(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load assets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  const handleUpload = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please upload an image file (PNG, JPG, GIF, or WebP).');
      return;
    }
    try {
      setUploading(true);
      setUploadProgress(0);
      setError(null);

      const result = await uploadCSSAsset(file, (progress) => {
        setUploadProgress(progress);
      });

      setAssets((prev) => [...prev, result.asset]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  }, []);

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        void handleUpload(file);
      }
      e.target.value = '';
    },
    [handleUpload]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      if (uploading || assets.length >= MAX_ASSETS) return;
      const file = e.dataTransfer.files?.[0];
      if (file) {
        void handleUpload(file);
      }
    },
    [assets.length, handleUpload, uploading]
  );

  const handleDelete = useCallback(async (assetId: string) => {
    try {
      setError(null);
      await deleteCSSAsset(assetId);
      setAssets((prev) => prev.filter((a) => a.assetId !== assetId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete asset');
    }
  }, []);

  const handleCopyUrl = useCallback(async (asset: CSSAsset) => {
    try {
      await navigator.clipboard.writeText(`url('${asset.url}')`);
      setCopiedId(asset.assetId);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      setError('Clipboard access denied — use Insert instead.');
    }
  }, []);

  const handleInsertUrl = useCallback(
    (asset: CSSAsset) => {
      onInsertUrl?.(asset.url);
    },
    [onInsertUrl]
  );

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes}B`;
    return `${(bytes / 1024).toFixed(0)}KB`;
  };

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <span className={styles.panelTitle}>Hosted CSS Images</span>
        <span className={styles.assetCount}>
          {assets.length}/{MAX_ASSETS}
        </span>
      </div>

      <div
        className={`${styles.dropZone} ${isDragging ? styles.dropZoneActive : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          onChange={handleFileSelect}
          className={styles.fileInput}
        />
        <div className={styles.dropCopy}>
          Drop an image here for backgrounds, stickers, or cursors — or
        </div>
        <button
          type="button"
          className={styles.uploadButton}
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading || assets.length >= MAX_ASSETS}
        >
          {uploading ? `Uploading… ${uploadProgress}%` : 'Choose Image'}
        </button>
        {uploading && (
          <div className={styles.progressBar}>
            <div className={styles.progressFill} style={{ width: `${uploadProgress}%` }} />
          </div>
        )}
      </div>

      {error && (
        <div className={styles.error} role="alert">
          <span>⚠</span> {error}
        </div>
      )}

      <div className={styles.assetGrid}>
        {loading ? (
          <div className={styles.loadingText}>Loading assets…</div>
        ) : assets.length === 0 ? (
          <div className={styles.emptyText}>
            No uploaded images yet. Assets get a first-party <code>/api/css-assets/...</code> URL allowed in <code>url()</code>.
          </div>
        ) : (
          assets.map((asset) => (
            <div key={asset.assetId} className={styles.assetItem}>
              <img
                src={getCSSAssetUrl(asset.url)}
                alt={asset.filename}
                className={styles.assetThumbnail}
              />
              <div className={styles.assetInfo}>
                <span className={styles.assetName} title={asset.filename}>
                  {asset.filename}
                </span>
                <span className={styles.assetSize}>{formatSize(asset.size)}</span>
              </div>
              <div className={styles.assetActions}>
                {onInsertUrl && (
                  <button
                    type="button"
                    className={styles.insertButton}
                    onClick={() => handleInsertUrl(asset)}
                    title="Insert url() at cursor"
                  >
                    Insert
                  </button>
                )}
                <button
                  type="button"
                  className={styles.copyButton}
                  onClick={() => void handleCopyUrl(asset)}
                  title="Copy url() to clipboard"
                >
                  {copiedId === asset.assetId ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  className={styles.deleteButton}
                  onClick={() => void handleDelete(asset.assetId)}
                  aria-label={`Delete ${asset.filename}`}
                  title="Delete asset"
                >
                  ✕
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
