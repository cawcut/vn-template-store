import type Database from 'better-sqlite3';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { passwordPolicyError, passwordPolicyMessages } from './password-policy.js';
import { hashPassword } from 'better-auth/crypto';
import { getMigrations } from 'better-auth/db/migration';
import { randomUUID } from 'node:crypto';

import type { Config } from './config.js';

export const AUTH_BASE_PATH = '/api/auth';

// The Vite dev server's origin, trusted outside production so `npm run dev`
// in web/ can sign in through its proxy.
const DEV_WEB_ORIGIN = 'http://localhost:8888';

// The header auth-routes sets to the client address Fastify resolved
// (honouring TRUST_PROXY), replacing anything the client sent.
export const CLIENT_IP_HEADER = 'x-store-client-ip';

// Origins the admin page may be used from: PUBLIC_URL, plus the Vite dev
// server outside production.
export function trustedOrigins(config: Config): string[] {
  if (config.adminGateway) return [config.adminGateway.origin];
  const origin = new URL(config.publicUrl).origin;
  return process.env.NODE_ENV === 'production' ? [origin] : [origin, DEV_WEB_ORIGIN];
}

function createBetterAuth(db: Database.Database, config: Config) {
  const gateway = config.adminGateway;
  const origin = gateway?.origin ?? new URL(config.publicUrl).origin;
  return betterAuth({
    database: db,
    baseURL: origin,
    basePath: (gateway?.prefix ?? '') + AUTH_BASE_PATH,
    secret: config.authSecret,
    trustedOrigins: trustedOrigins(config),
    // One admin, seeded from ADMIN_EMAIL / ADMIN_PASSWORD; nobody signs up.
    // disableSignUp also blocks server-side signUpEmail, so seedAdmin
    // writes the rows itself.
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (!['/change-password', '/reset-password', '/set-password'].includes(ctx.path)) return;
        const password = ctx.path === '/set-password' ? ctx.body?.password : ctx.body?.newPassword;
        if (typeof password !== 'string') return;
        const error = passwordPolicyError(password);
        if (error) throw new APIError('BAD_REQUEST', { code: 'WEAK_PASSWORD', message: passwordPolicyMessages[error] });
      }),
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 8,
    },
    user: {
      additionalFields: {
        // Set on the seeded admin, so the password from .env is replaced at
        // the first sign-in. Never settable from a request body.
        mustChangePassword: {
          type: 'boolean',
          required: false,
          input: false,
          defaultValue: false,
        },
      },
    },
    // Sign-in attempts are limited per client address. Better Auth would
    // trust X-Forwarded-For by default, which a client can forge; it reads
    // only the address the store itself resolved.
    rateLimit: {
      enabled: config.authRateLimit,
    },
    advanced: {
      ...(gateway && {
        disableOriginCheck: false,
        useSecureCookies: true,
        cookiePrefix: `vn-${gateway.prefix.slice(1) || 'demo'}`,
        // Admin pages load sessions through /api. Scope root sessions there
        // so browsers do not send the cookie to a prefixed market's API.
        defaultCookieAttributes: { path: gateway.prefix || '/api' },
      }),
      ipAddress: {
        ipAddressHeaders: [CLIENT_IP_HEADER],
      },
    },
  });
}

export type StoreAuth = ReturnType<typeof createBetterAuth>;

// Creates the admin account on first start. Later starts leave it alone, so
// a password changed in the admin page is not reset by a stale .env, and a
// changed ADMIN_EMAIL does not add a second account.
async function seedAdmin(db: Database.Database, config: Config, log: (message: string) => void): Promise<void> {
  if (!config.adminEmail || !config.adminPassword) {
    const admins = db.prepare('SELECT COUNT(*) AS count FROM user').get() as { count: number };
    if (admins.count === 0) log('ADMIN_EMAIL and ADMIN_PASSWORD are not set; the admin page has no account to sign in with');
    return;
  }
  // Only ever one account: once it exists, ADMIN_EMAIL changes nothing.
  if (db.prepare('SELECT id FROM user LIMIT 1').get()) return;

  // Hash first and write both rows in one transaction, so a crash cannot
  // leave a user without a password that the check above would then skip.
  const passwordHash = await hashPassword(config.adminPassword);
  const now = new Date().toISOString();
  const userId = randomUUID();
  db.transaction(() => {
    db.prepare(
      `INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt, mustChangePassword)
       VALUES (@id, 'Admin', @email, 0, @now, @now, 1)`,
    ).run({ id: userId, email: config.adminEmail, now });
    db.prepare(
      `INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt)
       VALUES (@id, @userId, 'credential', @userId, @password, @now, @now)`,
    ).run({ id: randomUUID(), userId, password: passwordHash, now });
  })();
}

export async function createAuth(db: Database.Database, config: Config, log: (message: string) => void): Promise<StoreAuth> {
  const auth = createBetterAuth(db, config);
  // Better Auth's own tables (user, session, account, verification).
  const { runMigrations } = await getMigrations(auth.options);
  await runMigrations();
  await seedAdmin(db, config, log);
  return auth;
}

export function clearMustChangePassword(db: Database.Database, userId: string): void {
  db.prepare('UPDATE user SET mustChangePassword = 0, updatedAt = ? WHERE id = ?').run(new Date().toISOString(), userId);
}
