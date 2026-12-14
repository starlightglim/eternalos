/**
 * @eternalos/contracts — domain types shared by the frontend and the worker.
 *
 * Single source of truth for the common domain types that both deployables
 * exchange over the wire or persist in shared stores. `packages/frontend`
 * re-exports them from `src/types/index.ts` and `packages/worker` from
 * `src/types.ts` (plus `utils/jwt.ts` for `AppGrantedPermissions`), so
 * existing import sites keep working.
 *
 * Types only (plus the frozen CARTRIDGE_LIMITS literal) — no logic and no zod
 * schemas (yet). Runtime validation at network boundaries is planned
 * follow-up work (design/RELEASE-READINESS.md, "Structure" item 1).
 *
 * Reconciliation of the previously independent frontend/worker declarations
 * (2026-11) — every difference is listed here, none was changed silently:
 *
 * - `DesktopItem.thumbnailKey`: declared only by the frontend. The worker
 *   never writes it (absent from UserDesktop's create/update allowlists);
 *   kept optional so the frontend type is not narrowed.
 * - `DesktopItem.grantedPermissions`: both sides declared partial, different
 *   subsets of the wire shape (frontend: fs/profile/network/handlers/ipc;
 *   worker: read-only fs + profile). The value actually stored on items is
 *   the full `AppGrantedPermissions` (written by routes/apps.ts), so that
 *   type — previously declared in worker utils/jwt.ts — is the shared shape.
 * - `UserProfile.displayName`: worker required it, frontend made it optional.
 *   Kept required: every construction site on both sides sets it and the
 *   wire format always includes it (the visitor route falls back to the
 *   username).
 * - `UserProfile.wallpaper`: worker required it, frontend made it optional.
 *   Kept optional: the frontend legitimately builds interim profiles before
 *   fetching the real one (authStore login/signup) and the visitor response
 *   omits it when unset, so a required field would not typecheck.
 * - `UserProfile.soundPack`: worker used `SoundPack` (keys constrained to
 *   `SoundType`), frontend used a loose inline record. Kept loose: the
 *   server validates the URL prefix, not the slot names, so arbitrary keys
 *   round-trip through the profile store.
 */

// ---------------------------------------------------------------------------
// Desktop items
// ---------------------------------------------------------------------------

/** Item kinds that can live on the desktop. */
export type DesktopItemType =
  | 'folder'
  | 'image'
  | 'text'
  | 'link'
  | 'audio'
  | 'video'
  | 'pdf'
  | 'widget'
  | 'sticker'
  | 'app'
  | 'cartridge';

/** Widget types for Layer 3 customization */
export type WidgetType = 'sticky-note' | 'guestbook' | 'music-player' | 'pixel-canvas' | 'link-board' | 'holiday-tree';

/** Widget configuration types */
export interface StickyNoteConfig {
  color: string; // Hex color for background
  text: string;
}

export interface GuestbookEntry {
  name: string;
  message: string;
  timestamp: number;
}

export interface GuestbookConfig {
  entries: GuestbookEntry[];
}

export interface MusicTrack {
  title: string;
  url: string;
}

export interface MusicPlayerConfig {
  tracks: MusicTrack[];
}

export interface PixelCanvasConfig {
  grid: number[][]; // 16x16 grid of color indices
  palette: string[]; // 8 hex colors
}

export interface LinkBoardLink {
  title: string;
  url: string;
  icon?: string;
}

export interface LinkBoardConfig {
  links: LinkBoardLink[];
}

export type HolidayTrinketKind =
  | 'star'
  | 'bauble-red'
  | 'bauble-gold'
  | 'bauble-blue'
  | 'candy-cane'
  | 'bell'
  | 'gift'
  | 'snowflake'
  | 'bow'
  | 'cat'
  | 'gingerbread'
  | 'stocking'
  | 'custom';

export type HolidayTreeStyle = 'classic' | 'snowy' | 'pink' | 'midnight';

export interface HolidayCustomTrinket {
  id: string;
  label: string;
  /** First-party sticker-book URL ('/api/sticker-book/...') or built-in sticker ID ('builtin:...'). */
  url: string;
}

export interface HolidayTreeOrnament {
  id: string;
  author: string;
  trinket: HolidayTrinketKind;
  /** Custom sticker URL ('/api/sticker-book/...' or 'builtin:...') when trinket === 'custom'. */
  customTrinketUrl?: string;
  /** Display label for custom trinkets. */
  customTrinketLabel?: string;
  /** Secret message — redacted server-side until `unlockAt` is reached. */
  message?: string;
  /** Horizontal position across the tree canvas (15-85%). */
  x: number;
  /** Vertical position down the tree canvas (18-82%). */
  y: number;
  createdAt: number;
}

