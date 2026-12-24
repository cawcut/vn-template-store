import { presentationSchema } from '../showcase-presentation.js';
import { z } from 'zod';

import { CREATION_TYPES_TEXT } from '../templates.js';
import { localUpdateApply, localUpdateJob, localUpdateState } from '../local-updates.js';
import { softwareUpdate } from '../release-updates.js';
import { upgradeExecution, upgradeExecutionId, upgradeRequest } from '../aws-upgrade.js';

import {
  adminBanner,
  adminCollection,
  bannerBulkChanges,
  bannerChanges,
  batchIdsBody,
  collectionBulkChanges,
  newBanner,
  publicBanner,
  adminTemplate,
  adminTemplateDetail,
  apiSchemas,
  apiTokenList,
  category,
  categoryChanges,
  categoryBulkChanges,
  collectionChanges,
  collectionSort,
  collectionTemplate,
  createdApiToken,
  idParams,
  newApiToken,
  newCategory,
  newCollection,
  newTemplate,
  newWorkflowTemplate,
  workflowImport,
  workflowImportPreview,
  workflowImportRequest,
  newUpload,
  order,
  page,
  pagingQuery,
  publicCategory,
  publicCollection,
  settings,
  settingsChanges,
  siteLanguage,
  templateBatch,
  templateChanges,
  templateDetail,
  templateStatus,
  templateSummary,
  upload,
} from './schemas.js';

// Who may call a route:
// - public: anyone;
// - admin: a signed-in admin, or an API token;
// - session: a signed-in admin only (account and credential routes).
export type Access = 'public' | 'admin' | 'session';

export interface ApiRoute {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  // Fastify style, with :params.
  path: string;
  tag: string;
  summary: string;
  description?: string;
  access: Access;
  params?: z.ZodObject;
  query?: z.ZodObject;
  // A JSON body, or raw bytes.
  body?: z.ZodType | 'binary';
  success: { status: 200 | 201 | 202 | 204; schema?: z.ZodType };
  // Route-specific errors: HTTP status to the error codes it may carry.
  errors?: Partial<Record<400 | 404 | 409 | 413 | 502, string[]>>;
}

// Errors any route of an access level may return, before the route runs.
export const ACCESS_ERRORS: Record<Access, Partial<Record<401 | 403 | 429, string[]>>> = {
  public: {},
  admin: {
    401: ['unauthorized', 'invalid_token'],
    403: ['invalid_origin', 'password_change_required'],
    429: ['rate_limited'],
  },
  session: {
    401: ['unauthorized', 'invalid_token'],
    403: ['invalid_origin', 'password_change_required', 'session_required'],
    429: ['rate_limited'],
  },
};

function named<T extends z.ZodType>(schema: T, id: string): T {
  apiSchemas.add(schema, { id });
  return schema;
}

const templatePage = named(page(templateSummary), 'TemplateSummaryPage');
export const adminTemplatePage = named(page(adminTemplate, 200), 'AdminTemplatePage');
export const collectionTemplatePage = named(page(collectionTemplate, 200), 'CollectionTemplatePage');
export const categoryList = named(z.strictObject({ items: z.array(category) }), 'CategoryList');
const publicCategoryList = named(z.strictObject({ items: z.array(publicCategory) }), 'PublicCategoryList');
export const adminCollectionList = named(z.strictObject({ items: z.array(adminCollection) }), 'AdminCollectionList');
const publicCollectionList = named(z.strictObject({ items: z.array(publicCollection) }), 'PublicCollectionList');
export const adminTemplateList = named(z.strictObject({ items: z.array(adminTemplate) }), 'AdminTemplateList');
const adminBannerList = named(z.strictObject({ items: z.array(adminBanner) }), 'AdminBannerList');
const publicBannerList = named(z.strictObject({ items: z.array(publicBanner) }), 'PublicBannerList');
const storeName = named(z.strictObject({ store_name: z.string(), site_language: siteLanguage, description: z.string().optional(), operator: z.string().optional(), contact: z.string().optional(), social: z.string().optional(), logo:z.string().optional(), terms:z.string().optional(), privacy:z.string().optional(), copyright:z.string().optional() }), 'StoreName');
const me = named(z.strictObject({ email: z.string(), must_change_password: z.boolean() }), 'Me');
const passwordChange = named(z.strictObject({ current_password: z.string(), new_password: z.string().min(8) }), 'PasswordChange');
const passwordChanged = named(z.strictObject({ ok: z.literal(true) }), 'PasswordChanged');
const storeKey = named(z.strictObject({ store_key: z.string().describe('Shown this once only') }), 'StoreKey');
const uploadLimits = named(z.strictObject({ max_upload_bytes: z.int().positive() }), 'UploadLimits');
export const uploadedFile = named(z.strictObject({ file_id: z.string(), file_url: z.string().optional() }), 'UploadedFile');

