import type Database from 'better-sqlite3';

import type { UploadRef } from './storage.js';

// Media types the app sends when publishing a template (the client's
// FRVPostType; not the same enum as creation_type): the preview video, the
// cover image, a template's own background music, the VNT package of a
// video template or of a graphic template, and an AIKit template's AI zip
// (10032 is VN's AI 2.0 zip), and the inputs definition of a Workflow
// template (10033, a JSON file).
export const MEDIA_TYPE = {
  COVER_IMG: 1,
  PHOTO: 2,
  VIDEO: 3,
  MP3: 4,
  VNT: 11,
  BACKGROUND: 13,
  GRAPHIC_VNT: 14,
  AI_ZIP: 10031,
  AI_ZIP_V2: 10032,
  WORKFLOW_INPUTS: 10033,
} as const;

// What a template's vnt_url may point at.
export const VNT_MEDIA_TYPES: readonly number[] = [MEDIA_TYPE.VNT, MEDIA_TYPE.GRAPHIC_VNT];

// What a template's ai_zip_url may point at.
export const AI_ZIP_MEDIA_TYPES: readonly number[] = [MEDIA_TYPE.AI_ZIP, MEDIA_TYPE.AI_ZIP_V2];

export const UPLOAD_STATUS = {
  INIT: 0,
  SUCCESS: 1,
  FAIL: 2,
} as const;

export interface FileRow {
  id: number;
  unique_id: string;
  media_type: number;
  path: string;
  size: number;
  md5: string;
  upload_status: number;
  upload_token: string;
  multipart_upload_id: string | null;
  multipart_part_size: number | null;
  multipart_part_num: number | null;
  storage_upload_id: string | null;
  created_at: string;
}

// The file name extension decides the Content-Type /files serves, so the
// download URL handed out before the upload already has the right one.
const EXTENSIONS: Record<number, string> = {
  [MEDIA_TYPE.COVER_IMG]: '.jpg',
  [MEDIA_TYPE.PHOTO]: '.jpg',
  [MEDIA_TYPE.BACKGROUND]: '.jpg',
  [MEDIA_TYPE.VIDEO]: '.mp4',
  // The app converts template background music to m4a before uploading.
  [MEDIA_TYPE.MP3]: '.m4a',
  [MEDIA_TYPE.VNT]: '.vnt',
  // VN names a graphic VNT .flow; files stored before keep .vnt.
  [MEDIA_TYPE.GRAPHIC_VNT]: '.flow',
  [MEDIA_TYPE.AI_ZIP]: '.zip',
  [MEDIA_TYPE.AI_ZIP_V2]: '.zip',
  [MEDIA_TYPE.WORKFLOW_INPUTS]: '.json',
};

export function fileNameFor(uniqueId: string, mediaType: number): string {
  return `${uniqueId}${EXTENSIONS[mediaType] ?? '.bin'}`;
}

const COLUMNS =
  'id, unique_id, media_type, path, size, md5, upload_status, upload_token, multipart_upload_id, multipart_part_size, multipart_part_num, storage_upload_id, created_at';

export interface NewFile {
  uniqueId: string;
  mediaType: number;
  path: string;
  size: number;
  md5: string;
  uploadStatus: number;
  uploadToken: string;
  multipartUploadId?: string;
  multipartPartSize?: number;
  multipartPartNum?: number;
  storageUploadId?: string | null;
}

export function insertFile(db: Database.Database, file: NewFile): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO file (unique_id, media_type, path, size, md5, upload_status, upload_token,
       multipart_upload_id, multipart_part_size, multipart_part_num, storage_upload_id, created_at, updated_at)
     VALUES (@uniqueId, @mediaType, @path, @size, @md5, @uploadStatus, @uploadToken,
       @multipartUploadId, @multipartPartSize, @multipartPartNum, @storageUploadId, @now, @now)`,
  ).run({
    multipartUploadId: null,
    multipartPartSize: null,
    multipartPartNum: null,
    storageUploadId: null,
    ...file,
    now,
  });
}

export function getFileByUniqueId(db: Database.Database, uniqueId: string): FileRow | undefined {
  return db.prepare(`SELECT ${COLUMNS} FROM file WHERE unique_id = ? AND deleted_at IS NULL`).get(uniqueId) as
    | FileRow
    | undefined;
}

// An uploaded file a template may point at, found by the name in its URL.
export function getUploadedFileByPath(db: Database.Database, path: string): FileRow | undefined {
  return db
    .prepare(`SELECT ${COLUMNS} FROM file WHERE path = ? AND upload_status = ? AND deleted_at IS NULL ORDER BY id LIMIT 1`)
    .get(path, UPLOAD_STATUS.SUCCESS) as FileRow | undefined;
}

// Soft-deleted aliases remain readable through their grace period. A GC
// claim prevents signing any new download URL for that physical path.
export function servableFileExists(db: Database.Database, path: string): boolean {
  return db.prepare(`SELECT 1 FROM file WHERE path = ? AND upload_status = ?
    AND NOT EXISTS(SELECT 1 FROM file_gc g WHERE g.path=file.path AND g.deletion_started_at IS NOT NULL) LIMIT 1`).get(path, UPLOAD_STATUS.SUCCESS) !== undefined;
}

export function getUploadedFileByMd5(db: Database.Database, md5: string): FileRow | undefined {
  return db
    .prepare(`SELECT ${COLUMNS} FROM file WHERE md5 = ? AND upload_status = ? AND deleted_at IS NULL ORDER BY id LIMIT 1`)
    .get(md5, UPLOAD_STATUS.SUCCESS) as FileRow | undefined;
}

export function setUploadStatus(db: Database.Database, id: number, status: number, size?: number): void {
  db.prepare(
    `UPDATE file SET upload_status = @status, size = COALESCE(@size, size), updated_at = @now WHERE id = @id`,
  ).run({ id, status, size: size ?? null, now: new Date().toISOString() });
}

// Bytes part `partNumber` of a multipart upload must hold: the agreed part
// size, except the last part, which holds what is left of the file. For a
// multipart row, `size` is the file_size declared at media/new.
export function expectedPartLength(file: FileRow, partNumber: number): number {
  const partSize = file.multipart_part_size ?? 0;
  const partNum = file.multipart_part_num ?? 0;
  return partNumber < partNum ? partSize : file.size - (partNum - 1) * partSize;
}

// The file's upload, as storage sees it.
export function uploadRef(file: Pick<FileRow, 'unique_id' | 'path' | 'storage_upload_id'>): UploadRef {
  return { stagingId: file.unique_id, name: file.path, uploadId: file.storage_upload_id };
}

// Whether an upload's URLs have expired.
export function uploadExpired(file: FileRow, expireSeconds: number, now = Date.now()): boolean {
  return now - new Date(file.created_at).getTime() > expireSeconds * 1000;
}

const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.json': 'application/json',
  '.m4a': 'audio/mp4',
  '.zip': 'application/zip',
};

// The Content-Type a stored file is served with, from its name.
export function contentTypeFor(name: string): string {
  const extension = /\.[^.]+$/.exec(name)?.[0] ?? '';
  return CONTENT_TYPES[extension] ?? 'application/octet-stream';
}