export interface HolidayTreeConfig {
  treeStyle?: HolidayTreeStyle;
  /** Epoch ms when secret messages unlock (defaults to next Jan 1st 00:00 UTC). */
  unlockAt: number;
  ornaments: HolidayTreeOrnament[];
  /** Owner-selected custom PNG/GIF/WebP or Sticker Book trinkets allowed on this tree (max 24). */
  customTrinkets?: HolidayCustomTrinket[];
  /** Whether to also offer the 12 built-in SVG holiday trinkets (defaults to true). */
  includeDefaultTrinkets?: boolean;
}

export type WidgetConfig =
  | StickyNoteConfig
  | GuestbookConfig
  | MusicPlayerConfig
  | PixelCanvasConfig
  | LinkBoardConfig
  | HolidayTreeConfig;

/** Sticker configuration (freely placed decoration images) */
export interface StickerConfig {
  width: number;
  height: number;
  rotation: number; // degrees
  opacity: number; // 0-1
  flipX?: boolean;
  zIndex?: number; // 1-200
}

/** A user-uploaded PNG stored in the owner's Sticker Book (R2 + UserDesktop DO) */
export interface StickerBookItem {
  id: string;
  label: string;
  filename: string;
  r2Key: string;
  url: string;
  width: number;
  height: number;
  size: number;
  createdAt: number;
}

/** A server-granted airdrop sticker stored in the user's Sticker Book */
export interface StickerBookAirdrop {
  id: string;
  label: string;
  /** Built-in ID ('builtin:*') or first-party asset URL ('/api/...') */
  artworkId: string;
  receivedAt: number;
}

export type WindowFrameOverride =
  | 'default'
  | 'frameless'
  | 'polaroid'
  | 'hearts'
  | 'bows'
  | 'stars'
  | 'lace'
  | 'checker'
  | 'sparkles';

export type WindowTitleBarStyleOverride =
  | 'default'
  | 'classic'
  | 'flat'
  | 'gradient'
  | 'hidden';

export type WindowBorderStyleOverride =
  | 'default'
  | 'solid'
  | 'dashed'
  | 'dotted'
  | 'double'
  | 'ridge'
  | 'groove'
  | 'none';

export type WindowShadowOverride =
  | 'default'
  | 'none'
  | 'retro'
  | 'soft'
  | 'glow';

export type WindowStickerPositionOverride =
  | 'default'
  | 'bottom-right'
  | 'bottom-left'
  | 'top-right'
  | 'top-left';

/** Optional per-window styling persisted for owner and visitors */
export interface WindowStyleOverride {
  frame?: WindowFrameOverride;
  titleBarStyle?: WindowTitleBarStyleOverride;
  /** Optional custom caption shown on Polaroid frame bottom strip */
  caption?: string;
  /** Window body background color (#hex) */
  bgColor?: string;
  /** Window body text color (#hex) */
  textColor?: string;
  /** Title bar background color (#hex), or gradient start when titleBarStyle === 'gradient' */
  titleBg?: string;
  /** Title bar gradient end color (#hex) when titleBarStyle === 'gradient' */
  titleBgEnd?: string;
  /** Title bar text color (#hex) */
  titleTextColor?: string;
  /** Border and glow accent color (#hex) */
  borderColor?: string;
  /** Custom corner radius in px (0..32) */
  radius?: number;
  /** Custom border width in px (0..12) */
  borderWidth?: number;
  borderStyle?: WindowBorderStyleOverride;
  shadow?: WindowShadowOverride;
  /** Window opacity (0.35..1) */
  opacity?: number;
  /** Frosted glass backdrop blur in px (0..24) */
  blur?: number;
  /** Font ID from FONT_CATALOG (e.g. 'chicago', 'inter', 'vt323', 'spaceMono') */
  font?: string;
  /** 'default' = inherit global theme sticker, 'none' = hide, 'builtin:*', or first-party '/api/...' asset */
  sticker?: string;
  stickerPosition?: WindowStickerPositionOverride;
  /** Corner sticker size in px (22..72) */
  stickerSize?: number;
  /** Subtle scrapbook tilt in degrees (-12..12) */
  tilt?: number;
}