const uuidParams = z.strictObject({ uuid: z.string() });
const uploadParams = z.strictObject({ uploadId: z.string() });
const partParams = z.strictObject({ uploadId: z.string(), part: z.string().describe('Part number, from 1') });
const idFilter = z.string().optional();
const creationTypeFilter = z.string().optional().describe(`Only this creation_type: ${CREATION_TYPES_TEXT}`);

const templateFilters = {
  category_id: idFilter.describe('Only this category'),
  collection_id: idFilter.describe('Only this collection, in its order'),
  creation_type: creationTypeFilter,
};

// Every route of the admin and public REST APIs. The OpenAPI document is
// built from this list, and tests fail when a route is missing from it or
// answers with a shape it does not describe.
export const API_ROUTES: ApiRoute[] = [
  { method: 'GET', path: '/api/admin/showcase', tag: 'Settings', summary: 'Get public publication status', access: 'admin', success: { status: 200, schema: z.object({state:z.string(),version:z.string().optional(),error:z.string().optional()}).passthrough() } },
  { method: 'POST', path: '/api/admin/showcase/publish', tag: 'Settings', summary: 'Request public site publication', access: 'admin', success: { status: 202, schema: z.strictObject({accepted:z.literal(true)}) }, errors: {409:['showcase_unavailable']} },
  { method: 'GET', path: '/api/admin/presentation', tag: 'Settings', summary: 'Get public presentation settings', access: 'admin', success: { status: 200, schema: presentationSchema } },
  { method: 'PUT', path: '/api/admin/presentation', tag: 'Settings', summary: 'Update SEO and footer settings', access: 'admin', body: presentationSchema, success: { status: 200, schema: presentationSchema }, errors: { 400: ['invalid_presentation'] } },
  // Public showcase
  ...(["/api/public/tags", "/api/admin/tags"] as const).map(
    (path): ApiRoute => ({
      method: "GET" as const,
      path,
      tag: path.includes("/admin/") ? "Templates" : "Public",
      summary: "Popular tags, optionally filtered by text",
      access: path.includes("/admin/")
        ? ("admin" as const)
        : ("public" as const),
      query: z.strictObject({
        q: z.string().max(64).optional(),
        limit: z.coerce.number().int().min(1).max(50).optional(),
      }),
      success: {
        status: 200,
        schema: z.object({
          items: z.array(
            z.object({ name: z.string(), template_count: z.number() }),
          ),
        }),
      },
      errors: { 400: ["invalid_search"] },
    }),
  ),
  {
    method: 'GET',
    path: '/api/public/templates/uses',
    tag: 'Public',
    summary: 'Cached usage counts for up to 100 listed templates',
    access: 'public',
    query: z.strictObject({ ids: z.string().min(1).max(2000) }),
    success: {
      status: 200,
      schema: z.strictObject({
        items: z.array(z.strictObject({
          id: z.number().int(),
          apply_num: z.number().int().nonnegative(),
        })),
        refresh_after_ms: z.number().int().positive(),
      }),
    },
    errors: { 400: ['invalid_ids'] },
  },
  {
    method: 'GET',
    path: '/api/public/banners',
    tag: 'Public',
    summary: 'Visible banners whose target visitors can open, in display order',
    access: 'public',
    success: { status: 200, schema: publicBannerList },
  },
  {
    method: 'GET',
    path: '/api/public/store',
    tag: 'Public',
    summary: 'Store name',
    access: 'public',
    success: { status: 200, schema: storeName },
  },
  {
    method: 'GET',
    path: '/api/public/categories',
    tag: 'Public',
    summary: 'Visible categories with listed templates',
    access: 'public',
    description: "creation_type keeps the categories of that type or of any type, and counts only that type's templates.",
    query: z.strictObject({ creation_type: creationTypeFilter }),
    success: { status: 200, schema: publicCategoryList },
    errors: { 400: ['invalid_creation_type'] },
  },
  {
    method: 'GET',
    path: '/api/public/collections',
    tag: 'Public',
    summary: 'Visible collections',
    access: 'public',
    query: z.strictObject({ featured: z.string().optional().describe('1 keeps only those picked for the home page') }),
    success: { status: 200, schema: publicCollectionList },
  },
  {
    method: 'GET',
    path: '/api/public/collections/by-name',
    tag: 'Public',
    summary: 'A visible collection, by name',
    access: 'public',
    query: z.strictObject({ name: z.string() }),
    success: { status: 200, schema: publicCollection },
    errors: { 404: ['not_found'] },
  },
  {
    method: 'GET',
    path: '/api/public/collections/:id',
    tag: 'Public',
    summary: 'A visible collection',
    access: 'public',
    params: idParams,
    success: { status: 200, schema: publicCollection },
    errors: { 404: ['not_found'] },
  },
  {
    method: 'GET',
    path: '/api/public/collections/uuid/:uuid',
    tag: 'Public',
    summary: 'A visible collection, by uuid',
    access: 'public',
    params: uuidParams,
    success: { status: 200, schema: publicCollection },
    errors: { 404: ['not_found'] },
  },
  {
    method: 'GET',
    path: '/api/public/templates',
    tag: 'Public',
    summary: 'Listed templates, newest first',
    access: 'public',
    query: z.strictObject({ ...pagingQuery, ...templateFilters }),
    success: { status: 200, schema: templatePage },
    errors: { 400: ['invalid_category', 'invalid_collection', 'invalid_creation_type'], 404: ['not_found'] },
  },
  {
    method: 'GET',
    path: '/api/public/templates/search',
    tag: 'Public',
    summary: 'Search listed templates',
    description: 'Give q (title, description or tag, any case), tag (a whole tag), or both.',
    access: 'public',
    query: z.strictObject({
      q: z.string().max(64).optional(),
      tag: z.string().max(64).optional(),
      ...pagingQuery,
      ...templateFilters,
    }),
    success: { status: 200, schema: templatePage },
    errors: { 400: ['invalid_search', 'invalid_category', 'invalid_collection', 'invalid_creation_type'], 404: ['not_found'] },
  },
  {
    method: 'GET',
    path: '/api/public/templates/:id',
    tag: 'Public',
    summary: 'A listed template',
    access: 'public',
    params: idParams,
    success: { status: 200, schema: templateDetail },
    errors: { 404: ['not_found'] },
  },

  // Account and credentials
  {
    method: 'GET',
    path: '/api/admin/me',
    tag: 'Account',
    summary: 'The signed-in admin',
    access: 'session',
    success: { status: 200, schema: me },
  },
  {
    method: 'GET',
    path: '/api/admin/software-update',
    tag: 'Account',
    summary: 'Current version and available software update',
    access: 'session',
    success: { status: 200, schema: softwareUpdate },
  },
  {
    method: 'GET', path: '/api/admin/qa-update', tag: 'Account',
    summary: 'local package availability and status', access: 'session',
    success: { status: 200, schema: localUpdateState },
  },
  {
    method: 'POST', path: '/api/admin/qa-update', tag: 'Account',
    summary: 'Upload a local update package as multipart form data', access: 'session',
    success: { status: 202, schema: localUpdateJob },
    errors: { 400: ['invalid_package'], 409: ['local_updater_unavailable', 'local_update_busy'], 413: ['package_too_large'] },
  },
  {
    method: 'POST', path: '/api/admin/qa-update/apply', tag: 'Account',
    summary: 'Apply a verified local update package', access: 'session', body: localUpdateApply,
    success: { status: 202, schema: localUpdateJob },
    errors: { 400: ['invalid_package'], 409: ['local_updater_unavailable', 'local_update_busy'] },
  },
  {
    method: 'POST', path: '/api/admin/software-upgrade', tag: 'Account',
    summary: 'Start the AWS software upgrade for the available release', access: 'session',
    body: upgradeRequest, success: { status: 202, schema: upgradeExecution },
    errors: { 400: ['invalid_request'], 409: ['upgrade_unavailable'], 502: ['upgrade_service_unavailable'] },
  },
  {
    method: 'GET', path: '/api/admin/software-upgrade/:id', tag: 'Account',
    summary: 'Read the status of an AWS software upgrade', access: 'session',
    params: upgradeExecutionId, success: { status: 200, schema: upgradeExecution },
    errors: { 400: ['invalid_request'], 404: ['upgrade_not_found'], 502: ['upgrade_service_unavailable'] },
  },
  {
    method: 'POST',
    path: '/api/admin/password',
    tag: 'Account',
    summary: 'Change the admin password',
    description: 'Signs out every other session.',
    access: 'session',
    body: passwordChange,
    success: { status: 200, schema: passwordChanged },
    errors: { 400: ['invalid_request', 'weak_password', 'same_password', 'wrong_password'] },
  },
  {
    method: 'POST',
    path: '/api/admin/store-key',
    tag: 'Account',
    summary: 'Replace the Store key',
    description: 'The VN app must be updated with the new key; the old one stops working at once.',
    access: 'session',
    success: { status: 200, schema: storeKey },
  },
  {
    method: 'GET',
    path: '/api/admin/api-tokens',
    tag: 'Account',
    summary: 'API tokens, and where to use them',
    access: 'session',
    success: { status: 200, schema: apiTokenList },
  },
  {
    method: 'POST',
    path: '/api/admin/api-tokens',
    tag: 'Account',
    summary: 'Create an API token',
    description: 'At most 20 tokens; names are unique, ignoring case.',
    access: 'session',
    body: newApiToken,
    success: { status: 201, schema: createdApiToken },
    errors: { 400: ['invalid_token_name', 'duplicate_token_name', 'too_many_tokens'] },
  },
  {
    method: 'DELETE',
    path: '/api/admin/api-tokens/:id',
    tag: 'Account',
    summary: 'Revoke an API token',
    access: 'session',
    params: idParams,
    success: { status: 204 },
    errors: { 404: ['not_found'] },
  },

  // Settings
  {
    method: 'GET',
    path: '/api/admin/settings',
    tag: 'Settings',
    summary: 'Store settings',
    access: 'admin',
    success: { status: 200, schema: settings },
  },
  {
    method: 'PUT',
    path: '/api/admin/settings',
    tag: 'Settings',
    summary: 'Rename the store',
    access: 'admin',
    body: settingsChanges,
    success: { status: 200, schema: settings },
    errors: { 400: ['invalid_store_name', 'site_language_read_only'] },
  },

  // Templates
  {
    method: 'GET',
    path: '/api/admin/templates',
    tag: 'Templates',
    summary: 'All templates, listed or not, newest first',
    access: 'admin',
    query: z.strictObject({
      sort_by: z.enum(['title', 'category', 'status', 'created_at']).optional(),
      sort_direction: z.enum(['asc', 'desc']).optional().describe('Defaults to desc when sorting a column'),
      status: templateStatus.optional(),
      category_id: z.string().optional().describe('A category id, or none for uncategorized'),
      q: z.string().optional().describe('Exact template ID, or text in the title, description or a tag, any case'),
      creation_type: creationTypeFilter,
      ...pagingQuery,
      page_size: z.string().optional().describe('1 to 200, default 24; invalid values fall back to the default'),
    }),
    success: { status: 200, schema: adminTemplatePage },
    errors: { 400: ['invalid_status', 'invalid_category', 'invalid_query', 'invalid_creation_type', 'invalid_sort'] },
  },
  {
    method: 'PATCH',
    path: '/api/admin/templates',
    tag: 'Templates',
    summary: 'Change several templates at once',
    description: 'Status, category and tags of up to 50 templates, in one transaction: all change or none.',
    access: 'admin',
    body: templateBatch,
    success: { status: 200, schema: adminTemplateList },
    errors: { 400: ['invalid_request', 'invalid_batch', 'invalid_template', 'category_type_mismatch'], 404: ['not_found'] },
  },
  {
    method: 'POST',
    path: '/api/admin/templates',
    tag: 'Templates',
    summary: 'Publish a template from finished uploads',
    description: 'Upload the VNT, cover and preview first (see Uploads). The template is listed at once.',
    access: 'admin',
    body: newTemplate,
    success: { status: 201, schema: adminTemplate },
    errors: { 400: ['invalid_template', 'category_type_mismatch'] },
  },
  {
    method: 'POST',
    path: '/api/admin/templates/workflow',
    tag: 'Templates',
    summary: 'Create a Workflow template from finished uploads',
    description:
      "A Workflow template (creation_type 7) points at a public workflow that the VN app runs on VN's workflow service; the store only distributes it. Upload the cover, any intro images and videos (cover and preview kinds) and optionally the inputs definition (workflow_inputs) first.",
    access: 'admin',
    body: newWorkflowTemplate,
    success: { status: 201, schema: adminTemplate },
    errors: { 400: ['invalid_template', 'category_type_mismatch'] },
  },
  {
    method: 'POST',
    path: '/api/admin/templates/import/preview',
    tag: 'Templates',
    summary: 'Look up a CawCut Workflow template before importing it',
    description: "Reads the template from VN's template API; nothing is stored.",
    access: 'admin',
    body: workflowImportRequest,
    success: { status: 200, schema: workflowImportPreview },
    errors: { 400: ['invalid_link', 'unsupported_template_type'], 404: ['source_not_found'], 502: ['source_unavailable'] },
  },
  {
    method: 'POST',
    path: '/api/admin/templates/import',
    tag: 'Templates',
    summary: 'Import a Workflow template from a CawCut QR code',
    description:
      "Copies the template's fields, cover, intro files and inputs definition from VN into the store. It keeps its VN uuid, so each template is imported once, and starts unlisted.",
    access: 'admin',
    body: workflowImport,
    success: { status: 201, schema: adminTemplate },
    errors: {
      400: ['invalid_request', 'invalid_link', 'invalid_template', 'category_type_mismatch', 'unsupported_template_type'],
      404: ['source_not_found'],
      409: ['template_exists'],
      502: ['source_unavailable'],
    },
  },
  {
    method: 'POST',
    path: '/api/admin/templates/bulk-delete',
    tag: 'Templates',
    summary: 'Delete several templates',
    description: 'All or none. There is no way to restore them.',
    access: 'admin',
    body: batchIdsBody,
    success: { status: 204 },
    errors: { 400: ['invalid_batch'], 404: ['not_found'] },
  },
  {
    method: 'GET',
    path: '/api/admin/templates/:id',
    tag: 'Templates',
    summary: 'A template, listed or not',
    access: 'admin',
    params: idParams,
    success: { status: 200, schema: adminTemplateDetail },
    errors: { 404: ['not_found'] },
  },
  {
    method: 'PATCH',
    path: '/api/admin/templates/:id',
    tag: 'Templates',
    summary: 'Edit a template, or list or unlist it',
    access: 'admin',
    params: idParams,
    body: templateChanges,
    success: { status: 200, schema: adminTemplate },
    errors: { 400: ['invalid_request', 'invalid_template', 'category_type_mismatch'], 404: ['not_found'], 409: ['slug_taken'] },
  },
  {
    method: 'DELETE',
    path: '/api/admin/templates/:id',
    tag: 'Templates',
    summary: 'Delete a template',
    description: 'There is no way to restore it.',
    access: 'admin',
    params: idParams,
    success: { status: 204 },
    errors: { 404: ['not_found'] },
  },

  // Categories
  {
    method: 'GET',
    path: '/api/admin/categories',
    tag: 'Categories',
    summary: 'All categories, in display order',
    access: 'admin',
    success: { status: 200, schema: categoryList },
  },
  {
    method: 'POST',
    path: '/api/admin/categories',
    tag: 'Categories',
    summary: 'Create a category',
    access: 'admin',
    body: newCategory,
    success: { status: 201, schema: category },
    errors: { 400: ['invalid_category', 'duplicate_category', 'category_type_mismatch'] },
  },
  {
    method: 'PUT',
    path: '/api/admin/categories/order',
    tag: 'Categories',
    summary: 'Reorder categories',
    access: 'admin',
    body: order,
    success: { status: 200, schema: categoryList },
    errors: { 400: ['invalid_order'] },
  },
  {
    method: 'PATCH',
    path: '/api/admin/categories/bulk',
    tag: 'Categories',
    summary: 'Show or hide several categories',
    access: 'admin',
    body: categoryBulkChanges,
    success: { status: 204 },
    errors: { 400: ['invalid_batch'], 404: ['not_found'] },
  },
  {
    method: 'POST',
    path: '/api/admin/categories/bulk-delete',
    tag: 'Categories',
    summary: 'Delete several categories',
    description: 'All or none. Their templates become uncategorized.',
    access: 'admin',
    body: batchIdsBody,
    success: { status: 204 },
    errors: { 400: ['invalid_batch'], 404: ['not_found'] },
  },
  {
    method: 'PATCH',
    path: '/api/admin/categories/:id',
    tag: 'Categories',
    summary: 'Edit a category',
    access: 'admin',
    params: idParams,
    body: categoryChanges,
    success: { status: 200, schema: category },
    errors: { 400: ['invalid_category', 'duplicate_category', 'category_type_mismatch', 'category_type_conflict'], 404: ['not_found'] },
  },
  {
    method: 'DELETE',
    path: '/api/admin/categories/:id',
    tag: 'Categories',
    summary: 'Delete a category',
    description: 'Its templates become uncategorized. There is no way to restore it.',
    access: 'admin',
    params: idParams,
    success: { status: 204 },
    errors: { 404: ['not_found'] },
  },

  // Collections
  {
    method: 'GET',
    path: '/api/admin/collections',
    tag: 'Collections',
    summary: 'All collections, in display order',
    access: 'admin',
    success: { status: 200, schema: adminCollectionList },
  },
  {
    method: 'POST',
    path: '/api/admin/collections',
    tag: 'Collections',
    summary: 'Create a collection',
    access: 'admin',
    body: newCollection,
    success: { status: 201, schema: adminCollection },
    errors: { 400: ['invalid_collection', 'invalid_image', 'duplicate_collection'] },
  },
  {
    method: 'PUT',
    path: '/api/admin/collections/order',
    tag: 'Collections',
    summary: 'Reorder collections',
    access: 'admin',
    body: order,
    success: { status: 200, schema: adminCollectionList },
    errors: { 400: ['invalid_order'] },
  },
  {
    method: 'PATCH',
    path: '/api/admin/collections/:id',
    tag: 'Collections',
    summary: 'Edit a collection',
    access: 'admin',
    params: idParams,
    body: collectionChanges,
    success: { status: 200, schema: adminCollection },
    errors: { 400: ['invalid_collection', 'invalid_image', 'duplicate_collection'], 404: ['not_found'] },
  },
  {
    method: 'PATCH',
    path: '/api/admin/collections/bulk',
    tag: 'Collections',
    summary: 'Show, hide, feature or unfeature several collections',
    access: 'admin',
    body: collectionBulkChanges,
    success: { status: 204 },
    errors: { 400: ['invalid_batch'], 404: ['not_found'] },
  },
  {
    method: 'POST',
    path: '/api/admin/collections/bulk-delete',
    tag: 'Collections',
    summary: 'Delete several collections',
    description: 'All or none. There is no way to restore them.',
    access: 'admin',
    body: batchIdsBody,
    success: { status: 204 },
    errors: { 400: ['invalid_batch'], 404: ['not_found'] },
  },
  {
    method: 'GET',
    path: '/api/admin/collections/:id/templates',
    tag: 'Collections',
    summary: "A collection's templates, in collection order",
    access: 'admin',
    params: idParams,
    query: z.strictObject({
      sort_by: z.enum(['title', 'category', 'status', 'created_at']).optional(),
      sort_direction: z.enum(['asc', 'desc']).optional(),
      status: templateStatus.optional(),
      q: z.string().optional().describe('Search titles and tags'),
      category_id: z.string().optional().describe('A category id, or none for uncategorized'),
      ...pagingQuery,
      page_size: z.string().optional().describe('1 to 200, default 24; invalid values fall back to the default'),
    }),
    success: { status: 200, schema: collectionTemplatePage },
    errors: { 400: ['invalid_status', 'invalid_query', 'invalid_category'], 404: ['not_found'] },
  },
  {
    method: 'PUT',
    path: '/api/admin/collections/:id/sort',
    tag: 'Collections',
    summary: "Set a collection's manual template order",
    access: 'admin',
    params: idParams,
    body: collectionSort,
    success: { status: 204 },
    errors: { 400: ['invalid_sort'], 404: ['not_found'] },
  },
  {
    method: 'DELETE',
    path: '/api/admin/collections/:id',
    tag: 'Collections',
    summary: 'Delete a collection',
    description: 'There is no way to restore it.',
    access: 'admin',
    params: idParams,
    success: { status: 204 },
    errors: { 404: ['not_found'] },
  },

  // Banners
  {
    method: 'GET',
    path: '/api/admin/banners',
    tag: 'Banners',
    summary: 'All banners, in display order',
    access: 'admin',
    success: { status: 200, schema: adminBannerList },
  },
  {
    method: 'POST',
    path: '/api/admin/banners',
    tag: 'Banners',
    summary: 'Create a banner',
    description: 'Upload the image first (kind cover, see Uploads). The target must be an existing collection or template.',
    access: 'admin',
    body: newBanner,
    success: { status: 201, schema: adminBanner },
    errors: { 400: ['invalid_banner'] },
  },
  {
    method: 'PUT',
    path: '/api/admin/banners/order',
    tag: 'Banners',
    summary: 'Reorder banners',
    access: 'admin',
    body: order,
    success: { status: 200, schema: adminBannerList },
    errors: { 400: ['invalid_order'] },
  },
  {
    method: 'PATCH',
    path: '/api/admin/banners/bulk',
    tag: 'Banners',
    summary: 'Show or hide several banners',
    access: 'admin',
    body: bannerBulkChanges,
    success: { status: 204 },
    errors: { 400: ['invalid_batch'], 404: ['not_found'] },
  },
  {
    method: 'POST',
    path: '/api/admin/banners/bulk-delete',
    tag: 'Banners',
    summary: 'Delete several banners',
    description: 'All or none. There is no way to restore them.',
    access: 'admin',
    body: batchIdsBody,
    success: { status: 204 },
    errors: { 400: ['invalid_batch'], 404: ['not_found'] },
  },
  {
    method: 'PATCH',
    path: '/api/admin/banners/:id',
    tag: 'Banners',
    summary: 'Edit a banner',
    access: 'admin',
    params: idParams,
    body: bannerChanges,
    success: { status: 200, schema: adminBanner },
    errors: { 400: ['invalid_banner'], 404: ['not_found'] },
  },
  {
    method: 'DELETE',
    path: '/api/admin/banners/:id',
    tag: 'Banners',
    summary: 'Delete a banner',
    description: 'There is no way to restore it.',
    access: 'admin',
    params: idParams,
    success: { status: 204 },
    errors: { 404: ['not_found'] },
  },

  // Uploads
  {
    method: 'GET',
    path: '/api/admin/uploads/limits',
    tag: 'Uploads',
    summary: 'Largest file the store accepts',
    access: 'admin',
    success: { status: 200, schema: uploadLimits },
  },
  {
    method: 'POST',
    path: '/api/admin/uploads',
    tag: 'Uploads',
    summary: 'Start an upload',
    description: 'Then PUT each part, in part_size pieces, and complete the upload. Unfinished uploads expire after 24 hours.',
    access: 'admin',
    body: newUpload,
    success: { status: 201, schema: upload },
    errors: { 400: ['invalid_upload'], 413: ['file_too_large'] },
  },
  {
    method: 'PUT',
    path: '/api/admin/uploads/:uploadId/parts/:part',
    tag: 'Uploads',
    summary: 'Upload one part',
    description: 'The raw bytes of the part: part_size bytes, the last part the rest of the file.',
    access: 'admin',
    params: partParams,
    body: 'binary',
    success: { status: 204 },
    errors: { 404: ['not_found'], 413: ['part_too_large'] },
  },
  {
    method: 'POST',
    path: '/api/admin/uploads/:uploadId/complete',
    tag: 'Uploads',
    summary: 'Finish an upload',
    description: 'Returns the file_id to publish a template or set a collection image with.',
    access: 'admin',
    params: uploadParams,
    success: { status: 200, schema: uploadedFile },
    errors: { 400: ['upload_incomplete'], 404: ['not_found'] },
  },
];
