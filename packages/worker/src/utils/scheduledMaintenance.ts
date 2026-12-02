/**
 * Resumable Scheduled Maintenance
 *
 * Runs on the daily cron trigger (0 3 * * *):
 * 1. Cleans up items trashed >30 days across users, using a durable KV cursor
 *    (`cron:trash-cleanup:cursor`) and a bounded per-invocation user cap so
 *    large userbases never exceed Cloudflare's 1000-subrequest limit or wall
 *    clock budget. Interrupted or partial runs resume from the cursor next run.
 * 2. Purges soft-deleted accounts past their grace deadline (bounded per run;
 *    remaining accounts stay indexed in `pending-deletion:` for the next run).
 */

import type { Env } from '../index';
import { listDuePendingDeletions, purgeAccount } from './accountPurge';
import { logStructured } from './logger';

export const TRASH_CLEANUP_CURSOR_KEY = 'cron:trash-cleanup:cursor';
/** R2's multi-key delete accepts at most 1000 keys per call. */
export const R2_DELETE_BATCH_SIZE = 1000;
const DEFAULT_MAX_USERS_PER_RUN = 200;
const MAX_ACCOUNTS_PURGED_PER_RUN = 50;
const BATCH_SIZE = 50;
const CURSOR_TTL_SECONDS = 7 * 24 * 60 * 60;

export interface ScheduledMaintenanceSummary {
  usersProcessed: number;
  resumedFromCursor: boolean;
  hasMoreUsers: boolean;
  trashDeleted: number;
  trashErrors: number;
  r2Deleted: number;
  accountsPurged: number;
  accountsFailed: number;
  durationMs: number;
}

/** Delete R2 keys in batches of up to 1000 keys per call. */
export async function deleteR2Keys(
  bucket: { delete(keys: string | string[]): Promise<void> },
  keys: string[],
): Promise<void> {
  for (let i = 0; i < keys.length; i += R2_DELETE_BATCH_SIZE) {
    await bucket.delete(keys.slice(i, i + R2_DELETE_BATCH_SIZE));
  }
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export async function runScheduledMaintenance(
  env: Env,
  now: number = Date.now(),
): Promise<ScheduledMaintenanceSummary> {
  const startedAt = Date.now();
  const maxUsers = parsePositiveInt(env.TRASH_CLEANUP_MAX_USERS, DEFAULT_MAX_USERS_PER_RUN);

  const savedCursor = await env.AUTH_KV.get(TRASH_CLEANUP_CURSOR_KEY);
  const resumedFromCursor = Boolean(savedCursor);
  let cursor: string | undefined = savedCursor || undefined;

  const userUids: string[] = [];
  let listComplete = true;

  // Enumerate at most `maxUsers` UIDs per invocation so each run stays inside
  // Workers subrequest budgets, checkpointing the KV cursor if more remain.
  while (userUids.length < maxUsers) {
    const remaining = maxUsers - userUids.length;
    const listResult = await env.AUTH_KV.list({
      prefix: 'user_index:',
      cursor,
      limit: Math.min(remaining, 1000),
    });

    for (const key of listResult.keys) {
      userUids.push(key.name.slice('user_index:'.length));
    }

    listComplete = listResult.list_complete;
    cursor = listResult.list_complete ? undefined : (listResult.cursor ?? undefined);
    if (listComplete || !cursor) break;
  }

  let trashDeleted = 0;
  let trashErrors = 0;
  let r2Deleted = 0;

  for (let i = 0; i < userUids.length; i += BATCH_SIZE) {
    const batch = userUids.slice(i, i + BATCH_SIZE);

    const results = await Promise.allSettled(
      batch.map(async (uid) => {
        const doId = env.USER_DESKTOP.idFromName(uid);
        const stub = env.USER_DESKTOP.get(doId);
        const response = await stub.fetch(
          new Request('http://internal/trash/cleanup', { method: 'POST' }),
        );
        if (!response.ok) {
          await response.body?.cancel().catch(() => undefined);
          throw new Error(`trash cleanup for ${uid} returned ${response.status}`);
        }

        const raw = (await response.json()) as { deleted?: unknown; r2Keys?: unknown };
        const deleted =
          typeof raw.deleted === 'number' && Number.isFinite(raw.deleted) ? raw.deleted : 0;
        const r2Keys = Array.isArray(raw.r2Keys)
          ? raw.r2Keys.filter((key): key is string => typeof key === 'string' && key.length > 0)
          : [];

        return { deleted, r2Keys };
      }),
    );

    const batchR2Keys: string[] = [];
    for (const result of results) {
      if (result.status === 'fulfilled') {
        trashDeleted += result.value.deleted;
        if (result.value.r2Keys.length > 0) {
          batchR2Keys.push(...result.value.r2Keys);
        }
      } else {
        trashErrors += 1;
        logStructured('error', 'cron.trash_cleanup.user_error', {
          error: result.reason instanceof Error ? result.reason.message : String(result.reason),
        });
      }
    }

    for (let j = 0; j < batchR2Keys.length; j += R2_DELETE_BATCH_SIZE) {
      const chunk = batchR2Keys.slice(j, j + R2_DELETE_BATCH_SIZE);
      try {
        await deleteR2Keys(env.ETERNALOS_FILES, chunk);
        r2Deleted += chunk.length;
      } catch (error) {
        trashErrors += 1;
        logStructured('error', 'cron.trash_cleanup.r2_delete_error', {
          count: chunk.length,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  const hasMoreUsers = !listComplete && Boolean(cursor);
  if (hasMoreUsers && cursor) {
    await env.AUTH_KV.put(TRASH_CLEANUP_CURSOR_KEY, cursor, {
      expirationTtl: CURSOR_TTL_SECONDS,
    });
  } else if (savedCursor) {
    await env.AUTH_KV.delete(TRASH_CLEANUP_CURSOR_KEY);
  }

  // --- Account hard-deletion purge ---
  // Idempotent and resumable: accounts past the grace deadline remain indexed
  // in `pending-deletion:` if any step fails or if the per-run cap is reached.
  let accountsPurged = 0;
  let accountsFailed = 0;

  try {
    const due = await listDuePendingDeletions(env, now);
    const slice = due.slice(0, MAX_ACCOUNTS_PURGED_PER_RUN);
    for (const pending of slice) {
      try {
        await purgeAccount(env, pending);
        accountsPurged += 1;
      } catch (error) {
        accountsFailed += 1;
        logStructured('error', 'cron.account_purge.failed', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  } catch (error) {
    logStructured('error', 'cron.account_purge.list_failed', {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const summary: ScheduledMaintenanceSummary = {
    usersProcessed: userUids.length,
    resumedFromCursor,
    hasMoreUsers,
    trashDeleted,
    trashErrors,
    r2Deleted,
    accountsPurged,
    accountsFailed,
    durationMs: Date.now() - startedAt,
  };

  logStructured('info', 'cron.maintenance.complete', { ...summary });
  return summary;
}