/** AI / metadata enrichment for uploaded images */
export interface ImageAnalysisMetadata {
  status: 'pending' | 'complete' | 'failed' | 'skipped';
  analyzedAt?: number;
  caption?: string;
  tags?: string[];
  detectedText?: string[];
  dominantColors?: string[];
  model?: string;
  error?: string;
}

/** Profile link for the profile window */
export interface ProfileLink {
  title: string;
  url: string;
}

// ---------------------------------------------------------------------------
// User-created apps (Dynamic Workers)
// ---------------------------------------------------------------------------

/**
 * Permissions an app declares in its manifest. These are the *requested*
 * capabilities — the user grants a subset at install time (stored on the
 * DesktopItem as `grantedPermissions`).
 */
export interface AppPermissions {
  fs?: {
    read?: string[]; // path globs: ['**'], ['/Photos/**']
    write?: string[];
    delete?: string[];
    mimeTypes?: string[]; // ['image/*', 'audio/*', 'text/*']
  };
  profile?: {
    read?: Array<'username' | 'displayName' | 'bio' | 'avatar'>;
  };
  network?: {
    outbound?: string[];
  };
  ipc?: {
    listen?: string[];
    emit?: string[];
  };
  handlers?: {
    mimeTypes?: string[];
    extensions?: string[];
  };
}

export interface AppWindowConfig {
  defaultWidth: number;
  defaultHeight: number;
  minWidth?: number;
  minHeight?: number;
  resizable?: boolean;
  frameless?: boolean;
}

export interface AppManifest {
  name: string;
  description?: string;
  version: string;
  windowConfig: AppWindowConfig;
  // Dynamic Worker app ID (registered in OrchestratorAgent)
  appId: string;
  // Permissions the app declares it needs. Users grant a subset at install.
  permissions?: AppPermissions;
  // Short natural-language reason shown in the install dialog. Keep under ~200 chars.
  rationale?: string;
}

/**
 * Permissions actually granted to an installed app — the subset of the
 * manifest's `AppPermissions` the user approved. Serialized JSON-safe and
 * stored in two places: on the app's `DesktopItem` (`grantedPermissions`)
 * and in the app registry KV (`app:{appId}.granted`), and embedded —
 * HMAC-signed — in the short-lived app capability tokens the sandboxed app
 * iframe uses for bridge calls back to the worker (see worker utils/jwt.ts
 * for the token format and threat model).
 *
 * Absent/empty = no permissions granted = hermetic app (default).
 */
export interface AppGrantedPermissions {
  fs?: {
    read?: string[]; // glob patterns: ['**'] | ['/Photos/**']
    write?: string[];
    delete?: string[];
    mimeTypes?: string[]; // legacy/read-only MIME patterns
    readMimeTypes?: string[];
    writeMimeTypes?: string[];
    deleteMimeTypes?: string[];
  };
  ipc?: {
    listen?: string[];
    emit?: string[];
  };
  network?: {
    outbound?: string[];
  };
  handlers?: {
    mimeTypes?: string[];
    extensions?: string[];
  };
  virtualFolders?: {
    mountAt?: string[];
  };
  profile?: {
    read?: Array<'username' | 'displayName' | 'bio' | 'avatar'>;
  };
  ai?: {
    modes?: Array<'ask' | 'search' | 'enrich'>;
  };
}

/**
 * Approval metadata for one granted permission scope (`'fs.read'`,
 * `'network.outbound'`, …), recorded when the user granted it. Stored on the
 * app's `DesktopItem` in `grantedPermissionApprovals`, keyed by scope id.
 *
 * `approvedAt` is absent for legacy installs that were granted before this
 * metadata existed — those grants are lazily treated as approved with the
 * approval date unknown (see worker routes/apps.ts).
 */
export interface AppGrantApproval {
  /** Unix ms when the user approved this grant. Absent = approved before
   *  approval metadata existed (migrated lazily; date unknown). */
  approvedAt?: number;
  /** uid of the user who ticked the approval. Absent for migrated grants. */
  approvedBy?: string;
  /** The manifest's `rationale` text as it read at approval time. */
  rationale?: string;
}

/**
 * Represents a single item on the desktop (file, folder, widget, etc.)
 */
