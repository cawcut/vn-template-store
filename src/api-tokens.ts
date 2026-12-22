import type Database from 'better-sqlite3';
import { createHash, randomBytes } from 'node:crypto';

export const API_TOKEN_LIMITS = {
  NAME: 64,
  // Live (unrevoked) tokens at once.
  COUNT: 20,
} as const;

// "vnts_" marks a VN template store token, so secret scanners can spot one.
const TOKEN_PREFIX = 'vnts_';
// The prefix plus four characters, shown in lists to tell tokens apart.
const SHOWN_LENGTH = TOKEN_PREFIX.length + 4;
// last_used_at is written at most this often per token, not on every request.
const LAST_USED_RESOLUTION_MS = 60 * 1000;

export interface ApiTokenRow {
  id: number;
  name: string;
  token_prefix: string;
  created_at: string;
  last_used_at: string | null;
}

const COLUMNS = 'id, name, token_prefix, created_at, last_used_at';

// Tokens are long random strings, so a plain SHA-256 is enough at rest.
function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function looksLikeApiToken(value: string): boolean {
  return value.startsWith(TOKEN_PREFIX);
}

export function listApiTokens(db: Database.Database): ApiTokenRow[] {
  return db.prepare(`SELECT ${COLUMNS} FROM api_token WHERE revoked_at IS NULL ORDER BY id DESC`).all() as ApiTokenRow[];
}

export function countApiTokens(db: Database.Database): number {
  return (db.prepare('SELECT COUNT(*) AS count FROM api_token WHERE revoked_at IS NULL').get() as { count: number }).count;
}

// Whether a live token already uses this name, any case.
export function apiTokenNameTaken(db: Database.Database, name: string): boolean {
  return db.prepare('SELECT 1 FROM api_token WHERE revoked_at IS NULL AND unicode_lower(name) = ?').get(name.toLowerCase()) !== undefined;
}

// Creates a token and returns its row and the token itself; only the hash
// is kept, so this is the one time the token can be read.
export function insertApiToken(db: Database.Database, name: string): { row: ApiTokenRow; token: string } {
  const token = `${TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
  const result = db
    .prepare('INSERT INTO api_token (name, token_hash, token_prefix, created_at) VALUES (?, ?, ?, ?)')
    .run(name, hashToken(token), token.slice(0, SHOWN_LENGTH), new Date().toISOString());
  const row = db.prepare(`SELECT ${COLUMNS} FROM api_token WHERE id = ?`).get(result.lastInsertRowid) as ApiTokenRow;
  return { row, token };
}

// Revokes a live token at once; false when there is no such live token.
export function revokeApiToken(db: Database.Database, id: number): boolean {
  return db.prepare('UPDATE api_token SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL').run(new Date().toISOString(), id).changes > 0;
}

// The API token of an "Authorization: Bearer <token>" header, or of a bare
// "Authorization: vnts_..." (the way the VN app sends its Store key).
export function bearerToken(header: string | undefined): string | undefined {
  const value = (header ?? '').trim();
  const match = /^Bearer +(\S+)$/i.exec(value);
  if (match) return match[1];
  return looksLikeApiToken(value) ? value : undefined;
}

// The live token matching this value, marked as used; undefined otherwise.
export function useApiToken(db: Database.Database, token: string): ApiTokenRow | undefined {
  if (!looksLikeApiToken(token)) return undefined;
  const row = db.prepare(`SELECT ${COLUMNS} FROM api_token WHERE token_hash = ? AND revoked_at IS NULL`).get(hashToken(token)) as
    | ApiTokenRow
    | undefined;
  if (!row) return undefined;
  const now = new Date();
  if (!row.last_used_at || now.getTime() - new Date(row.last_used_at).getTime() >= LAST_USED_RESOLUTION_MS) {
    db.prepare('UPDATE api_token SET last_used_at = ? WHERE id = ?').run(now.toISOString(), row.id);
    row.last_used_at = now.toISOString();
  }
  return row;
}
