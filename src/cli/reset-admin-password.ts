import path from 'node:path';

import { PasswordResetError, openPasswordResetDatabase, passwordResetTarget, resetAdminPassword } from '../admin-password-reset.js';
import { passwordPolicyError, passwordPolicyMessages } from '../password-policy.js';
import { terminalPrompt } from './terminal-prompt.js';

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
    console.log('Usage: npm run admin:reset-password\nRequires an interactive terminal. Reads DATA_DIR (default: ./data).\nThe command prompts for a temporary password; it accepts no password arguments.');
    return;
  }
  if (args.length) throw new PasswordResetError('This command accepts no arguments. Use --help for usage.');
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new PasswordResetError('An interactive terminal is required. Use docker exec -it <container> npm run admin:reset-password.');
  }
  const dataDir = path.resolve(process.env.DATA_DIR || 'data');
  const db = openPasswordResetDatabase(dataDir);
  try {
    const target = passwordResetTarget(db);
    console.log(`Database: ${path.join(dataDir, 'store.db')}\nAdministrator: ${target.email}`);
    console.log('This resets the password, signs out every browser session, and requires a password change at the next sign-in.\nStore content, settings, Store keys, and API tokens are preserved.');
    if (await terminalPrompt('Type RESET to continue: ') !== 'RESET') {
      console.log('Cancelled. No password was reset.');
      return;
    }
    const password = await terminalPrompt('Temporary password (hidden): ', true);
    const error = passwordPolicyError(password);
    if (error) throw new PasswordResetError(`${passwordPolicyMessages[error]} No password was reset.`);
    const confirmation = await terminalPrompt('Confirm temporary password (hidden): ', true);
    if (password !== confirmation) throw new PasswordResetError('Passwords do not match. No password was reset.');
    const result = await resetAdminPassword(db, target.id, password);
    console.log(`[${result.resetAt}] Password reset for ${result.email}. Revoked ${result.revokedSessions} browser session(s).`);
    console.log('Sign in with the existing email and temporary password, then change it on the initial-password page.');
  } finally {
    db.close();
  }
}

main().catch((error: unknown) => {
  // Never print a stack, SQL, or raw native error that could include credentials.
  process.exitCode = 1;
  console.error(error instanceof PasswordResetError ? error.message : 'Password reset failed. Check the store database schema and write permissions.');
});
