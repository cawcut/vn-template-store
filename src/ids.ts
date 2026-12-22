import { randomBytes, randomUUID } from 'node:crypto';

// 32 lowercase hex characters, the shape VN uses for internal_id and
// template uuid.
export function newId(): string {
  return randomUUID().replaceAll('-', '');
}

export function newToken(): string {
  return randomBytes(24).toString('base64url');
}

// A path id: a positive integer written plainly (no sign, exponent or hex).
export function parseId(value: string): number | undefined {
  return /^[1-9][0-9]{0,15}$/.test(value) ? Number(value) : undefined;
}
