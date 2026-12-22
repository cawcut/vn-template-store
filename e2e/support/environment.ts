import { randomBytes } from 'node:crypto';

// Inherited by Playwright workers and child servers; never written to disk.
process.env.E2E_OWNER_PASSWORD ??= `E2e-${randomBytes(24).toString('hex')}`;
process.env.E2E_AUTH_SECRET ??= randomBytes(32).toString('hex');
export const ownerEmail = 'collection-e2e@example.test';
export const ownerPassword = process.env.E2E_OWNER_PASSWORD;
export const apiPort = Number(process.env.E2E_API_PORT ?? 3417);
export const webPort = Number(process.env.E2E_WEB_PORT ?? 8917);
export const apiURL = `http://127.0.0.1:${apiPort}`;
export const webURL = `http://127.0.0.1:${webPort}`;
export const mediaIds = {
  cover: '11111111111111111111111111111111',
  banner: '22222222222222222222222222222222',
};
