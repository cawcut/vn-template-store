import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import type Database from 'better-sqlite3';
import { insertFile, MEDIA_TYPE, UPLOAD_STATUS } from './media.js';
import { meter, type FileStorage } from './storage.js';

const execute = promisify(execFile);
const encodeTimeout = 120_000;
const leaseDuration = 5 * 60_000;
const retryDelay = 60_000;
const maxAttempts = 3;

type Job = {
  template_id: number;
  kind: 'cover' | 'preview';
  max_edge: number;
  quality: 'balanced' | 'high' | 'original';
  path: string;
  size: number;
  attempts: number;
};

function claimJob(db: Database.Database, token: string) {
  return db.transaction(() => {
    const now = Date.now();
    const job = db.prepare(`
      SELECT j.template_id,j.kind,j.max_edge,j.quality,j.attempts,f.path,f.size
      FROM template_media_optimization j
      JOIN template t ON t.id=j.template_id
      JOIN file f ON f.id=j.source_file_id
      WHERE j.done=0 AND j.ready_at<=? AND j.attempts<?
        AND t.status='listed' AND t.deleted_at IS NULL
        AND f.upload_status=1 AND f.deleted_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM template_media_optimization running
          WHERE running.lease IS NOT NULL AND running.done=0 AND running.ready_at>?)
      ORDER BY j.ready_at,j.template_id,j.kind LIMIT 1
    `).get(now, maxAttempts, now) as Job | undefined;
    if (!job) return;
    db.prepare(`UPDATE template_media_optimization SET ready_at=?,lease=?,attempts=attempts+1
      WHERE template_id=? AND kind=?`).run(now + leaseDuration, token, job.template_id, job.kind);
    return job;
  }).immediate();
}

function encoding(job: Job) {
  const cover = job.kind === 'cover';
  const high = job.quality === 'high';
  const edge = job.max_edge;
  const scale = `scale=w='min(iw,${edge})':h='min(ih,${edge})':force_original_aspect_ratio=decrease`;
  return cover
    ? ['-vf', scale, '-frames:v', '1', '-an', '-c:v', 'libwebp', '-quality', '82']
    : ['-vf', scale + ':force_divisible_by=2', '-map', '0:a:0?',
      '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
      '-crf', high ? '20' : '23', '-maxrate', high ? '2200k' : '1500k',
      '-bufsize', high ? '4400k' : '3000k', '-fpsmax', high ? '60' : '30',
      '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart'];
}

async function createDerivative(db: Database.Database, storage: FileStorage, job: Job, token: string, maxBytes: number, signal: AbortSignal) {
  if (job.size <= 0 || job.size > maxBytes) return;
  const cover = job.kind === 'cover';
  const id = randomUUID().replaceAll('-', '');
  const name = id + (cover ? '.webp' : '.mp4');
  const ref = { stagingId: id, name, uploadId: null };
  const directory = await mkdtemp(path.join(tmpdir(), 'vn-media-'));
  try {
    const source = path.join(directory, 'source');
    const output = path.join(directory, name);
    const counter = meter(Math.min(job.size, maxBytes));
    await pipeline(await storage.openRead(job.path, signal), counter.stream, createWriteStream(source), { signal });
    if (counter.result().size !== job.size) throw new Error('Stored source changed size');
    await execute('ffmpeg', [
      '-nostdin', '-hide_banner', '-loglevel', 'error',
      '-protocol_whitelist', 'file',
      '-format_whitelist', cover ? 'jpeg_pipe,png_pipe,webp_pipe,gif,avif,image2' : 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm',
      '-threads', '1', '-filter_threads', '1', '-i', source,
      '-map', '0:v:0', '-map_metadata', '-1', '-map_chapters', '-1',
      ...encoding(job), '-threads', '1', output,
    ], { timeout: encodeTimeout, killSignal: 'SIGKILL', signal });
    const size = (await stat(output)).size;
    if (size === 0 || size > job.size * 0.9) return;
    const current = db.prepare('SELECT 1 FROM template_media_optimization WHERE template_id=? AND kind=? AND lease=?');
    if (!current.get(job.template_id, job.kind, token)) return;
    const received = await storage.stageWhole(ref, createReadStream(output, { signal }), size);
    insertFile(db, {
      uniqueId: id, mediaType: cover ? MEDIA_TYPE.COVER_IMG : MEDIA_TYPE.VIDEO,
      path: name, size, md5: received.md5, uploadStatus: UPLOAD_STATUS.INIT, uploadToken: randomUUID(),
    });
    if (await storage.commitWhole(ref) !== size) throw new Error('Derivative storage size mismatch');
    db.transaction(() => {
      db.prepare('UPDATE file SET upload_status=? WHERE unique_id=?').run(UPLOAD_STATUS.SUCCESS, id);
      db.prepare(`UPDATE template_media_optimization SET output_file_id=(SELECT id FROM file WHERE unique_id=?)
        WHERE template_id=? AND kind=? AND lease=?`).run(id, job.template_id, job.kind, token);
    }).immediate();
  } catch (error) {
    try {
      await storage.discard(ref);
      await storage.remove(name);
      db.prepare('UPDATE file SET upload_status=? WHERE unique_id=?').run(UPLOAD_STATUS.FAIL, id);
    } catch {
      // Leave unfinished files for the upload and orphan sweeps.
    }
    throw error;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export async function optimizeNextMedia(db: Database.Database, storage: FileStorage, maxBytes: number, signal: AbortSignal, onError: (error: unknown) => void) {
  const token = randomUUID();
  const job = claimJob(db, token);
  if (!job) return;
  try {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(leaseDuration - 30_000)]);
    await createDerivative(db, storage, job, token, maxBytes, deadline);
    db.prepare('UPDATE template_media_optimization SET done=1,lease=NULL WHERE lease=?').run(token);
  } catch (error) {
    if (!signal.aborted) onError(error);
    db.prepare(`UPDATE template_media_optimization SET lease=NULL,ready_at=?,done=?,attempts=?
      WHERE lease=?`).run(
      Date.now() + (signal.aborted ? 0 : retryDelay),
      Number(!signal.aborted && job.attempts + 1 >= maxAttempts),
      signal.aborted ? job.attempts : job.attempts + 1,
      token,
    );
  }
}

export function startMediaOptimizer(db: Database.Database, storage: FileStorage, maxBytes: number, onError: (error: unknown) => void) {
  const controller = new AbortController();
  let running: Promise<void> | undefined;
  const timer = setInterval(() => {
    if (running) return;
    running = optimizeNextMedia(db, storage, maxBytes, controller.signal, onError)
      .catch(onError).finally(() => { running = undefined; });
  }, 3000);
  timer.unref();
  return async () => {
    clearInterval(timer);
    controller.abort();
    await running;
  };
}
