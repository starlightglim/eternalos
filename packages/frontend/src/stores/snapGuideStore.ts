import { create } from 'zustand';
import type { SnapGuideLine } from '../utils/snapGuides';

interface SnapGuideStore {
  guides: SnapGuideLine[];
  setGuides: (guides: SnapGuideLine[]) => void;
  clearGuides: () => void;
}

export const useSnapGuideStore = create<SnapGuideStore>((set) => ({
  guides: [],
  setGuides: (guides) => set({ guides }),
  clearGuides: () => set({ guides: [] }),
}));
