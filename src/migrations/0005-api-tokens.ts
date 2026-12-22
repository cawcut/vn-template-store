import type { Migration } from './types.js';

// Admin API tokens: let scripts and AI assistants (MCP) act as the admin
// without a browser session. Only the SHA-256 of a token is kept, like the
// Store key's. A revoked token keeps its row, with revoked_at set.
const apiTokens: Migration = {
  id: '0005-api-tokens',
  up(db) {
    db.exec(`
      CREATE TABLE api_token (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        token_prefix TEXT NOT NULL,
        created_at TEXT NOT NULL,
        last_used_at TEXT,
        revoked_at TEXT
      )
    `);
    db.exec('CREATE INDEX idx_api_token_revoked_at ON api_token (revoked_at)');
  },
};

export default apiTokens;
