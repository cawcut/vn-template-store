import { parseId } from '../ids.js';

// Why an admin operation was refused: a stable error code and message, as
// the admin REST API sends them, and the HTTP status REST uses for it.
export interface Problem {
  status: 400 | 404 | 409 | 413 | 502;
  error: string;
  message: string;
}

export type Result<T> = { ok: true; value: T } | { ok: false; problem: Problem };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

// Frozen, as services hand out shared problems (such as one not_found) to
// every caller.
export function fail(status: Problem['status'], error: string, message: string): { ok: false; problem: Problem } {
  return Object.freeze({ ok: false as const, problem: Object.freeze({ status, error, message }) });
}

// An id from a path segment ("12") or a JSON number (12); undefined for
// anything else.
export function toId(value: unknown): number | undefined {
  if (typeof value === 'string') return parseId(value);
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

// A field of a request body, or undefined when the body is not an object.
export function field(body: unknown, name: string): unknown {
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>)[name] : undefined;
}

export function isObject(body: unknown): body is Record<string, unknown> {
  return typeof body === 'object' && body !== null && !Array.isArray(body);
}