export interface DesktopItem {
  id: string;
  type: DesktopItemType;
  name: string;
  parentId: string | null; // null = root desktop
  position: { x: number; y: number };
  isPublic: boolean;
  createdAt: number; // unix timestamp (ms)
  updatedAt: number; // unix timestamp (ms)
  // Trash state
  isTrashed?: boolean; // true if item is in trash
  trashedAt?: number; // unix timestamp when moved to trash
  originalParentId?: string | null; // parentId before trashing, for restore
  // Optional fields based on type
  r2Key?: string; // R2 object key for uploaded files
  thumbnailKey?: string; // R2 key for thumbnail image (frontend-declared; the worker never writes it today)
  mimeType?: string;
  fileSize?: number;
  textContent?: string; // for text files (small files stored inline)
  url?: string; // for link items (http(s) only — validated server-side on write)
  // Custom icon (Layer 2 customization)
  customIcon?: string; // ID of custom icon from library, or R2 key for uploaded icon
  // Widget fields (Layer 3 customization)
  widgetType?: WidgetType;
  widgetConfig?: WidgetConfig;
  // Sticker fields (Layer 3 decoration)
  stickerConfig?: StickerConfig;
  // User-curated tags for search and organization
  userTags?: string[];
  // AI / metadata enrichment for uploaded images
  imageAnalysis?: ImageAnalysisMetadata;
  // User-created app (type='app')
  appManifest?: AppManifest;
  // For type='app': the subset of declared permissions the user approved
  // (see AppGrantedPermissions). Absent = no permissions granted = hermetic
  // app (default).
  grantedPermissions?: AppGrantedPermissions;
  permissionGrantedAt?: number;
  // For type='app': per-scope approval metadata for the granted permissions,
  // keyed by scope id ('fs.read', 'network.outbound', …). See
  // AppGrantApproval. Granted scopes without a stored entry are legacy
  // installs granted before this field existed — reads treat them as
  // approved with approvedAt unknown.
  grantedPermissionApprovals?: Record<string, AppGrantApproval>;
  // Installed console game (type='cartridge') — references a bazaar pack or
  // the owner's own draft; the cartridge itself stays in R2/KV.
  cartridgeRef?: { packId?: string; draftId?: string; coverUrl?: string };
}

// ---------------------------------------------------------------------------
// User profile
// ---------------------------------------------------------------------------

/**
 * User profile. `displayName` is always present (set at signup, and the
 * visitor route falls back to the username); `wallpaper` is optional because
 * clients construct interim profiles before the authoritative one is fetched
 * and the visitor response omits it when unset.
 */
export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  wallpaper?: string; // pattern name or R2 key
  createdAt: number; // unix timestamp (ms)
  // Onboarding flag (set to true on signup, cleared after first visit)
  isNewUser?: boolean;
  // Custom appearance settings (Layer 1 customization)
  accentColor?: string; // Hex color for selection, highlights
  desktopColor?: string; // Hex color for desktop background
  windowBgColor?: string; // Hex color for window content area
  titleBarBgColor?: string; // Hex color for title bars and chrome bands
  titleBarTextColor?: string; // Hex color for window title text
  windowBorderColor?: string; // Hex color for window borders
  buttonBgColor?: string; // Hex color for buttons and controls
  buttonTextColor?: string; // Hex color for button labels
  buttonBorderColor?: string; // Hex color for control borders
  labelColor?: string; // Hex color for desktop/file labels
  // Typography
  systemFont?: string; // Font catalog ID for UI text (titles, menus)
  bodyFont?: string; // Font catalog ID for body text (labels, content)
  monoFont?: string; // Font catalog ID for monospace (code, hex values)
  fontSmoothing?: boolean; // Override theme's font smoothing
  windowBorderRadius?: number; // Rounded corners for windows
  windowOpacity?: number; // Window content opacity (30-100 percent)
  controlBorderRadius?: number; // Rounded corners for buttons and inputs
  windowShadow?: number; // Shadow intensity (0-32)
  // Extended design tokens (JSON blob for new properties beyond legacy flat fields)
  designTokens?: Record<string, string | number | boolean>;
  // Variant selections (e.g. window-chrome style). Keys/values select which
  // conditional tokens apply; compiled client-side. Stored as-is, bounded.
  variants?: Record<string, string>;
  // Custom CSS (Layer 4 customization)
  customCSS?: string; // User-defined CSS, max 50KB, scoped to .user-desktop
  // Wallpaper display mode
  wallpaperMode?: 'cover' | 'tile' | 'center'; // How custom wallpaper images are displayed
  // Watermark setting
  hideWatermark?: boolean; // Hide "Made with EternalOS" watermark in visitor mode
  // Profile fields
  bio?: string; // User bio, max 500 chars
  profileLinks?: ProfileLink[]; // User links, max 5
  shareDescription?: string; // Custom OG description, max 200 chars
  // Analytics
  analyticsEnabled?: boolean; // Opt-in view counter
  // Sound customization (Skin system). Keys are sound-slot names; the server
  // validates the URL prefix (/api/sounds/…), not the slot names, so keys are
  // deliberately not constrained to a fixed enum here.
  soundPack?: { name: string; sounds: Partial<Record<string, string>> };
  // Mobile-first modular board layout & sticker overlay configuration
  mobileLayout?: MobileLayoutConfig;
}

