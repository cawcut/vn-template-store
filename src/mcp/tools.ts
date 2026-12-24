import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult, ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import type { FastifyBaseLogger } from 'fastify';
import { z } from 'zod';

import type { ApiTokenRow } from '../api-tokens.js';
import type { AdminService, Result } from '../admin-service/index.js';
import {
  adminCollectionList,
  adminTemplateList,
  adminTemplatePage,
  categoryList,
  collectionTemplatePage,
  uploadedFile,
} from '../openapi/routes.js';
import { CREATION_TYPES, CREATION_TYPES_TEXT } from '../templates.js';
import {
  adminCollection,
  adminTemplate,
  adminTemplateDetail,
  category,
  categoryChanges,
  collectionChanges,
  collectionSort,
  newCategory,
  newCollection,
  newTemplate,
  newUpload,
  newWorkflowTemplate,
  workflowImport,
  workflowImportPreview,
  workflowImportRequest,
  order,
  settings,
  settingsChanges,
  templateBatch,
  templateChanges,
  templateStatus,
} from '../openapi/schemas.js';

const id = z.int().positive();
const paging = {
  page: z.int().min(1).optional().describe('1-based page, default 1'),
  page_size: z.int().min(1).max(100).optional().describe('1 to 100, default 24'),
};
const withId = <T extends z.ZodObject>(schema: T, what: string) => schema.extend({ id: id.describe(`The ${what} id`) });

const overview = z.strictObject({
  store_name: z.string(),
  public_url: z.string().describe('Where visitors open the store'),
  listed_templates: z.int().min(0),
  unlisted_templates: z.int().min(0),
  categories: z.int().min(0),
  collections: z.int().min(0),
});
const mcpUpload = z.strictObject({
  upload_id: z.string(),
  upload_url: z.string().describe('PUT the whole file here, once; no API token needed'),
  expires_at: z.string().describe('ISO 8601 time; finish the upload before it'),
  curl_command: z.string().describe('Run with the file path filled in'),
});
const deleted = z.strictObject({ deleted: z.literal(true), id });

const READ: ToolAnnotations = { readOnlyHint: true };
const WRITE: ToolAnnotations = { readOnlyHint: false, destructiveHint: false };
const DELETE: ToolAnnotations = { readOnlyHint: false, destructiveHint: true };
const UNDOABLE = 'Deleting cannot be undone: the store has no restore. Confirm with the admin first.';

// Query strings the admin service reads, from tool arguments.
const asQuery = (args: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(args).filter(([, v]) => v !== undefined).map(([key, v]) => [key, String(v)]));

