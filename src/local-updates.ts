import { createWriteStream } from 'node:fs';
import { readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

const maxPackageBytes = 1024 * 1024 * 1024;
const session = { config: { sessionOnly: true } };
export const localUpdateJob = z.object({
  id: z.uuid(),
  status: z.enum(['checking', 'ready', 'queued', 'running', 'succeeded', 'failed']),
  version: z.string().optional(),
  commit: z.string().optional(),
  platform: z.string().optional(),
  sha256: z.string().optional(),
  message: z.string().optional(),
});
export const localUpdateState = z.object({ enabled: z.boolean(), job: localUpdateJob.nullable() });
export const localUpdateApply = z.strictObject({ id: z.uuid() });
type Job = z.infer<typeof localUpdateJob>;

export const localUpdateRoutes: FastifyPluginAsync<{ directory?: string }> = async (app, { directory }) => {
  const jobFile = path.join(directory ?? '.', 'job.json');
  let uploading = false;
  const available = async () => {
    if (!directory) return false;
    const heartbeat = await stat(path.join(directory, 'runner')).catch(() => null);
    return heartbeat !== null && Date.now() - heartbeat.mtimeMs < 20_000;
  };
  const current = async () => {
    if (!directory) return null;
    try {
      return localUpdateJob.parse(JSON.parse(await readFile(jobFile, 'utf8')));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  };
  const save = async (job: Job) => {
    const next = jobFile + '.' + randomUUID();
    try {
      await writeFile(next, JSON.stringify(job), { flag: 'wx', mode: 0o600 });
      await rename(next, jobFile);
    } finally {
      await rm(next, { force: true });
    }
  };

  app.get('/qa-update', session, async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    return { enabled: await available(), job: await current() };
  });

  app.post('/qa-update', session, async (request, reply) => {
    if (!directory || !await available()) return reply.code(409).send({ error: 'local_updater_unavailable', message: 'The local update runner is unavailable.' });
    if (uploading) return reply.code(409).send({ error: 'local_update_busy', message: 'An update package is already uploading.' });
    uploading = true;
    const id = randomUUID();
    const archive = path.join(directory, id + '.zip');
    let staged = false;
    try {
      const previous = await current();
      if (previous && ['checking', 'queued', 'running'].includes(previous.status)) {
        return reply.code(409).send({ error: 'local_update_busy', message: 'A local update is already in progress.' });
      }
      if (!request.isMultipart()) return reply.code(400).send({ error: 'invalid_package', message: 'Select a ZIP update package.' });
      const part = await request.file({ limits: { fileSize: maxPackageBytes, files: 1, parts: 1 }, throwFileSizeLimit: false });
      if (!part) return reply.code(400).send({ error: 'invalid_package', message: 'Select a ZIP update package.' });
      await pipeline(part.file, createWriteStream(archive, { flags: 'wx', mode: 0o600 }));
      if (part.file.truncated) return reply.code(413).send({ error: 'package_too_large', message: 'The update package exceeds 1 GiB.' });
      const job: Job = { id, status: 'checking' };
      await save(job);
      staged = true;
      if (previous) await rm(path.join(directory, previous.id + '.zip'), { force: true });
      return reply.code(202).send(job);
    } finally {
      uploading = false;
      if (!staged) await rm(archive, { force: true });
    }
  });

  app.post('/qa-update/apply', session, async (request, reply) => {
    if (!directory || !await available() || uploading) {
      return reply.code(409).send({ error: 'local_updater_unavailable', message: 'The local update runner is unavailable or busy.' });
    }
    const input = localUpdateApply.safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: 'invalid_package', message: 'Select a verified update package.' });
    uploading = true;
    try {
      const job = await current();
      if (!job || job.id !== input.data.id || job.status !== 'ready') {
        return reply.code(409).send({ error: 'local_update_busy', message: 'The selected local package is no longer ready.' });
      }
      const queued = { ...job, status: 'queued' } as const;
      await save(queued);
      return reply.code(202).send(queued);
    } finally {
      uploading = false;
    }
  });
};
