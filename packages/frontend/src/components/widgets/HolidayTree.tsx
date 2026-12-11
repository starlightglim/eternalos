/**
 * HolidayTree Widget — Decorate-My-Tree style secret trinket tree!
 *
 * Friends & visitors hang cute trinkets with secret messages onto your tree.
 * Secret messages stay sealed server-side until New Year's Day (Jan 1st),
 * when every trinket unlocks to read!
 */

import { useState, useCallback, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import type {
  HolidayTreeConfig,
  HolidayTreeOrnament,
  HolidayTreeStyle,
  HolidayTrinketKind,
} from '../../types';
import { useAuthStore } from '../../stores/authStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { defaultNextNewYearMs, hangHolidayTrinket, HOLIDAY_TRINKETS } from '../../services/holidayTree';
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
  { id: 'classic', label: 'Classic', swatch: '#1e6b3a' },
  { id: 'snowy', label: 'Snowy', swatch: '#3d7c89' },
  { id: 'pink', label: 'Sakura', swatch: '#e57ca8' },
  { id: 'midnight', label: 'Aurora', swatch: '#2e3a8c' },
];

function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return 'Unlocked!';
  const totalSec = Math.floor(msRemaining / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return `${days}d ${hrs}h ${mins}m`;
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

export function HolidayTree({ itemId, ownerUid, config, isOwner, onConfigUpdate }: HolidayTreeProps) {
  const updateItem = useDesktopStore((s) => s.updateItem);
  const authUser = useAuthStore((s) => s.user);
  const signedInHandle = authUser?.username ? `@${authUser.username}` : null;

  const treeStyle: HolidayTreeStyle = config?.treeStyle || 'classic';
  const unlockAt = useMemo(
    () => (typeof config?.unlockAt === 'number' && Number.isFinite(config.unlockAt) ? config.unlockAt : defaultNextNewYearMs()),
    [config?.unlockAt]
  );

  const [localOrnaments, setLocalOrnaments] = useState<HolidayTreeOrnament[]>(config?.ornaments || []);
  useEffect(() => {
    setLocalOrnaments(config?.ornaments || []);
  }, [config?.ornaments]);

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
  const [guestAuthor, setGuestAuthor] = useState('');
  const [message, setMessage] = useState('');
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const effectiveAuthor = signedInHandle ?? guestAuthor.trim();

  const handleStyleChange = useCallback(
    (nextStyle: HolidayTreeStyle) => {
      if (!isOwner) return;
      const nextConfig: HolidayTreeConfig = {
        treeStyle: nextStyle,
        unlockAt,
        ornaments: localOrnaments,
      };
      void updateItem(itemId, { widgetConfig: nextConfig });
      onConfigUpdate?.(nextConfig);
    },
    [isOwner, unlockAt, localOrnaments, updateItem, itemId, onConfigUpdate]
  );

  const handleRemoveOrnament = useCallback(
    (ornamentId: string) => {
      if (!isOwner) return;
      const nextOrnaments = localOrnaments.filter((o) => o.id !== ornamentId);
      setLocalOrnaments(nextOrnaments);
      setSelectedOrnament(null);
      const nextConfig: HolidayTreeConfig = {
        treeStyle,
        unlockAt,
        ornaments: nextOrnaments,
      };
      void updateItem(itemId, { widgetConfig: nextConfig });
      onConfigUpdate?.(nextConfig);
    },
    [isOwner, localOrnaments, treeStyle, unlockAt, updateItem, itemId, onConfigUpdate]
  );

  const handleTreeStageClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest('button')) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const x = Math.max(18, Math.min(82, Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100)));
      const y = Math.max(20, Math.min(80, Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * 100)));
      setSpot({ x, y });
      setError(null);
      setShowComposer(true);
    },
    []
  );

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
          // Owner can hang a trinket directly via item update
          const idx = localOrnaments.length;
          const row = (idx % 6) / 6;
          const halfSpread = 6 + row * 26;
          const wave = ((idx * 37) % 100) / 100;
          const newOrnament: HolidayTreeOrnament = {
            id: `orn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            author: author.slice(0, 40),
            trinket,
            message: msg.slice(0, 300),
            x: spot?.x ?? Math.round(50 - halfSpread + wave * halfSpread * 2),
            y: spot?.y ?? Math.round(24 + row * 52),
            createdAt: Date.now(),
          };
          const nextOrnaments = [...localOrnaments, newOrnament].slice(-80);
          const nextConfig: HolidayTreeConfig = {
            treeStyle,
            unlockAt,
            ornaments: nextOrnaments,
          };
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
            setMessage('');
            setSpot(null);
            setShowComposer(false);
            setToast('✨ Trinket hung on your tree!');
            window.setTimeout(() => setToast(null), 2600);
          } else {
            setError('Could not save your trinket. Try again.');
          }
          return;
        }

        const res = await hangHolidayTrinket(ownerUid, itemId, {
          author,
          trinket,
          message: msg,
          ...(spot ? { x: spot.x, y: spot.y } : {}),
        });
        if (res.success) {
          if (res.ornaments) {
            setLocalOrnaments(res.ornaments);
            onConfigUpdate?.({ treeStyle, unlockAt, ornaments: res.ornaments });
          }
          if (!signedInHandle) setGuestAuthor('');
          setMessage('');
          setSpot(null);
          setShowComposer(false);
          setToast('✨ Secret trinket hung! Unlocks Jan 1st');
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
      spot,
      treeStyle,
      unlockAt,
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
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <span className={styles.countdownBadge} title={`Unlocks ${formatUnlockLabel(unlockAt)}`}>
            {isUnlocked ? '✨ Unlocked!' : `🔒 Jan 1 · ${countdown}`}
          </span>
          <span className={styles.countText}>
            {localOrnaments.length} {localOrnaments.length === 1 ? 'trinket' : 'trinkets'}
          </span>
        </div>

        {isOwner && (
          <div className={styles.styleSwatches} role="group" aria-label="Tree style">
            {TREE_STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`${styles.swatchBtn} ${treeStyle === s.id ? styles.swatchBtnActive : ''}`}
                style={{ backgroundColor: s.swatch }}
                title={`${s.label} tree`}
                aria-label={`${s.label} tree`}
                onClick={() => handleStyleChange(s.id)}
              />
            ))}
          </div>
        )}
      </header>

      {/* Interactive Tree Scene */}
      <div
        className={styles.scene}
        onClick={handleTreeStageClick}
        title="Click anywhere on the tree to hang a secret trinket!"
      >
        {/* Falling snow particles */}
        <div className={styles.snowLayer} aria-hidden="true">
          <span className={styles.flake} style={{ left: '12%', animationDelay: '0s' }} />
          <span className={styles.flake} style={{ left: '28%', animationDelay: '1.4s' }} />
          <span className={styles.flake} style={{ left: '46%', animationDelay: '0.6s' }} />
          <span className={styles.flake} style={{ left: '65%', animationDelay: '2.1s' }} />
          <span className={styles.flake} style={{ left: '84%', animationDelay: '0.9s' }} />
          <span className={styles.flake} style={{ left: '92%', animationDelay: '1.8s' }} />
        </div>

        {/* Layered Christmas Tree SVG */}
        <svg className={styles.treeSvg} viewBox="0 0 240 270" aria-hidden="true">
          {/* Snowy ground hill */}
          <ellipse cx="120" cy="260" rx="115" ry="26" fill="rgba(241, 245, 249, 0.92)" />
          {/* Trunk */}
          <rect x="104" y="216" width="32" height="36" rx="4" fill="#6b3e26" stroke="#3e2212" strokeWidth="2" />
          {/* Bottom tier */}
          <path d="M120 120 L214 224 Q120 236 26 224 Z" className={styles.tierDark} />
          {/* Middle tier */}
          <path d="M120 74 L194 166 Q120 176 46 166 Z" className={styles.tierMid} />
          {/* Top tier */}
          <path d="M120 34 L172 114 Q120 122 68 114 Z" className={styles.tierLight} />

          {/* Twinkling fairy light garlands */}
          <path d="M78 106 Q120 124 162 106" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
          <path d="M56 158 Q120 180 184 158" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
          <path d="M38 214 Q120 238 202 214" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />

          <circle cx="92" cy="113" r="3" className={`${styles.lightDot} ${styles.light1}`} />
          <circle cx="120" cy="117" r="3" className={`${styles.lightDot} ${styles.light2}`} />
          <circle cx="148" cy="113" r="3" className={`${styles.lightDot} ${styles.light3}`} />
          <circle cx="78" cy="166" r="3" className={`${styles.lightDot} ${styles.light2}`} />
          <circle cx="110" cy="172" r="3" className={`${styles.lightDot} ${styles.light3}`} />
          <circle cx="142" cy="171" r="3" className={`${styles.lightDot} ${styles.light1}`} />
          <circle cx="168" cy="164" r="3" className={`${styles.lightDot} ${styles.light2}`} />
          <circle cx="62" cy="221" r="3" className={`${styles.lightDot} ${styles.light3}`} />
          <circle cx="98" cy="227" r="3" className={`${styles.lightDot} ${styles.light1}`} />
          <circle cx="138" cy="227" r="3" className={`${styles.lightDot} ${styles.light2}`} />
          <circle cx="176" cy="221" r="3" className={`${styles.lightDot} ${styles.light3}`} />

          {/* Glowing Star Topper */}
          <path
            d="M120 8 l4.5 9.6 10.5 1.2 -7.7 7.2 2 10.4 -9.3-5.2 -9.3 5.2 2-10.4 -7.7-7.2 10.5-1.2 Z"
            fill="#ffe066"
            stroke="#b45309"
            strokeWidth="1.6"
            strokeLinejoin="round"
            className={styles.topperStar}
          />
        </svg>

        {/* Hanging Ornaments */}
        {localOrnaments.map((orn, idx) => (
          <button
            key={orn.id}
            type="button"
            className={styles.ornamentBtn}
            style={{
              left: `${orn.x}%`,
              top: `${orn.y}%`,
              animationDelay: `${(idx % 5) * 0.35}s`,
            }}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedOrnament(orn);
            }}
            title={`From ${orn.author} — click to ${isUnlocked ? 'read' : 'inspect'}`}
            aria-label={`Trinket from ${orn.author}`}
          >
            <HolidayTrinketSvg kind={orn.trinket} size={30} />
            <span className={styles.ornamentTag}>{orn.author}</span>
          </button>
        ))}

        {localOrnaments.length === 0 && !showComposer && (
          <div className={styles.emptyHint}>
            Tap the tree to hang the first secret trinket!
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
                  <HolidayTrinketSvg kind={selectedOrnament.trinket} size={26} />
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
                    Come back on New Year&apos;s Day ({countdown}) to open this secret message!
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
                {HOLIDAY_TRINKETS.map((t) => (
                  <button
                    key={t.kind}
                    type="button"
                    role="radio"
                    aria-checked={trinket === t.kind}
                    className={`${styles.trinketChoice} ${trinket === t.kind ? styles.trinketChoiceActive : ''}`}
                    onClick={() => setTrinket(t.kind)}
                    title={t.label}
                  >
                    <HolidayTrinketSvg kind={t.kind} size={24} />
                  </button>
                ))}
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
                placeholder="Write a secret message (stays locked until Jan 1st)..."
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
      </div>

      {/* Bottom CTA Bar */}
      <footer className={styles.footer}>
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