// Every admin tool. Tools call the same service as the admin REST API, so
// rules and error codes match; a failure is an error result whose text is
// the REST error body.
export function createMcpServer(service: AdminService, token: ApiTokenRow, log: FastifyBaseLogger, version: string) {
  const server = new McpServer(
    { name: 'vn-template-store', version },
    {
      instructions:
        'Manage a self-hosted VN Template Store: templates, categories, collections and the store name. ' +
        'To publish a template, upload a VNT, a cover image and a preview video (create_upload, run its curl_command, complete_upload), then call publish_template; ' +
        'a graphic_vnt template needs no preview video. ' +
        'A Workflow template (creation_type 7) is imported from the VN://template link of a CawCut QR code (preview_workflow_import, then import_workflow_template), ' +
        'or created from uploads with create_workflow_template; the VN app runs it on VN\'s workflow service. ' +
        'Deletes cannot be undone.',
    },
  );

  function tool<I extends z.ZodObject, O extends z.ZodObject>(
    name: string,
    options: { description: string; input?: I; output: O; annotations: ToolAnnotations },
    run: (args: z.infer<I>) => Result<z.infer<O>> | Promise<Result<z.infer<O>>>,
    summary: (value: z.infer<O>) => string,
  ) {
    server.registerTool(
      name,
      {
        description: options.description,
        inputSchema: options.input ?? z.strictObject({}),
        outputSchema: options.output,
        annotations: options.annotations,
      },
      (async (args: z.infer<I>): Promise<CallToolResult> => {
        let result: Result<z.infer<O>>;
        try {
          result = await run(args);
        } catch (cause) {
          // A store fault, not bad input: keep its details in the log.
          log.error({ err: cause, tool: name }, 'MCP tool failed');
          const body = { error: 'internal_error', message: 'Something went wrong in the store; try again' };
          return { isError: true, content: [{ type: 'text', text: JSON.stringify(body) }] };
        }
        if (!options.annotations.readOnlyHint) {
          // Like the admin API's log line for changes made with a token.
          log.info(
            {
              api_token: { id: token.id, name: token.name, prefix: token.token_prefix },
              tool: name,
              target: (args as { id?: unknown; ids?: unknown }).id ?? (args as { ids?: unknown }).ids,
              ok: result.ok,
            },
            'admin change made with an API token',
          );
        }
        if (!result.ok) {
          const { error, message } = result.problem;
          return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error, message }) }] };
        }
        const value = result.value as Record<string, unknown>;
        // The text repeats the data, for clients that read only text.
        return {
          content: [{ type: 'text', text: `${summary(result.value)}\n${JSON.stringify(value)}` }],
          structuredContent: value,
        };
      }) as never,
    );
  }

  const ok = <T>(value: T): Result<T> => ({ ok: true, value });
  const templates = (n: number) => `${n} template${n === 1 ? '' : 's'}`;

  // Reading

  tool(
    'get_store_overview',
    { description: 'The store name, its public address, and how many templates, categories and collections it has.', output: overview, annotations: READ },
    () => ok(service.overview.get()),
    (value) => `${value.store_name}: ${templates(value.listed_templates)} listed, ${value.unlisted_templates} unlisted`,
  );

  tool(
    'list_templates',
    {
      description:
        'Templates, listed or not, newest first. Filter by status, category (an id, or "none" for uncategorized), ' +
        'creation_type or a search of titles and tags.',
      input: z.strictObject({
        status: templateStatus.optional(),
        category_id: z.union([id, z.literal('none')]).optional(),
        creation_type: z
          .int()
          .refine((value) => CREATION_TYPES.includes(value), `creation_type must be ${CREATION_TYPES_TEXT}`)
          .optional()
          .describe('1 Video, 2 Music, 3 Video VNT, 4 Photo VNT, 5 AIKit, 7 Workflow'),
        q: z.string().optional().describe('Search titles and tags'),
        ...paging,
      }),
      output: adminTemplatePage,
      annotations: READ,
    },
    (args) => service.templates.list(asQuery(args)),
    (value) => `${templates(value.total)} found; page ${value.page} shows ${value.items.length}`,
  );

  tool(
    'get_template',
    { description: 'One template with all its details.', input: z.strictObject({ id }), output: adminTemplateDetail, annotations: READ },
    (args) => service.templates.get(args.id),
    (value) => `Template ${value.id}: ${value.title} (${value.status})`,
  );

  tool(
    'list_categories',
    { description: 'Every category in store order, hidden ones included, with template counts.', output: categoryList, annotations: READ },
    () => ok(service.categories.list()),
    (value) => `${value.items.length} categories`,
  );

  tool(
    'list_collections',
    { description: 'Every collection in store order, hidden ones included.', output: adminCollectionList, annotations: READ },
    () => ok(service.collections.list()),
    (value) => `${value.items.length} collections`,
  );

  tool(
    'list_collection_templates',
    {
      description: "The templates of a collection (those whose title or tags match its keyword), in the collection's order.",
      input: z.strictObject({
        id,
        status: templateStatus.optional(),
        q: z.string().optional().describe('Search titles and tags'),
        category_id: z.union([id, z.literal('none')]).optional(),
        ...paging,
      }),
      output: collectionTemplatePage,
      annotations: READ,
    },
    ({ id: collectionId, ...query }) => service.collections.templates(collectionId, asQuery(query)),
    (value) => `${templates(value.total)} in the collection`,
  );

  // Templates

  tool(
    'update_template',
    {
      description: 'Edit a template. Set status to listed or unlisted to list or unlist it; category_id null makes it uncategorized.',
      input: withId(templateChanges, 'template'),
      output: adminTemplate,
      annotations: WRITE,
    },
    ({ id: templateId, ...changes }) => service.templates.update(templateId, changes),
    (value) => `Updated template ${value.id}: ${value.title}`,
  );

  tool(
    'update_templates',
    {
      description: 'Change status, category or tags of up to 50 templates at once. All change, or none do.',
      input: templateBatch,
      output: adminTemplateList,
      annotations: WRITE,
    },
    (args) => service.templates.updateMany(args),
    (value) => `Updated ${templates(value.items.length)}`,
  );

  tool(
    'delete_template',
    { description: `Delete a template from the store. ${UNDOABLE}`, input: z.strictObject({ id }), output: deleted, annotations: DELETE },
    (args) => {
      const result = service.templates.delete(args.id);
      return result.ok ? ok({ deleted: true as const, id: args.id }) : result;
    },
    (value) => `Deleted template ${value.id}`,
  );

  // Uploads and publishing

  tool(
    'create_upload',
    {
      description:
        'Start uploading a file for publish_template or create_workflow_template: kind vnt (a .vnt project) or graphic_vnt (a .flow or .vnt project), cover (an image), preview (a video) or workflow_inputs (a Workflow template\'s inputs definition, .json). ' +
        'Then run curl_command with the local file path, and call complete_upload. Needs a client that can run commands. The file goes in one request, so a proxy in front of the store (such as Cloudflare, 100 MB) may refuse large files.',
      input: newUpload,
      output: mcpUpload,
      annotations: WRITE,
    },
    (args) => service.uploads.createSingle(args),
    (value) => `Upload ${value.upload_id} started. Run: ${value.curl_command}`,
  );

  tool(
    'complete_upload',
    {
      description: 'Finish an upload once its file was sent; returns the file_id for publish_template or a collection image.',
      input: z.strictObject({ upload_id: z.string() }),
      output: uploadedFile,
      annotations: WRITE,
    },
    (args) => service.uploads.completeSingle(args.upload_id),
    (value) => `File ${value.file_id} is ready`,
  );

  tool(
    'publish_template',
    {
      description:
        'Publish a template from finished uploads: a VNT, a cover image and a preview video. A graphic_vnt template may leave out the preview; its cover stands in. It is listed at once.',
      input: newTemplate,
      output: adminTemplate,
      annotations: WRITE,
    },
    (args) => service.uploads.publishTemplate(args),
    (value) => `Published template ${value.id}: ${value.title}`,
  );

  tool(
    'create_workflow_template',
    {
      description:
        'Create a Workflow template (creation_type 7) from finished uploads: a cover, optional intro images and videos, and an optional inputs definition (workflow_inputs). ' +
        "public_workflow_id names the public workflow the VN app runs on VN's workflow service. It is listed at once unless status is unlisted.",
      input: newWorkflowTemplate,
      output: adminTemplate,
      annotations: WRITE,
    },
    (args) => service.workflow.create(args),
    (value) => `Created Workflow template ${value.id}: ${value.title}`,
  );

  tool(
    'preview_workflow_import',
    {
      description: 'Look up the Workflow template a CawCut QR code points at (its VN://template link or uuid) on VN, without importing it.',
      input: workflowImportRequest,
      output: workflowImportPreview,
      annotations: READ,
    },
    (args) => service.workflow.preview(args),
    (value) => `${value.title}${value.already_imported ? ' (already imported)' : ''}`,
  );

  tool(
    'import_workflow_template',
    {
      description:
        'Import the Workflow template a CawCut QR code points at: its fields, cover, intro files and inputs definition are copied into the store. ' +
        'It starts unlisted; each template can be imported once.',
      input: workflowImport,
      output: adminTemplate,
      annotations: WRITE,
    },
    (args) => service.workflow.importTemplate(args),
    (value) => `Imported template ${value.id}: ${value.title} (unlisted)`,
  );

  // Categories

  tool(
    'create_category',
    {
      description:
        'Add a category. Names are unique, ignoring case. creation_type limits it to templates of that type; null (the default) takes any.',
      input: newCategory,
      output: category,
      annotations: WRITE,
    },
    (args) => service.categories.create(args),
    (value) => `Created category ${value.id}: ${value.name}`,
  );

  tool(
    'update_category',
    {
      description:
        'Rename a category, change its icon or creation_type, or show or hide it. A creation_type cannot be set while the category holds templates of another type.',
      input: withId(categoryChanges, 'category'),
      output: category,
      annotations: WRITE,
    },
    ({ id: categoryId, ...changes }) => service.categories.update(categoryId, changes),
    (value) => `Updated category ${value.id}: ${value.name}`,
  );

  tool(
    'reorder_categories',
    { description: 'Set the order of categories. List every category id once.', input: order, output: categoryList, annotations: WRITE },
    (args) => service.categories.reorder(args),
    (value) => `Reordered ${value.items.length} categories`,
  );

  tool(
    'delete_category',
    {
      description: `Delete a category; its templates become uncategorized. ${UNDOABLE}`,
      input: z.strictObject({ id }),
      output: deleted.extend({ uncategorized_templates: z.int().min(0) }),
      annotations: DELETE,
    },
    (args) => {
      const count = service.categories.list().items.find((item) => item.id === args.id)?.template_count ?? 0;
      const result = service.categories.delete(args.id);
      return result.ok ? ok({ deleted: true as const, id: args.id, uncategorized_templates: count }) : result;
    },
    (value) => `Deleted category ${value.id}; ${templates(value.uncategorized_templates)} now uncategorized`,
  );

  // Collections

  tool(
    'create_collection',
    {
      description: 'Add a collection: the templates whose title or tags match its keyword. Images are file_ids of finished cover uploads.',
      input: newCollection,
      output: adminCollection,
      annotations: WRITE,
    },
    (args) => service.collections.create(args),
    (value) => `Created collection ${value.id}: ${value.name}`,
  );

  tool(
    'update_collection',
    { description: 'Edit a collection.', input: withId(collectionChanges, 'collection'), output: adminCollection, annotations: WRITE },
    ({ id: collectionId, ...changes }) => service.collections.update(collectionId, changes),
    (value) => `Updated collection ${value.id}: ${value.name}`,
  );

  tool(
    'reorder_collections',
    { description: 'Set the order of collections. List every collection id once.', input: order, output: adminCollectionList, annotations: WRITE },
    (args) => service.collections.reorder(args),
    (value) => `Reordered ${value.items.length} collections`,
  );

  tool(
    'set_collection_template_order',
    {
      description: "Set the order of a collection's templates. Templates left out become unsorted.",
      input: collectionSort.extend({ id: id.describe('The collection id') }),
      output: deleted.omit({ deleted: true }).extend({ sorted: z.int().min(0) }),
      annotations: WRITE,
    },
    ({ id: collectionId, ...body }) => {
      const result = service.collections.sort(collectionId, body);
      return result.ok ? ok({ id: collectionId, sorted: body.template_ids.length }) : result;
    },
    (value) => `Sorted ${templates(value.sorted)} in collection ${value.id}`,
  );

  tool(
    'delete_collection',
    { description: `Delete a collection. Its templates stay in the store. ${UNDOABLE}`, input: z.strictObject({ id }), output: deleted, annotations: DELETE },
    (args) => {
      const result = service.collections.delete(args.id);
      return result.ok ? ok({ deleted: true as const, id: args.id }) : result;
    },
    (value) => `Deleted collection ${value.id}`,
  );

  // Store

  tool(
    'update_store_name',
    { description: 'Rename the store.', input: settingsChanges, output: settings, annotations: WRITE },
    (args) => service.settings.update(args),
    (value) => `The store is now called ${value.store_name}`,
  );

  return server;
}
