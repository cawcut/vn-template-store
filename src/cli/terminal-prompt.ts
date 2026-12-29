import { PasswordResetError } from '../admin-password-reset.js';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

/** Read hidden input with terminal line editing, without printing even a mask. */
export async function terminalPrompt(message: string, secret = false): Promise<string> {
  process.stdout.write(message);
  const muted = secret ? new Writable({ write(_chunk, _encoding, done) { done(); } }) : undefined;
  const terminal = createInterface({
    input: process.stdin,
    output: muted ?? process.stdout,
    terminal: true,
    historySize: 0,
  });
  try {
    return await new Promise<string>((resolve, reject) => {
      terminal.once('line', resolve);
      terminal.once('SIGINT', () => reject(new PasswordResetError('Cancelled. No password was reset.')));
      terminal.once('close', () => reject(new PasswordResetError('Input closed. No password was reset.')));
    });
  } finally {
    terminal.close();
    muted?.end();
    if (secret) process.stdout.write('\n');
  }
}
