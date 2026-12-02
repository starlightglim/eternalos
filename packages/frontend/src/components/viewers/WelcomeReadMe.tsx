/**
 * WelcomeReadMe - First-time user interactive guide window
 *
 * Introduces new users to their EternalOS desktop with direct one-click
 * shortcuts to Appearance, Bazaar, and Visitor Preview.
 */

import { openAppearance } from '../../utils/openAppearance';
import { useAuthStore } from '../../stores/authStore';
import { useWindowStore } from '../../stores/windowStore';
import styles from './WelcomeReadMe.module.css';

export function WelcomeReadMe() {
  const username = useAuthStore((s) => s.profile?.username);
  const openWindow = useWindowStore((s) => s.openWindow);

  const handleOpenBazaar = () => {
    openWindow({
      id: 'bazaar-window',
      title: 'Bazaar',
      position: { x: 140, y: 64 },
      size: { width: 640, height: 480 },
      minimized: false,
      maximized: false,
      contentType: 'bazaar',
    });
  };

  const handlePreviewVisitor = () => {
    if (!username) return;
    window.open(`/@${encodeURIComponent(username)}?visitor=true`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.icon}>
          <WelcomeIcon />
        </div>
        <div>
          <h1 className={styles.title}>Welcome to EternalOS</h1>
          {username && <p className={styles.handle}>eternalos.me/@{username}</p>}
        </div>
      </div>

      <div className={styles.content}>
        <p className={styles.intro}>
          Your personal desktop on the web. Everything you create starts <strong>private</strong> until
          you choose to share it.
        </p>

        <div className={styles.quickActions}>
          <button type="button" className={styles.actionBtn} onClick={() => openAppearance()}>
            Customize Appearance
          </button>
          <button type="button" className={styles.actionBtn} onClick={handleOpenBazaar}>
            Browse Bazaar
          </button>
          {username && (
            <button type="button" className={styles.actionBtn} onClick={handlePreviewVisitor}>
              Preview /@{username}
            </button>
          )}
        </div>

        <div className={styles.section}>
          <h2>Arrange Your Space</h2>
          <ul>
            <li><strong>Drop files anywhere:</strong> Photos, Markdown, audio, video, and PDFs</li>
            <li><strong>Right-click the desktop:</strong> Add folders, notes, links, stickers, or live widgets</li>
            <li><strong>Clean up &amp; organize:</strong> Use View → Sort or Clean Up anytime</li>
          </ul>
        </div>

        <div className={styles.section}>
          <h2>Share Only What You Want</h2>
          <ul>
            <li>Your public link: <code>/@{username || 'yourusername'}</code></li>
            <li>Right-click any item → <strong>Get Info</strong> to flip between Private and Public</li>
            <li>Visitors get a read-only view, can sign your Guestbook, or click <strong>Try this rice</strong></li>
          </ul>
        </div>

        <div className={styles.section}>
          <h2>Make Every Pixel Yours</h2>
          <ul>
            <li><strong>Appearance Hub:</strong> Presets, wallpaper pywal palettes, tiling layouts, bar modules &amp; Conky</li>
            <li><strong>Bazaar &amp; .estheme:</strong> Install cursors, icons, sounds, effects, or export your full rice</li>
          </ul>
        </div>

        <div className={styles.footer}>
          <p>No likes. No followers. No algorithms.</p>
          <p className={styles.tagline}>Just your corner of the internet.</p>
        </div>
      </div>
    </div>
  );
}

function WelcomeIcon() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      style={{ imageRendering: 'pixelated' }}
    >
      <rect x="4" y="2" width="20" height="28" fill="white" stroke="black" strokeWidth="2" />
      <polygon points="18,2 24,8 18,8" fill="#C0C0C0" stroke="black" strokeWidth="1" />
      <line x1="8" y1="12" x2="20" y2="12" stroke="black" strokeWidth="2" />
      <line x1="8" y1="16" x2="18" y2="16" stroke="black" strokeWidth="2" />
      <line x1="8" y1="20" x2="20" y2="20" stroke="black" strokeWidth="2" />
      <line x1="8" y1="24" x2="14" y2="24" stroke="black" strokeWidth="2" />
    </svg>
  );
}
