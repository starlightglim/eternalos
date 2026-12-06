import { useUndoStore } from '../../stores/undoStore';
import styles from './UndoToast.module.css';

export function UndoToast() {
  const toast = useUndoStore((s) => s.toast);
  if (!toast) return null;

  return (
    <div key={toast.id} className={styles.toast} role="status" aria-live="polite">
      {toast.text}
    </div>
  );
}
