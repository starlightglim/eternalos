/**
 * Guestbook Widget - Visitor & owner signature book
 *
 * Features:
 * - Automatically signs with your `@username` when logged in (no name field needed)
 * - Anonymous visitors can still enter a display name (or click to sign in)
 * - Clickable `@username` handles link straight to their desktop (`/@username`)
 * - Owners can post notes/replies, delete individual entries, or clear all
 * - Theme-derived styling via `color-mix()` so it adapts cleanly to every desktop theme
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import type { GuestbookConfig, GuestbookEntry } from '../../types';
import { useAuthStore } from '../../stores/authStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { useAlertStore } from '../../stores/alertStore';
import { postGuestbookEntry } from '../../services/api';
import { RichTextWithEmbeds } from '../ui/RichTextWithEmbeds';
import styles from './Guestbook.module.css';

interface GuestbookProps {
  itemId: string;
  ownerUid: string;
  config?: GuestbookConfig;
  isOwner: boolean;
  onConfigUpdate?: (config: GuestbookConfig) => void;
}

const AVATAR_HUES = [215, 335, 160, 275, 25, 190, 45, 305];

function avatarHueFor(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_HUES[hash % AVATAR_HUES.length];
}

function initialsOf(name: string): string {
  const clean = name.trim().replace(/^@/, '');
  if (!clean) return '?';
  const parts = clean.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function parseHandle(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed.startsWith('@')) return null;
  const handle = trimmed.slice(1);
  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(handle)) return null;
  return handle;
}

function formatRelativeDate(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: new Date(timestamp).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

function formatFullDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function decodeLegacyEntities(text: string): string {
  if (!text.includes('&')) return text;
  return text
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function Guestbook({ itemId, ownerUid, config, isOwner, onConfigUpdate }: GuestbookProps) {
  const updateItem = useDesktopStore((state) => state.updateItem);
  const authUser = useAuthStore((state) => state.user);
  const signedInHandle = authUser?.username ? `@${authUser.username}` : null;

  // Use local state for entries so submissions appear immediately
  const [localEntries, setLocalEntries] = useState<GuestbookEntry[]>(config?.entries || []);

  // Sync local state when config changes (e.g., owner clears or undoes)
  useEffect(() => {
    setLocalEntries(config?.entries || []);
  }, [config?.entries]);

  const entries = localEntries;

  const [guestName, setGuestName] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const successTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (successTimerRef.current) window.clearTimeout(successTimerRef.current);
    };
  }, []);

  const effectiveName = signedInHandle ?? guestName.trim();

  const submitEntry = useCallback(async () => {
    setError(null);
    setSuccess(false);

    const trimmedName = effectiveName.trim();
    const trimmedMessage = message.trim();

    if (!trimmedName || !trimmedMessage) {
      setError(signedInHandle ? 'Please write a message first.' : 'Please enter both your name and a message.');
      return;
    }

    if (trimmedName.length > 50) {
      setError('Name must be 50 characters or less.');
      return;
    }

    if (trimmedMessage.length > 500) {
      setError('Message must be 500 characters or less.');
      return;
    }

    setIsSubmitting(true);

    try {
      if (isOwner) {
        // Owner signs/replies directly via item update (no 1/hr visitor rate limit)
        const nextEntry: GuestbookEntry = {
          name: trimmedName,
          message: trimmedMessage,
          timestamp: Date.now(),
        };
        const nextEntries = [...entries, nextEntry].slice(-100);
        const ok = await updateItem(itemId, { widgetConfig: { entries: nextEntries } });
        if (ok) {
          setLocalEntries(nextEntries);
          onConfigUpdate?.({ entries: nextEntries });
          setMessage('');
          setSuccess(true);
          if (successTimerRef.current) window.clearTimeout(successTimerRef.current);
          successTimerRef.current = window.setTimeout(() => setSuccess(false), 2600);
        } else {
          setError('Could not save your note. Please try again.');
        }
        return;
      }

      const result = await postGuestbookEntry(ownerUid, itemId, {
        name: trimmedName,
        message: trimmedMessage,
      });

      if (result.success) {
        if (!signedInHandle) setGuestName('');
        setMessage('');
        setSuccess(true);
        if (successTimerRef.current) window.clearTimeout(successTimerRef.current);
        successTimerRef.current = window.setTimeout(() => setSuccess(false), 3000);

        if (result.entries) {
          setLocalEntries(result.entries);
          onConfigUpdate?.({ entries: result.entries });
        }
      } else {
        setError(result.error || 'Failed to submit entry.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to submit entry.');
    } finally {
      setIsSubmitting(false);
    }
  }, [effectiveName, message, signedInHandle, isOwner, entries, updateItem, itemId, onConfigUpdate, ownerUid]);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      void submitEntry();
    },
    [submitEntry]
  );

  const handleDeleteEntry = useCallback(
    (originalIndex: number) => {
      const nextEntries = entries.filter((_, idx) => idx !== originalIndex);
      setLocalEntries(nextEntries);
      void updateItem(itemId, { widgetConfig: { entries: nextEntries } });
      onConfigUpdate?.({ entries: nextEntries });
    },
    [entries, itemId, updateItem, onConfigUpdate]
  );

  const clearGuestbook = useCallback(() => {
    useAlertStore.getState().showConfirm(
      'Are you sure you want to clear all guestbook entries? This cannot be undone.',
      () => {
        setLocalEntries([]);
        void updateItem(itemId, { widgetConfig: { entries: [] } });
        onConfigUpdate?.({ entries: [] });
      },
      undefined,
      'Clear Guestbook'
    );
  }, [itemId, updateItem, onConfigUpdate]);

  return (
    <div className={styles.guestbook} data-no-drag="true" data-theme-immune="true">
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <span className={styles.headerIcon} aria-hidden="true">✎</span>
          <div className={styles.headerText}>
            <span className={styles.title}>Guestbook</span>
            <span className={styles.subtitle}>
              {entries.length === 0
                ? 'Leave a note on this desktop'
                : `${entries.length} ${entries.length === 1 ? 'signature' : 'signatures'}`}
            </span>
          </div>
        </div>
        <div className={styles.headerRight}>
          {isOwner && entries.length > 0 && (
            <button type="button" className={styles.clearButton} onClick={clearGuestbook}>
              Clear all
            </button>
          )}
        </div>
      </header>

      {/* Entries feed */}
      <div className={styles.entries}>
        {entries.length === 0 ? (
          <div className={styles.empty}>
            <div className={styles.emptyIcon} aria-hidden="true">✦</div>
            <div className={styles.emptyTitle}>No signatures yet</div>
            <div className={styles.emptyHint}>
              {isOwner
                ? 'Share your desktop so visitors can sign your guestbook — or leave a welcome note below!'
                : 'Be the first to leave a note on this desktop.'}
            </div>
          </div>
        ) : (
          entries
            .map((entry, originalIndex) => ({ entry, originalIndex }))
            .reverse()
            .map(({ entry, originalIndex }) => {
              const handle = parseHandle(entry.name);
              const hue = avatarHueFor(entry.name);
              const isSelfEntry = Boolean(signedInHandle && entry.name.toLowerCase() === signedInHandle.toLowerCase());
              return (
                <article key={`${entry.timestamp}-${originalIndex}`} className={styles.entry}>
                  <div
                    className={styles.avatar}
                    style={{
                      backgroundColor: `hsla(${hue}, 65%, 52%, 0.18)`,
                      color: `hsl(${hue}, 58%, 42%)`,
                      borderColor: `hsla(${hue}, 65%, 52%, 0.32)`,
                    }}
                    aria-hidden="true"
                  >
                    {initialsOf(entry.name)}
                  </div>
                  <div className={styles.entryBody}>
                    <div className={styles.entryHeader}>
                      <div className={styles.entryAuthorRow}>
                        {handle ? (
                          <a
                            href={`/@${encodeURIComponent(handle)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.entryHandle}
                          >
                            @{handle}
                          </a>
                        ) : (
                          <span className={styles.entryName}>{entry.name}</span>
                        )}
                        {isOwner && isSelfEntry && (
                          <span className={styles.ownerBadge}>Owner</span>
                        )}
                      </div>
                      <div className={styles.entryMetaRight}>
                        <time
                          className={styles.entryDate}
                          title={formatFullDate(entry.timestamp)}
                        >
                          {formatRelativeDate(entry.timestamp)}
                        </time>
                        {isOwner && (
                          <button
                            type="button"
                            className={styles.deleteEntryBtn}
                            onClick={() => handleDeleteEntry(originalIndex)}
                            title="Remove entry"
                            aria-label={`Remove entry from ${entry.name}`}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                    <div className={styles.entryMessage}>
                      <RichTextWithEmbeds
                        text={decodeLegacyEntities(entry.message)}
                        enableWebPreviews={Boolean(authUser)}
                      />
                    </div>
                  </div>
                </article>
              );
            })
        )}
      </div>

      {/* Composer */}
      <form className={styles.form} onSubmit={handleSubmit}>
        {signedInHandle ? (
          <div className={styles.identityBar}>
            <span
              className={styles.identityAvatar}
              style={{
                backgroundColor: `hsla(${avatarHueFor(signedInHandle)}, 65%, 52%, 0.18)`,
                color: `hsl(${avatarHueFor(signedInHandle)}, 58%, 42%)`,
              }}
              aria-hidden="true"
            >
              {initialsOf(signedInHandle)}
            </span>
            <span className={styles.identityText}>
              Signing as <strong>{signedInHandle}</strong>
            </span>
          </div>
        ) : (
          <div className={styles.guestIdentityRow}>
            <input
              type="text"
              className={styles.nameInput}
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Your name..."
              maxLength={50}
              disabled={isSubmitting}
              aria-label="Your name"
            />
            <Link to="/login" className={styles.signInHint} title="Sign in to post with your @username">
              Sign in
            </Link>
          </div>
        )}

        <div className={styles.messageWrap}>
          <textarea
            className={styles.textarea}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                void submitEntry();
              }
            }}
            placeholder={isOwner ? 'Leave a note or reply...' : 'Write a nice note...'}
            maxLength={500}
            rows={2}
            disabled={isSubmitting}
            aria-label="Guestbook message"
          />
        </div>

        {error && <div className={styles.error} role="alert">{error}</div>}
        {success && <div className={styles.success} role="status">✓ Signed the guestbook!</div>}

        <div className={styles.formFooter}>
          <span className={styles.charCount}>{message.length}/500</span>
          <button
            type="submit"
            className={styles.submitButton}
            disabled={isSubmitting || !effectiveName || !message.trim()}
          >
            {isSubmitting ? 'Signing…' : isOwner ? 'Post Note' : 'Sign Guestbook ✦'}
          </button>
        </div>
      </form>
    </div>
  );
}
