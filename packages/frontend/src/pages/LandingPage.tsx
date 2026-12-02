/**
 * LandingPage — Minimal, visual-first landing page for EternalOS.
 */

import {
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useId,
  type FormEvent,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { openExternalUrl } from '../utils/safeUrl';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { useWindowStore } from '../stores/windowStore';
import { useAuthStore } from '../stores/authStore';
import { useIsMobile } from '../hooks/useIsMobile';
import { EternalLogoMark } from '../components/menubar/EternalLogoMark';
import {
  DesktopIcon,
  FolderIcon,
  TextFileIcon,
  AudioFileIcon,
  WidgetIcon,
  TrashEmptyIcon,
} from '../components/icons';
import { WindowManager } from '../components/window';
import type { DesktopItem } from '../types';
import {
  STAGE_THEMES,
  INITIAL_GUESTBOOK_ENTRIES,
  PIXEL_PAD_PALETTE,
  INITIAL_PIXEL_GRID,
  FULLSCREEN_DEMO_ITEMS,
  type StageThemeId,
  type GuestbookSampleEntry,
} from './landingData';
import styles from './LandingPage.module.css';

const GRID_CELL_SIZE = 80;

function formatClock(date: Date): string {
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function sanitizeHandle(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
}

export function LandingPage() {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const user = useAuthStore((state) => state.user);
  const { openWindow, closeWindow } = useWindowStore();

  const [clockLabel, setClockLabel] = useState(() => formatClock(new Date()));
  useEffect(() => {
    const id = window.setInterval(() => {
      setClockLabel(formatClock(new Date()));
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  useDocumentMeta({
    title: 'EternalOS — Your desktop on the web',
    description:
      'Files, stickers, themes, and widgets on a customizable browser desktop — shareable at /@you.',
    ogTitle: 'EternalOS — Your desktop on the web',
    ogDescription:
      'Files, stickers, themes, and widgets on a customizable browser desktop — shareable at /@you.',
    ogType: 'website',
    twitterCard: 'summary_large_image',
  });

  const handleInputId = useId();
  const guestbookInputId = useId();
  const sandboxTitleId = useId();
  const [claimedHandle, setClaimedHandle] = useState('');
  const [liveStatus, setLiveStatus] = useState('');

  const handleClaimSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const clean = sanitizeHandle(claimedHandle);
      navigate(clean ? `/signup?username=${encodeURIComponent(clean)}` : '/signup');
    },
    [claimedHandle, navigate]
  );

  // Interactive Stage state
  const [stageTheme, setStageTheme] = useState<StageThemeId>('frutigerAero');
  const [focusedWindow, setFocusedWindow] = useState<'guestbook' | 'pixel'>('guestbook');

  const [guestbookEntries, setGuestbookEntries] = useState<GuestbookSampleEntry[]>(
    INITIAL_GUESTBOOK_ENTRIES
  );
  const [guestNote, setGuestNote] = useState('');

  const handleSignGuestbook = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      const trimmed = guestNote.trim();
      if (!trimmed) return;
      setGuestbookEntries((prev) => [
        { id: `g-${Date.now()}`, name: '@visitor', message: trimmed, when: 'Now' },
        ...prev.slice(0, 2),
      ]);
      setGuestNote('');
      setLiveStatus('Added note to preview guestbook.');
    },
    [guestNote]
  );

  const [pixelGrid, setPixelGrid] = useState<number[][]>(() =>
    INITIAL_PIXEL_GRID.map((row) => [...row])
  );
  const [activeColorIdx, setActiveColorIdx] = useState<number>(3);

  const handlePaintPixel = useCallback(
    (rowIdx: number, colIdx: number) => {
      setPixelGrid((prev) =>
        prev.map((row, r) =>
          r === rowIdx ? row.map((cell, c) => (c === colIdx ? activeColorIdx : cell)) : row
        )
      );
    },
    [activeColorIdx]
  );

  const handleResetPixelGrid = useCallback(() => {
    setPixelGrid(INITIAL_PIXEL_GRID.map((row) => [...row]));
    setLiveStatus('Reset Pixel Pad.');
  }, []);

  const handleSelectTheme = useCallback((themeId: StageThemeId) => {
    setStageTheme(themeId);
    const match = STAGE_THEMES.find((t) => t.id === themeId);
    if (match) setLiveStatus(`Switched preview to ${match.name}.`);
  }, []);

  // Full-screen interactive sandbox using native modal <dialog>
  const sandboxDialogRef = useRef<HTMLDialogElement>(null);
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const [sandboxTheme, setSandboxTheme] = useState<StageThemeId>('frutigerAero');
  const [demoSelectedIds, setDemoSelectedIds] = useState<Set<string>>(new Set());

  const closeDemoWindows = useCallback(() => {
    useWindowStore
      .getState()
      .windows.filter((w) => w.id.startsWith('demo-'))
      .forEach((w) => closeWindow(w.id));
  }, [closeWindow]);

  useEffect(() => {
    const dialog = sandboxDialogRef.current;
    if (!dialog) return;
    if (sandboxOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      if (dialog.open) {
        dialog.close();
      }
      closeDemoWindows();
    }
  }, [sandboxOpen, closeDemoWindows]);

  useEffect(() => {
    return () => closeDemoWindows();
  }, [closeDemoWindows]);

  const handleOpenSandbox = useCallback(() => {
    setSandboxTheme(stageTheme);
    setSandboxOpen(true);
    openWindow({
      id: 'demo-text-demo-welcome',
      title: 'Read Me.txt',
      position: { x: isMobile ? 16 : 210, y: isMobile ? 20 : 48 },
      size: { width: isMobile ? 320 : 400, height: 260 },
      minimized: false,
      maximized: false,
      contentType: 'text',
      contentId: 'demo-welcome',
    });
  }, [isMobile, openWindow, stageTheme]);

  const handleCloseSandbox = useCallback(() => {
    const dialog = sandboxDialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
      if (dialog.open) dialog.close();
    }
    setSandboxOpen(false);
  }, []);

  const handleDemoIconSelect = useCallback((id: string) => {
    setDemoSelectedIds(new Set([id]));
  }, []);

  const handleDemoDesktopClick = useCallback((e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      setDemoSelectedIds(new Set());
    }
  }, []);

  const handleDemoIconDoubleClick = useCallback(
    (item: DesktopItem) => {
      const existing = useWindowStore.getState().windows.length;
      const offset = 28 * (existing % 6);

      if (item.type === 'folder') {
        openWindow({
          id: `demo-folder-${item.id}`,
          title: item.name,
          position: { x: 110 + offset, y: 70 + offset },
          size: { width: 340, height: 240 },
          minimized: false,
          maximized: false,
          contentType: 'folder',
          contentId: item.id,
        });
      } else if (item.type === 'text') {
        openWindow({
          id: `demo-text-${item.id}`,
          title: item.name,
          position: { x: 130 + offset, y: 60 + offset },
          size: { width: 380, height: 260 },
          minimized: false,
          maximized: false,
          contentType: 'text',
          contentId: item.id,
        });
      } else if (item.type === 'link' && item.url) {
        openExternalUrl(item.url);
      } else if (item.type === 'widget' && item.widgetType) {
        const sizes: Record<string, { width: number; height: number }> = {
          'sticky-note': { width: 220, height: 210 },
          guestbook: { width: 280, height: 340 },
          'pixel-canvas': { width: 290, height: 330 },
          'link-board': { width: 280, height: 230 },
        };
        openWindow({
          id: `demo-widget-${item.id}`,
          title: item.name,
          position: { x: 150 + offset, y: 90 + offset },
          size: sizes[item.widgetType] || { width: 260, height: 240 },
          minimized: false,
          maximized: false,
          contentType: 'widget',
          contentId: item.id,
        });
      }
    },
    [openWindow]
  );

  const rootDemoItems = useMemo(
    () => FULLSCREEN_DEMO_ITEMS.filter((item) => item.parentId === null),
    []
  );

  return (
    <div className={styles.pageShell}>
      <a href="#main-content" className={styles.skipLink}>
        Skip to content
      </a>

      <div className={styles.visuallyHidden} aria-live="polite" aria-atomic="true">
        {liveStatus}
      </div>

      {/* Minimal Top Bar */}
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <Link to="/" className={styles.brandLink}>
            <EternalLogoMark size={18} />
            <span className={styles.brandName}>EternalOS</span>
          </Link>

          <div className={styles.topBarActions}>
            {user ? (
              <Link to="/desktop" className={styles.topCtaButton}>
                Open desktop
              </Link>
            ) : (
              <>
                <Link to="/login" className={styles.topLoginLink}>
                  Log in
                </Link>
                <Link to="/signup" className={styles.topCtaButton}>
                  Create desktop
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className={styles.mainContent}>
        {/* Hero */}
        <section className={styles.heroSection}>
          <div className={styles.heroCopy}>
            <h1 id="main-content" tabIndex={-1} className={styles.heroHeadline}>
              Your desktop on the web.
            </h1>

            <p className={styles.heroSubhead}>
              Files, stickers, themes, and widgets — shareable at <code>/@you</code>.
            </p>

            <form className={styles.claimForm} onSubmit={handleClaimSubmit}>
              <label htmlFor={handleInputId} className={styles.visuallyHidden}>
                Choose your handle
              </label>
              <div className={styles.claimInputWrap}>
                <span className={styles.claimPrefix} aria-hidden="true">
                  eternalos.me/@
                </span>
                <input
                  id={handleInputId}
                  type="text"
                  name="username"
                  autoComplete="username"
                  value={claimedHandle}
                  onChange={(e) => setClaimedHandle(e.target.value)}
                  placeholder="you"
                  className={styles.claimInput}
                  maxLength={24}
                />
              </div>
              <button type="submit" className={styles.primaryButton}>
                Claim
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={handleOpenSandbox}
              >
                Live Demo
              </button>
            </form>
          </div>

          {/* Interactive Desktop Preview */}
          <div id="playground" className={styles.stageContainer}>
            <div className={styles.themePills} role="group" aria-label="Preview themes">
              {STAGE_THEMES.map((theme) => {
                const selected = stageTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    className={`${styles.themePill} ${selected ? styles.themePillActive : ''}`}
                    aria-pressed={selected}
                    onClick={() => handleSelectTheme(theme.id)}
                  >
                    <span
                      className={styles.themeSwatch}
                      style={{ backgroundColor: theme.swatch, borderColor: theme.accent }}
                      aria-hidden="true"
                    />
                    <span>{theme.name}</span>
                  </button>
                );
              })}
            </div>

            <div className={styles.desktopStage} data-stage-theme={stageTheme}>
              <div className={styles.stageMenuBar} aria-hidden="true">
                <div className={styles.stageMenuLeft}>
                  <span className={styles.stageMenuBrand}>EternalOS</span>
                  <span>File</span>
                  <span>Edit</span>
                  <span>View</span>
                  <span>Special</span>
                </div>
                <div className={styles.stageMenuRight}>
                  <span>/@sol</span>
                  <span>{clockLabel}</span>
                </div>
              </div>

              <div className={styles.stageCanvas}>
                <div className={styles.stageIconRail} aria-hidden="true">
                  <div className={styles.stageIcon}>
                    <FolderIcon size={30} />
                    <span>Photos</span>
                  </div>
                  <div className={styles.stageIcon}>
                    <TextFileIcon size={30} />
                    <span>Notes.md</span>
                  </div>
                  <div className={styles.stageIcon}>
                    <AudioFileIcon size={30} />
                    <span>Mix.mp3</span>
                  </div>
                  <div className={styles.stageIcon}>
                    <WidgetIcon size={30} />
                    <span>Guestbook</span>
                  </div>
                </div>

                <div className={styles.stageWindows}>
                  {/* Guestbook */}
                  <article
                    className={`${styles.osWindow} ${focusedWindow === 'guestbook' ? styles.osWindowFocused : ''}`}
                    onMouseDown={() => setFocusedWindow('guestbook')}
                  >
                    <div className={styles.osTitleBar}>
                      <span className={styles.osWinDot} aria-hidden="true" />
                      <span className={styles.osTitleText}>Guestbook</span>
                      <span className={styles.osTitleBadge}>{guestbookEntries.length}</span>
                    </div>
                    <div className={styles.osWindowBody}>
                      <ul className={styles.guestbookList}>
                        {guestbookEntries.map((entry) => (
                          <li key={entry.id} className={styles.guestbookRow}>
                            <div className={styles.guestbookMeta}>
                              <strong>{entry.name}</strong>
                              <span>{entry.when}</span>
                            </div>
                            <p className={styles.guestbookMsg}>{entry.message}</p>
                          </li>
                        ))}
                      </ul>

                      <form className={styles.guestbookForm} onSubmit={handleSignGuestbook}>
                        <label htmlFor={guestbookInputId} className={styles.visuallyHidden}>
                          Leave a note
                        </label>
                        <input
                          id={guestbookInputId}
                          type="text"
                          value={guestNote}
                          onChange={(e) => setGuestNote(e.target.value)}
                          placeholder="Leave a note…"
                          maxLength={90}
                          className={styles.guestbookInput}
                        />
                        <button type="submit" className={styles.osActionPrimary}>
                          Sign
                        </button>
                      </form>
                    </div>
                  </article>

                  {/* Pixel Pad */}
                  <article
                    className={`${styles.osWindow} ${focusedWindow === 'pixel' ? styles.osWindowFocused : ''}`}
                    onMouseDown={() => setFocusedWindow('pixel')}
                  >
                    <div className={styles.osTitleBar}>
                      <span className={styles.osWinDot} aria-hidden="true" />
                      <span className={styles.osTitleText}>Pixel Pad</span>
                      <button
                        type="button"
                        className={styles.skinToggleButton}
                        onClick={handleResetPixelGrid}
                      >
                        Reset
                      </button>
                    </div>
                    <div className={styles.osWindowBody}>
                      <div className={styles.pixelPadWrap}>
                        <div className={styles.pixelGrid} role="group" aria-label="Pixel canvas">
                          {pixelGrid.map((row, r) =>
                            row.map((colorIndex, c) => (
                              <button
                                key={`${r}-${c}`}
                                type="button"
                                className={styles.pixelCell}
                                style={{ backgroundColor: PIXEL_PAD_PALETTE[colorIndex] }}
                                aria-label={`Pixel ${r + 1},${c + 1}`}
                                onClick={() => handlePaintPixel(r, c)}
                              />
                            ))
                          )}
                        </div>

                        <div className={styles.pixelSwatches} role="group" aria-label="Colors">
                          {PIXEL_PAD_PALETTE.map((hex, idx) => (
                            <button
                              key={hex}
                              type="button"
                              className={`${styles.pixelSwatch} ${activeColorIdx === idx ? styles.pixelSwatchActive : ''}`}
                              style={{ backgroundColor: hex }}
                              aria-label={`Color ${idx + 1}`}
                              aria-pressed={activeColorIdx === idx}
                              onClick={() => setActiveColorIdx(idx)}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </article>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Three ultra-short points */}
        <section className={styles.pillarsRow} aria-label="Highlights">
          <div className={styles.pillarItem}>
            <h2>Private by default</h2>
            <p>Publish only the files you want at <code>/@you</code>.</p>
          </div>
          <div className={styles.pillarItem}>
            <h2>Customize every pixel</h2>
            <p>Themes, stickers, frames, effects, tiling, and CSS.</p>
          </div>
          <div className={styles.pillarItem}>
            <h2>No feeds or algorithms</h2>
            <p>Just a quiet personal room on the web.</p>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className={styles.siteFooter}>
        <div className={styles.footerInner}>
          <span className={styles.footerBrand}>
            <EternalLogoMark size={15} />
            <span>EternalOS</span>
          </span>
          <nav aria-label="Legal" className={styles.footerNav}>
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
            <Link to="/acceptable-use">Acceptable Use</Link>
            <Link to="/legal/dmca">DMCA</Link>
          </nav>
        </div>
      </footer>

      {/* Native modal <dialog> for Full-Screen Interactive Sandbox */}
      <dialog
        ref={sandboxDialogRef}
        className={styles.sandboxDialog}
        aria-labelledby={sandboxTitleId}
        onClose={handleCloseSandbox}
      >
        {sandboxOpen && (
          <div className={styles.sandboxShell}>
            <div className={styles.sandboxBar}>
              <h1 id={sandboxTitleId} className={styles.sandboxTitle}>
                EternalOS Demo
              </h1>

              <div className={styles.sandboxThemeStrip} role="group" aria-label="Demo themes">
                {STAGE_THEMES.map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    className={`${styles.sandboxThemeBtn} ${sandboxTheme === theme.id ? styles.sandboxThemeBtnActive : ''}`}
                    aria-pressed={sandboxTheme === theme.id}
                    onClick={() => setSandboxTheme(theme.id)}
                  >
                    {theme.name}
                  </button>
                ))}
              </div>

              <div className={styles.sandboxBarRight}>
                <Link to="/signup" className={styles.sandboxSignupLink}>
                  Create yours
                </Link>
                <button
                  type="button"
                  className={styles.sandboxCloseBtn}
                  onClick={handleCloseSandbox}
                  autoFocus
                >
                  Exit
                </button>
              </div>
            </div>

            <div
              className={styles.sandboxDesktop}
              data-stage-theme={sandboxTheme}
              onClick={handleDemoDesktopClick}
            >
              {rootDemoItems.map((item) => (
                <DesktopIcon
                  key={item.id}
                  item={item}
                  isSelected={demoSelectedIds.has(item.id)}
                  gridCellSize={GRID_CELL_SIZE}
                  onSelect={handleDemoIconSelect}
                  onDoubleClick={handleDemoIconDoubleClick}
                  onDragStart={undefined}
                  onDragMove={undefined}
                  onDragEnd={undefined}
                  isDragging={false}
                />
              ))}

              <WindowManager
                isVisitorMode={true}
                visitorItems={FULLSCREEN_DEMO_ITEMS}
                ownerUid="demo"
              />

              <div className={styles.demoTrash} aria-hidden="true">
                <TrashEmptyIcon size={42} />
                <span>Trash</span>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
