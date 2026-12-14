/**
 * MobileBrowser — Touch-first mobile-first modular board entrypoint (<768px).
 *
 * Delegates rendering, Folder Sheet, swipe Lightbox, Touch Sheet Viewers,
 * inline Music Module, Edit Mode, and Mobile-First Onboarding to `MobileBoard`.
 */

import type { SavedWindowState } from '../../services/desktop';
import type { DesktopItem, UserProfile } from '../../types';
import { MobileBoard } from '../mobile/MobileBoard';

interface MobileBrowserProps {
  isVisitorMode?: boolean;
  visitorItems?: DesktopItem[];
  visitorSavedWindows?: SavedWindowState[];
  visitorProfile?: UserProfile;
  username?: string;
  ownerUid?: string;
  /** Overrides the desktop store's loading flag (e.g. a page that fetches its own items). */
  loading?: boolean;
  /** Message shown instead of the list when the items couldn't be loaded. */
  error?: string | null;
  onRetry?: () => void;
}

export function MobileBrowser({
  isVisitorMode = false,
  visitorItems,
  visitorProfile,
  username,
  ownerUid,
  loading,
  error,
  onRetry,
}: MobileBrowserProps) {
  return (
    <MobileBoard
      isVisitorMode={isVisitorMode}
      visitorItems={visitorItems}
      visitorProfile={visitorProfile}
      username={username}
      ownerUid={ownerUid}
      loading={loading}
      error={error}
      onRetry={onRetry}
    />
  );
}