// ---------------------------------------------------------------------------
// Mobile-first modular board layout
// ---------------------------------------------------------------------------

export type MobileBlockShape =
  | 'rect'
  | 'rounded'
  | 'circle'
  | 'oval'
  | 'polaroid'
  | 'window'
  | 'frameless';

export type MobileBlockStyle =
  | 'inherit'
  | 'retro'
  | 'scrapbook'
  | 'glass'
  | 'minimal';

export type MobileBlockKind = 'item' | 'profile' | 'music-deck' | 'status' | 'heading' | 'embed';

export type MobileImageFilter = 'none' | 'crt' | 'film' | 'bw' | 'dreamy';
export type MobileShadowStyle = 'default' | 'none' | 'hard' | 'soft' | 'glow';
export type MobileFontPreset = 'system' | 'retro' | 'mono' | 'serif' | 'rounded';

export interface MobileLayoutBlock {
  id: string;
  kind: MobileBlockKind;
  /** DesktopItem ID when kind === 'item' */
  itemId?: string;
  /** Explicit 1-based column start on the 4-column grid (1..4) */
  col?: number;
  /** Explicit 1-based row start on the mobile grid (1..40) */
  row?: number;
  /** Width in columns on the 4-column mobile grid */
  colSpan: 1 | 2 | 3 | 4;
  /** Height in grid rows */
  rowSpan: 1 | 2 | 3 | 4;
  shape: MobileBlockShape;
  /** Optional subtle scrapbook tilt in degrees (-6 to 6) */
  tilt?: number;
  /** Optional custom caption, label, heading, or status text */
  caption?: string;
  /** Optional per-block visual style override */
  frameStyle?: MobileBlockStyle;
  /** Optional custom background/fill color (hex/rgba/transparent) */
  bgColor?: string;
  /** Optional custom text color */
  textColor?: string;
  /** Optional custom border/frame color */
  borderColor?: string;
  /** Optional custom titlebar/accent color */
  accentColor?: string;
  /** Allowlisted embed iframe URL (Spotify / YouTube / SoundCloud) when kind === 'embed' */
  embedUrl?: string;
  /** Auto-play muted loop on video tiles */
  autoPlay?: boolean;
  /** Image/video framing inside tile */
  objectFit?: 'cover' | 'contain';
  /** Aesthetic filter for images & videos */
  imageFilter?: MobileImageFilter;
  /** Shadow override for the block frame */
  shadowStyle?: MobileShadowStyle;
  /** Font style for heading/status/text tiles */
  fontFamily?: MobileFontPreset;
  /** Custom font size in px (10..42) for heading/status tiles */
  fontSize?: number;
  /** Text alignment for heading/status tiles */
  textAlign?: 'left' | 'center' | 'right';
  /** Optional first-party cover image or sticker for folder tiles */
  coverImageUrl?: string;
}

export interface MobileBlockPreset {
  id: string;
  name: string;
  shape?: MobileBlockShape;
  frameStyle?: MobileBlockStyle;
  tilt?: number;
  bgColor?: string;
  textColor?: string;
  borderColor?: string;
  accentColor?: string;
  objectFit?: 'cover' | 'contain';
  imageFilter?: MobileImageFilter;
  shadowStyle?: MobileShadowStyle;
  fontFamily?: MobileFontPreset;
  textAlign?: 'left' | 'center' | 'right';
  autoPlay?: boolean;
}

export interface MobileStickerOverlay {
  id: string;
  /** First-party '/api/sticker-book/...' or '/api/files/...' or 'builtin:...' */
  src: string;
  /** Horizontal position in percent (0..100) across the board */
  x: number;
  /** Legacy vertical position in percent (0..100) down the board */
  y: number;
  /** Grid-row-anchored vertical offset (in cell units, e.g. 1.5) so stickers never jump across Edit/View/Visitor */
  anchorRow?: number;
  /** Display size in pixels (32..140) */
  size: number;
  /** Rotation in degrees (-45..45) */
  rotation: number;
}

