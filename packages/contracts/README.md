# @eternalos/contracts

Shared domain types and small zero-dependency runtime constants for the
EternalOS frontend (`@eternalos/frontend`) and worker (`@eternalos/worker`).
**No zod schemas (yet).** Runtime validation at network boundaries is planned
follow-up work (design/RELEASE-READINESS.md, "Structure" item 1).

Both packages re-export these names from their own type/utility modules
(`packages/frontend/src/types/index.ts`, `packages/worker/src/types.ts`,
`packages/worker/src/utils/jwt.ts` for `AppGrantedPermissions`, and
`packages/worker/src/utils/cartridge.ts` for cartridge contracts), so most
imports don't change.

## What lives here

A common domain type or limit belongs here when **both** deployables declare
or use it. Today that includes:
- The `DesktopItem` graph (item types, widget configs, sticker/image-analysis
  metadata, app manifests and permission shapes) and `UserProfile`
- Sound & cursor skin contracts (`SoundType`, `SoundPack`, `SoundAssetMeta`,
  `CursorState`, `CursorAssetMeta`)
- Custom CSS version history (`CustomCSSVersion`)
- Fantasy console cartridge format and limits (`CartridgeMeta`, `Cartridge`,
  `CARTRIDGE_LIMITS`)

Types used by only one package (worker auth records, bazaar types; frontend
window state, `CartridgeDraftSummary`, menu types, `AuthUser`) stay in that
package.

## Reconciliation record (2026-11)

The frontend and worker previously declared these types independently, with
drift. Differences found and how they were resolved (no field was widened or
narrowed silently):

| Type / field | Frontend | Worker | Shared resolution |
| --- | --- | --- | --- |
| `DesktopItem.thumbnailKey` | optional field | absent | kept optional — frontend-declared; the worker never writes it (not in its create/update allowlists), so dropping it would narrow the frontend |
| `DesktopItem.grantedPermissions` | fs (read/write/delete/mimeTypes), profile, network, handlers, ipc | fs (read/mimeTypes), profile only — "v1 surface" | full `AppGrantedPermissions` (moved from worker `utils/jwt.ts`): that is the exact shape `routes/apps.ts` writes onto items |
| `UserProfile.displayName` | optional | required | **required** — every construction site on both sides sets it; the wire format always includes it |
| `UserProfile.wallpaper` | optional | required | **optional** — the frontend builds interim profiles (authStore login/signup) without it and the visitor response omits it when unset |
| `UserProfile.soundPack` | loose `{ sounds: Partial<Record<string, string>> }` | `SoundPack` keyed by `SoundType` | **loose** — the server validates URL prefixes, not slot names, so arbitrary keys round-trip |
| `DesktopItem.type` | named `DesktopItemType` alias | inline union (same members) | named alias, same union |
| `AppManifest.windowConfig` | inline object type | named `AppWindowConfig` (structurally identical) | named `AppWindowConfig` |

A type-level regression test in `packages/frontend/src/types/index.test.ts`
locks the re-export wiring and the reconciled field shapes; it runs with the
vitest suite and is enforced by typecheck.
