import { createPortal } from 'react-dom';
import { useSwUpdateStore } from '../../stores/swUpdateStore';
import styles from './UpdateBanner.module.css';

/**
 * Controlled update prompt for open tabs after a new frontend deploy.
 * Portaled directly to document.body (outside .user-desktop) so custom user
 * themes cannot restyle or hide it, and non-modal (role="status") so it never
 * interrupts or discards work in an open editor.
 */
export function UpdateBanner() {
  const waitingRegistration = useSwUpdateStore((s) => s.waitingRegistration);
  const dismissed = useSwUpdateStore((s) => s.dismissed);
  const applyUpdate = useSwUpdateStore((s) => s.applyUpdate);
  const dismiss = useSwUpdateStore((s) => s.dismiss);

  if (!waitingRegistration || dismissed || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div className={styles.banner} role="status" aria-live="polite" data-theme-immune>
      <span className={styles.message}>
        A new version of EternalOS is ready. Save any open edits, then reload to update.
      </span>
      <div className={styles.actions}>
        <button type="button" className={styles.primaryButton} onClick={applyUpdate}>
          Reload Now
        </button>
        <button type="button" className={styles.secondaryButton} onClick={dismiss}>
          Later
        </button>
      </div>
    </div>,
    document.body,
  );
}