export interface MobileLayoutConfig {
  /** When true, render these explicit blocks; otherwise auto-translate desktop items */
  customized?: boolean;
  /** Global mobile card visual preset */
  themeStyle?: MobileBlockStyle;
  /** Grid gap density */
  gap?: 'tight' | 'normal' | 'airy';
  /** Ordered list of blocks on the 4-column mobile board (max 48) */
  blocks: MobileLayoutBlock[];
  /** Freeform sticker overlay layer on top of the mobile board (max 24) */
  stickers?: MobileStickerOverlay[];
  /** User-saved style/color/shape presets for quick reuse (max 16) */
  presets?: MobileBlockPreset[];
  /** Optional saved preset ID auto-applied when dropping/adding new blocks */
  defaultPresetId?: string;
}

// ---------------------------------------------------------------------------
// Sound & cursor skins
// ---------------------------------------------------------------------------

/**
 * All sound slots available in the OS. Each can be mapped to a custom audio
 * file via `SoundPack`; unmapped slots fall back to built-in synthesized
 * sounds. (`UserProfile.soundPack` stays loosely keyed — see the header.)
 */
export type SoundType =
  | 'click'
  | 'windowOpen'
  | 'windowClose'
  | 'folderOpen'
  | 'drop'
  | 'trash'
  | 'emptyTrash'
  | 'alert'
  | 'error'
  | 'startup'
  | 'select';

/** Maps sound slots to custom audio file URLs. */
export interface SoundPack {
  name: string; // e.g. "Custom", "Sci-Fi", "Retro"
  sounds: Partial<Record<SoundType, string>>; // SoundType → URL path
}

/** Metadata for an uploaded sound asset stored in R2. */
export interface SoundAssetMeta {
  soundId: string;
  filename: string;
  mimeType: string;
  size: number;
  uploadedAt: number;
  soundType?: SoundType; // Which sound slot this is assigned to
}

/** Cursor states that can be customized with images. */
export type CursorState =
  | 'default'
  | 'pointer'
  | 'grab'
  | 'grabbing'
  | 'text'
  | 'wait'
  | 'move'
  | 'nwse-resize';

/** Metadata for an uploaded cursor asset stored in R2. */
export interface CursorAssetMeta {
  cursorId: string;
  filename: string;
  mimeType: string;
  size: number;
  uploadedAt: number;
  cursorState?: CursorState; // Which cursor slot this is assigned to
  hotspotX?: number; // Cursor hotspot X coordinate
  hotspotY?: number; // Cursor hotspot Y coordinate
}

// ---------------------------------------------------------------------------
// Custom CSS history
// ---------------------------------------------------------------------------

/** One saved revision of the user's custom CSS (`GET /api/css-history`). */
export interface CustomCSSVersion {
  id: string;
  css: string;
  createdAt: number;
  source: 'manual' | 'assistant' | 'revert';
  summary?: string;
}

// ---------------------------------------------------------------------------
// Fantasy console cartridges
// ---------------------------------------------------------------------------

/**
 * Cartridge format for the EternalOS fantasy console. Validated by the
 * worker (`utils/cartridge.ts`) on every write path.
 *
 *   - 128x128 screen, 16-color palette
 *   - sprite sheet: 128 rows x 128 hex nibbles (one palette index per pixel),
 *     rows joined by '\n' — 16x16 grid of 8x8 sprites, indices 0-255
 *   - optional per-sprite flags: 256 hex bytes (512 chars) for fget/fset
 */
export interface CartridgeMeta {
  name: string;
  description?: string;
  author: string;
  version: string;
}

export interface Cartridge {
  formatVersion: 1;
  meta: CartridgeMeta;
  code: string;
  /** 128 rows x 128 hex nibbles (one palette index per pixel), '\n'-joined */
  spritesheet: string;
  /** Optional 16-entry hex color palette override */
  palette?: string[];
  /** Optional 512 hex chars of per-sprite flags */
  flags?: string;
}

/**
 * Limits the worker enforces on cartridges, exported so the editor can
 * enforce the same limits before a save is rejected. This is the package's
 * only runtime value: a frozen literal with no logic.
 */
export const CARTRIDGE_LIMITS = Object.freeze({
  maxCodeBytes: 256 * 1024,
  maxTotalBytes: 512 * 1024,
  maxNameLength: 80,
  maxDescriptionLength: 500,
  maxVersionLength: 32,
  screenSize: 128,
  paletteSize: 16,
  flagsHexLength: 512, // 256 sprites x 2 hex chars
} as const);
