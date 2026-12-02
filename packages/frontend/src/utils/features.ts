/**
 * Product feature flags.
 *
 * EternalOS v1 focuses 100% on the core personal desktop, ricing/theming,
 * widgets, media viewers, Bazaar packs, and public /@username spaces.
 * Experimental labs subsystems (AI assistant, sandboxed apps, app skins,
 * fantasy console) stay intact in the codebase and can be toggled on locally
 * via VITE_ENABLE_LABS=true while they are rebuilt to production standards.
 */

const LABS_ENABLED = import.meta.env.VITE_ENABLE_LABS === 'true';

export const FEATURES = {
  aiAssistant: LABS_ENABLED,
  customApps: LABS_ENABLED,
  appSkins: LABS_ENABLED,
  cartridgeConsole: LABS_ENABLED,
} as const;
