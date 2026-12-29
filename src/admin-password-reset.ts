import Database from 'better-sqlite3';
import { hashPassword } from 'better-auth/crypto';
import path from 'node:path';

import { passwordPolicyError, passwordPolicyMessages } from './password-policy.js';

export class PasswordResetError extends Error {}

export function openPasswordResetDatabase(dataDir: string) {
  // Recovery must never create a new store or run migrations on the wrong path.
  let db: Database.Database;
  try {
    db = new Database(path.join(dataDir, 'store.db'), { fileMustExist: true });
  } catch {
    throw new PasswordResetError('Could not open the existing store database. Check DATA_DIR and file permissions. No password was reset.');
  }
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  return db;
}

export function passwordResetTarget(db: Database.Database): { id: string; email: string } {
  const users = db.prepare('SELECT id, email FROM user').all() as { id: string; email: string }[];
  if (users.length !== 1) throw new PasswordResetError('Expected exactly one administrator. No password was reset.');
  const user = users[0];
  const credentials = db.prepare("SELECT id FROM account WHERE userId = ? AND providerId = 'credential'").all(user.id);
  if (credentials.length !== 1) throw new PasswordResetError('Expected exactly one password account. No password was reset.');
  return user;
}

export async function resetAdminPassword(db: Database.Database, targetId: string, password: string) {
  const policyError = passwordPolicyError(password);
  if (policyError) throw new PasswordResetError(passwordPolicyMessages[policyError]);
  const hash = await hashPassword(password);
  return db.transaction(() => {
    // Recheck inside the write transaction after the operator's confirmation.
    const target = passwordResetTarget(db);
    if (target.id !== targetId) throw new PasswordResetError('The administrator changed. Run the command again.');
    const resetAt = new Date().toISOString();
    db.prepare("UPDATE account SET password = ?, updatedAt = ? WHERE userId = ? AND providerId = 'credential'")
      .run(hash, resetAt, target.id);
    db.prepare('UPDATE user SET mustChangePassword = 1, updatedAt = ? WHERE id = ?').run(resetAt, target.id);
    const revoked = db.prepare('DELETE FROM session WHERE userId = ?').run(target.id);
    return { email: target.email, revokedSessions: revoked.changes, resetAt };
  }).immediate();
}
