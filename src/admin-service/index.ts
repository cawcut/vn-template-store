import type { StoreContext } from '../context.js';
import { createApiTokenService } from './api-tokens.js';
import { createCategoryService } from './categories.js';
import { createCollectionService } from './collections.js';
import { createOverviewService } from './overview.js';
import { createSettingsService } from './settings.js';
import { createTemplateService } from './templates.js';
import { createUploadService } from './uploads.js';
import { createWorkflowService } from './workflow-templates.js';

export type { Problem, Result } from './result.js';

// Everything the store's admin can do, apart from signing in and changing
// the password. Inputs are raw JSON values (request bodies, query values,
// path ids as strings or numbers); each operation validates them and
// returns a value or a Problem, never throwing for bad input. The admin
// REST routes are thin wrappers around it, and so are other admin entry
// points (such as MCP), so every entry point shares one set of rules.
export function createAdminService({ db, storage, config }: StoreContext) {
  const workflow = createWorkflowService(db, storage, config);
  return {
    apiTokens: createApiTokenService(db, config),
    overview: createOverviewService(db, config),
    settings: createSettingsService(db, config.adminGateway ? config.publicUrl : undefined),
    templates: createTemplateService(db, config, workflow),
    workflow,
    categories: createCategoryService(db),
    collections: createCollectionService(db, config),
    uploads: createUploadService(db, storage, config),
  };
}

export type AdminService = ReturnType<typeof createAdminService>;
