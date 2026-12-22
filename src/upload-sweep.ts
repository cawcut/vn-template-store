import type Database from 'better-sqlite3';

import { UPLOAD_STATUS, setUploadStatus, uploadRef, type FileRow } from './media.js';
import type { FileStorage } from './storage.js';

// How often the server looks for abandoned uploads.
export const SWEEP_INTERVAL_MS = 60 * 60 * 1000;

// Marks uploads still waiting for data after their URLs expired as failed
// and frees what they stored (an S3 multipart upload is aborted). Returns
// how many it swept.
export async function sweepExpiredUploads(db: Database.Database, storage: FileStorage, now = Date.now(), onError?: (error: unknown, filePath: string) => void): Promise<number> {
  const cutoff = new Date(now - storage.uploadExpireSeconds * 1000).toISOString();
  const expired = db
    .prepare(
      `SELECT id, unique_id, path, storage_upload_id FROM file
       WHERE upload_status = ? AND created_at < ? AND deleted_at IS NULL`,
    )
    .all(UPLOAD_STATUS.INIT, cutoff) as Array<Pick<FileRow, 'id' | 'unique_id' | 'path' | 'storage_upload_id'>>;
  let swept = 0;
  for (const file of expired) {
    try {
      await storage.discard(uploadRef(file));
      setUploadStatus(db, file.id, UPLOAD_STATUS.FAIL);
      swept++;
    } catch (error) {
      // Leave INIT retryable if storage cleanup failed.
      if (!onError) throw error;
      onError(error, file.path);
    }
  }
  return swept;
}
