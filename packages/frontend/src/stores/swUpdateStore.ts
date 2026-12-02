import { create } from 'zustand';
import { activateWaitingServiceWorker } from '../utils/registerServiceWorker';

interface SwUpdateState {
  waitingRegistration: ServiceWorkerRegistration | null;
  dismissed: boolean;
  setWaitingRegistration: (registration: ServiceWorkerRegistration | null) => void;
  dismiss: () => void;
  applyUpdate: () => void;
}

export const useSwUpdateStore = create<SwUpdateState>((set, get) => ({
  waitingRegistration: null,
  dismissed: false,
  setWaitingRegistration: (registration) =>
    set({
      waitingRegistration: registration,
      dismissed: false,
    }),
  dismiss: () => set({ dismissed: true }),
  applyUpdate: () => {
    const registration = get().waitingRegistration;
    if (!registration) return;
    set({ dismissed: true });
    activateWaitingServiceWorker(registration);
  },
}));
