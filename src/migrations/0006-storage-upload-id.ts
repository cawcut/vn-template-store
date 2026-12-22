import type { Migration } from './types.js';

// The storage's own id for a multipart upload (S3's UploadId). Kept apart
// from multipart_upload_id, which marks where an upload came from (the
// app's id, or admin / mcp) and is what the app sees.
const storageUploadId: Migration = {
  id: '0006-storage-upload-id',
  up(db) {
    db.exec('ALTER TABLE file ADD COLUMN storage_upload_id TEXT');
  },
};

export default storageUploadId;
