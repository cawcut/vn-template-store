import type Database from "better-sqlite3";
import path from "node:path";
import {
  snapshotFileReferences,
  snapshotSignature,
} from "./file-gc-snapshots.js";
import { uploadRef, type FileRow } from "./media.js";
import type { FileStorage } from "./storage.js";

export const TEMP_FILE_GRACE_MS = 24 * 60 * 60 * 1000;
export const DETACHED_FILE_GRACE_MS = 7 * 24 * 60 * 60 * 1000;
const BATCH_SIZE = 100;

type Job = {
  path: string;
  ever_referenced: number;
  orphaned_at: string;
  deletion_started_at: string | null;
};
export type FileGcResult = {
  deleted: number;
  failed: number;
  snapshotsChanged: boolean;
};

function publishing(db: Database.Database, now: number): boolean {
  return !!db
    .prepare(
      "SELECT 1 FROM showcase_cache WHERE id=1 AND owner IS NOT NULL AND lease_until>?",
    )
    .get(now);
}

/** Collect only unreferenced physical paths. Claims and tombstones are atomic
 * across processes; failed I/O leaves a fenced, retryable deletion job. */
export async function sweepOrphanedFiles(
  db: Database.Database,
  storage: FileStorage,
  dataDir: string,
  now = Date.now(),
  onError: (error: unknown, filePath: string) => void = () => {},
): Promise<FileGcResult> {
  const result: FileGcResult = {
    deleted: 0,
    failed: 0,
    snapshotsChanged: false,
  };
  if (publishing(db, now)) return result;
  const root = path.join(dataDir, "showcase");
  const snapshots = await snapshotFileReferences(root);
  const at = new Date(now).toISOString();
  // Reconcile live references even when direct database maintenance was used.
  db.transaction(() => {
    db.prepare(
      `UPDATE file_gc SET ever_referenced=1, orphaned_at=NULL
      WHERE deletion_started_at IS NULL AND path IN (SELECT path FROM live_file_reference)`,
    ).run();
    const markSnapshot =
      db.prepare(`UPDATE file_gc SET ever_referenced=1, orphaned_at=NULL
      WHERE path=? AND deletion_started_at IS NULL`);
    for (const name of snapshots.paths) markSnapshot.run(name);
    db.prepare(
      `UPDATE file_gc SET orphaned_at=? WHERE orphaned_at IS NULL AND purged_at IS NULL
      AND path NOT IN (SELECT path FROM live_file_reference)`,
    ).run(at);
    // A retained snapshot is an active reference, so its grace starts only
    // after it stops being retained, rather than at business-record deletion.
    const protect = db.prepare(
      "UPDATE file_gc SET orphaned_at=NULL WHERE path=? AND deletion_started_at IS NULL",
    );
    for (const name of snapshots.paths) protect.run(name);
  }).immediate();
  const jobs = db
    .prepare(
      `SELECT path, ever_referenced, orphaned_at, deletion_started_at FROM file_gc
    WHERE purged_at IS NULL AND NOT EXISTS(SELECT 1 FROM file f WHERE f.path=file_gc.path AND f.upload_status=0)
      AND (deletion_started_at IS NOT NULL OR
      (orphaned_at IS NOT NULL AND orphaned_at <= CASE WHEN ever_referenced=1 THEN ? ELSE ? END))
    ORDER BY last_attempted_at, orphaned_at, path LIMIT ${BATCH_SIZE}`,
    )
    .all(
      new Date(now - DETACHED_FILE_GRACE_MS).toISOString(),
      new Date(now - TEMP_FILE_GRACE_MS).toISOString(),
    ) as Job[];
  for (const job of jobs) {
    if (result.deleted + result.failed >= BATCH_SIZE) break;
    if (snapshots.paths.has(job.path)) continue;
    const claim = db
      .transaction(() => {
        if (
          publishing(db, now) ||
          snapshotSignature(root) !== snapshots.signature
        ) {
          result.snapshotsChanged = true;
          return false;
        }
        if (
          db
            .prepare("SELECT 1 FROM live_file_reference WHERE path=?")
            .get(job.path)
        )
          return false;
        const changed = db
          .prepare(
            `UPDATE file_gc SET deletion_started_at=COALESCE(deletion_started_at,?), last_error=NULL, last_attempted_at=?
        WHERE path=? AND purged_at IS NULL
          AND NOT EXISTS(SELECT 1 FROM file f WHERE f.path=file_gc.path AND f.upload_status=0)
          AND (deletion_started_at IS NOT NULL OR
          (orphaned_at IS NOT NULL AND orphaned_at<=CASE WHEN ever_referenced=1 THEN ? ELSE ? END))`,
          )
          .run(
            at,
            at,
            job.path,
            new Date(now - DETACHED_FILE_GRACE_MS).toISOString(),
            new Date(now - TEMP_FILE_GRACE_MS).toISOString(),
          );
        if (!changed.changes) return false;
        db.prepare(
          "UPDATE file SET deleted_at=COALESCE(deleted_at,?) WHERE path=?",
        ).run(at, job.path);
        return true;
      })
      .immediate();
    if (result.snapshotsChanged) break;
    if (!claim) continue;
    try {
      // Include all aliases and abandoned staging directories, not only the
      // canonical deduplicated row. Both operations tolerate missing objects.
      const aliases = db
        .prepare(
          "SELECT unique_id, path, storage_upload_id FROM file WHERE path=?",
        )
        .all(job.path) as Pick<
        FileRow,
        "unique_id" | "path" | "storage_upload_id"
      >[];
      for (const file of aliases) await storage.discard(uploadRef(file));
      await storage.remove(job.path);
      db.prepare(
        "UPDATE file_gc SET purged_at=?, last_error=NULL WHERE path=?",
      ).run(at, job.path);
      result.deleted++;
    } catch (error) {
      db.prepare("UPDATE file_gc SET last_error=? WHERE path=?").run(
        error instanceof Error ? error.message : String(error),
        job.path,
      );
      result.failed++;
      onError(error, job.path);
    }
  }
  return result;
}
