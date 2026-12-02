import { describe, expect, it, vi, beforeEach } from 'vitest';
import { useSwUpdateStore } from './swUpdateStore';
import { isMissingProductionApiConfig } from '../services/transport';

describe('isMissingProductionApiConfig', () => {
  it('flags missing VITE_API_URL in production builds', () => {
    expect(isMissingProductionApiConfig({ PROD: true, VITE_API_URL: '' })).toBe(true);
    expect(isMissingProductionApiConfig({ PROD: true })).toBe(true);
  });

  it('allows production builds with VITE_API_URL or explicit VITE_ALLOW_DEMO_MODE=true', () => {
    expect(
      isMissingProductionApiConfig({ PROD: true, VITE_API_URL: 'https://api.eternalos.app' }),
    ).toBe(false);
    expect(
      isMissingProductionApiConfig({ PROD: true, VITE_API_URL: '', VITE_ALLOW_DEMO_MODE: 'true' }),
    ).toBe(false);
  });

  it('allows dev/test environments without VITE_API_URL', () => {
    expect(isMissingProductionApiConfig({ PROD: false, VITE_API_URL: '' })).toBe(false);
  });
});

describe('swUpdateStore', () => {
  beforeEach(() => {
    useSwUpdateStore.setState({ waitingRegistration: null, dismissed: false });
  });

  it('tracks waiting registration, supports dismiss, and posts SKIP_WAITING on applyUpdate', () => {
    const postMessage = vi.fn();
    const registration = {
      waiting: { postMessage },
    } as unknown as ServiceWorkerRegistration;

    useSwUpdateStore.getState().setWaitingRegistration(registration);
    expect(useSwUpdateStore.getState().waitingRegistration).toBe(registration);
    expect(useSwUpdateStore.getState().dismissed).toBe(false);

    useSwUpdateStore.getState().dismiss();
    expect(useSwUpdateStore.getState().dismissed).toBe(true);

    // Re-registering a newer waiting SW un-dismisses the banner
    useSwUpdateStore.getState().setWaitingRegistration(registration);
    expect(useSwUpdateStore.getState().dismissed).toBe(false);

    useSwUpdateStore.getState().applyUpdate();
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(useSwUpdateStore.getState().dismissed).toBe(true);
  });
});
