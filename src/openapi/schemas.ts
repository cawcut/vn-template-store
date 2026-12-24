import { z } from "zod";

import { API_TOKEN_LIMITS } from "../api-tokens.js";
import { CATEGORY_LIMITS } from "../categories.js";
import { COLLECTION_LIMITS } from "../collections.js";
import { showcaseLocales } from "../showcase-locales.js";
import { STORE_NAME_MAX_LENGTH } from "../settings.js";
import { CREATION_TYPES, LIMITS, TEMPLATE_STATUSES } from "../templates.js";

// The shapes of the admin and public REST APIs, written once with zod.
// They feed the OpenAPI document and the response checks in tests, and are
// meant for other entry points (MCP tool inputs) too. They describe the
// API; validation stays in the admin service, so the store behaves the
// same whether or not a schema is attached. Response objects are strict:
// a field the code returns but the schema lacks fails the test suite.

// Named schemas, which become components/schemas in the OpenAPI document.
export const apiSchemas = z.registry<{ id: string }>();

const id = z.int().positive();
const timestamp = z.string().describe("ISO 8601 time");
const url = z.string().describe("Absolute URL, or empty when there is no file");
export const templateStatus = z.enum(
  TEMPLATE_STATUSES as [string, ...string[]],
);

// Loose: the 429 from the rate limiter also carries statusCode.
export const errorBody = z
  .looseObject({
    error: z
      .string()
      .describe("Stable error code, such as not_found or invalid_template"),
    message: z.string().describe("Human-readable explanation"),
  })
  .register(apiSchemas, { id: "Error" });

export const idParams = z.strictObject({
  id: z.string().describe("A positive integer id"),
});

export function page<T extends z.ZodType>(item: T, maxPageSize = 100) {
  return z.strictObject({
    items: z.array(item),
    page: z.int().min(1),
    page_size: z.int().min(1).max(maxPageSize),
    total: z.int().min(0),
  });
}

export const pagingQuery = {
  page: z
    .string()
    .optional()
    .describe("1-based page; invalid values fall back to 1"),
  page_size: z
    .string()
    .optional()
    .describe("1 to 100, default 24; invalid values fall back to the default"),
};

// Templates

const templateSummaryFields = {
  path: z.string().optional(),
  id,
  uuid: z.string(),
  title: z.string(),
  tags: z.array(z.string()),
  category_id: id.nullable(),
  creation_type: z
    .int()
    .nullable()
    .describe("1 Video, 2 Music, 3 Video VNT, 4 Photo VNT, 5 AIKit, 7 Workflow"),
  cover_url: url,
  preview_url: url,
  apply_num: z.int().min(0),
  duration: z.int().min(0).nullable().describe("Milliseconds"),
  created_at: timestamp,
};

export const templateSummary = z
  .strictObject(templateSummaryFields)
  .register(apiSchemas, { id: "TemplateSummary" });

const templateDetailFields = {
  showcase_url: url,
  ...templateSummaryFields,
  description: z.string(),
  category_name: z.string().nullable(),
  clips: z.int().min(0).nullable(),
  pixel_width: z.int().min(0).nullable(),
  pixel_height: z.int().min(0).nullable(),
  app_link: z.string().describe("VN://template link the QR code carries"),
};

export const templateDetail = z
  .strictObject(templateDetailFields)
  .register(apiSchemas, { id: "TemplateDetail" });

// Workflow templates (creation_type 7)

const workflowCounts = z
  .strictObject({
    text_count: z.int().min(0).max(100),
    image_count: z.int().min(0).max(100),
    video_count: z.int().min(0).max(100),
  })
  .register(apiSchemas, { id: "WorkflowCounts" });
const workflowCountsInput = workflowCounts.partial();

export const usedAiKit = z
  .strictObject({
    vendor: z.string().min(1).max(64),
    app_id: z.string().max(64),
    model_id: z.string().min(1).max(64),
    model_name: z.string().max(128),
    icon: z.string().max(512).describe("Icon URL"),
  })
  .register(apiSchemas, { id: "UsedAiKit" });
const usedAiKitInput = usedAiKit.partial({ app_id: true, model_name: true, icon: true });

const publicWorkflowId = z
  .string()
  .min(1)
  .max(128)
  .describe("The public workflow the app runs on VN's workflow service");

export const adminWorkflow = z
  .strictObject({
    public_workflow_id: z.string(),
    inputs: workflowCounts,
    outputs: workflowCounts,
    skip_background: z
      .boolean()
      .describe("Whether the cover is left out of the intro files the app shows"),
    intro_files: z.array(
      z.strictObject({
        file_id: z.string(),
        url,
        kind: z.enum(["image", "video"]),
      }),
    ),
    workflow_inputs_file_id: z
      .string()
      .nullable()
      .describe("The inputs definition (media_type 10033), or null"),
    workflow_inputs_url: url,
    price: z.number().min(0).describe("Credits VN charges for one run"),
    payment_type: z.string().describe("credit when the workflow costs credits, free otherwise"),
    used_ai_kits: z.array(z.looseObject({})),
  })
  .register(apiSchemas, { id: "AdminWorkflow" });

export const adminTemplate = z
  .strictObject({
    workflow: adminWorkflow
      .nullable()
      .describe("The Workflow template's own fields; null for other templates"),
    cover_file_url: url.describe("Cover URL without preview fallback"),
    preview_file_url: url.describe("Preview URL without cover fallback"),
    ...templateSummaryFields,
    clips: z.int().min(0).nullable(),
    description: z.string(),
    category_name: z.string().nullable(),
    status: templateStatus,
    slug: z
      .string()
      .nullable()
      .describe("Saved URL slug; null until a slug is assigned"),
    updated_at: timestamp,
  })
  .register(apiSchemas, { id: "AdminTemplate" });

export const adminTemplateDetail = adminTemplate
  .extend(templateDetailFields)
  .register(apiSchemas, { id: "AdminTemplateDetail" });

export const collectionTemplate = adminTemplate
  .extend({
    sorted: z
      .boolean()
      .describe("Whether the admin has placed it in the manual order"),
  })
  .register(apiSchemas, { id: "CollectionTemplate" });

const tags = z.array(z.string().max(LIMITS.TAG_LENGTH)).max(LIMITS.TAG_COUNT);

export const templateChanges = z
  .strictObject({
    cover_file_id: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Finished cover upload; null only if optional for the template type",
      ),
    preview_file_id: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Finished preview upload; null only if optional for the template type",
      ),
    title: z.string().min(1).max(LIMITS.TITLE).optional(),
    slug: z
      .string()
      .nullable()
      .optional()
      .describe("URL slug; null generates one from the current title"),
    description: z.string().max(LIMITS.DESCRIPTION).optional(),
    tags: tags.optional(),
    status: templateStatus.optional(),
    category_id: id
      .nullable()
      .optional()
      .describe("null moves the template to uncategorized"),
    duration: z.int().min(0).nullable().optional(),
    clips: z.int().min(0).nullable().optional(),
    public_workflow_id: publicWorkflowId.optional().describe("Workflow templates only"),
    intro_file_ids: z
      .array(z.string())
      .max(9)
      .optional()
      .describe("Workflow templates only: finished cover or preview uploads, in order; replaces the intro files"),
    workflow_inputs_file_id: z
      .string()
      .nullable()
      .optional()
      .describe("Workflow templates only: a finished workflow_inputs upload, whose inputs set the input counts; null removes it"),
    inputs: workflowCountsInput.optional().describe("Workflow templates without an inputs file only"),
    outputs: workflowCountsInput.optional().describe("Workflow templates only"),
    price: z.number().min(0).optional().describe("Workflow templates only: credits per run; payment_type follows"),
    used_ai_kits: z.array(usedAiKitInput).max(10).optional().describe("Workflow templates only"),
    skip_background: z.boolean().optional().describe("Workflow templates only"),
  })
  .register(apiSchemas, { id: "TemplateChanges" });

export const templateBatch = z
  .strictObject({
    ids: z.array(id).min(1).max(50).describe("1 to 50 template ids, each once"),
    status: templateStatus.optional(),
    category_id: id.nullable().optional(),
    tags: tags
      .optional()
      .describe(
        "Replaces all tags; cannot combine with add_tags or remove_tags",
      ),
    add_tags: z
      .array(z.string())
      .optional()
      .describe("Added where missing; case is ignored"),
    remove_tags: z
      .array(z.string())
      .optional()
      .describe("Removed where present; case is ignored"),
  })
  .register(apiSchemas, { id: "TemplateBatch" });

export const newTemplate = z
  .strictObject({
    title: z.string().min(1).max(LIMITS.TITLE),
    description: z.string().max(LIMITS.DESCRIPTION).optional(),
    tags: tags.optional(),
    category_id: id.nullable().optional(),
    vnt_file_id: z
      .string()
      .describe("file_id of a finished vnt or graphic_vnt upload"),
    cover_file_id: z.string().describe("file_id of a finished cover upload"),
    preview_file_id: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Optional file_id of a finished preview upload; when omitted the cover stands in",
      ),
    duration: z.int().min(0).optional(),
    clips: z.int().min(0).optional(),
    pixel_width: z.int().min(0).optional(),
    pixel_height: z.int().min(0).optional(),
  })
  .register(apiSchemas, { id: "NewTemplate" });

export const newWorkflowTemplate = z
  .strictObject({
    title: z.string().min(1).max(LIMITS.TITLE),
    description: z.string().max(LIMITS.DESCRIPTION).optional(),
    tags: tags.optional(),
    category_id: id.nullable().optional(),
    status: templateStatus.optional().describe("Defaults to listed"),
    public_workflow_id: publicWorkflowId,
    cover_file_id: z.string().describe("file_id of a finished cover upload"),
    intro_file_ids: z
      .array(z.string())
      .max(9)
      .optional()
      .describe("Intro images and videos the app shows after the cover: finished cover or preview uploads, in order"),
    workflow_inputs_file_id: z
      .string()
      .nullable()
      .optional()
      .describe("file_id of a finished workflow_inputs upload; its inputs set the input counts"),
    inputs: workflowCountsInput
      .optional()
      .describe("Input counts when there is no workflow inputs file"),
    outputs: workflowCountsInput.optional(),
    price: z.number().min(0).optional().describe("Credits VN charges per run; 0 (the default) is free"),
    used_ai_kits: z.array(usedAiKitInput).max(10).optional(),
    skip_background: z.boolean().optional(),
    pixel_width: z.int().min(0).optional(),
    pixel_height: z.int().min(0).optional(),
  })
  .register(apiSchemas, { id: "NewWorkflowTemplate" });

const workflowLink = z
  .string()
  .describe("The VN://template link a CawCut template QR code carries, or the template uuid");

export const workflowImportRequest = z
  .strictObject({ link: workflowLink })
  .register(apiSchemas, { id: "WorkflowImportRequest" });

export const workflowImport = z
  .strictObject({
    link: workflowLink,
    category_id: id.nullable().optional(),
    tags: tags.optional().describe("Replaces the tags the template has on VN"),
  })
  .register(apiSchemas, { id: "WorkflowImport" });

export const workflowImportPreview = z
  .strictObject({
    uuid: z.string(),
    title: z.string(),
    description: z.string(),
    cover_url: z.string().describe("On VN; copied into the store on import"),
    intro_urls: z.array(z.string()),
    public_workflow_id: z.string(),
    inputs: workflowCounts,
    outputs: workflowCounts,
    has_inputs_definition: z.boolean(),
    price: z.number().min(0),
    payment_type: z.string(),
    used_ai_kits: z.array(usedAiKit),
    already_imported: z.boolean(),
    template_id: id
      .nullable()
      .describe("The store's template imported from it, unless deleted"),
  })
  .register(apiSchemas, { id: "WorkflowImportPreview" });

// Categories

const categoryCreationType = z
  .int()
  .min(Math.min(...CREATION_TYPES))
  .max(Math.max(...CREATION_TYPES))
  .nullable()
  .describe(
    "The creation_type of the category's templates: 1 Video, 2 Music, 3 Video VNT, 4 Photo VNT, 5 AIKit, 7 Workflow; null takes any type",
  );

export const category = z
  .strictObject({
    id,
    name: z.string(),
    icon: z.string(),
    visible: z.boolean(),
    creation_type: categoryCreationType,
    created_at: timestamp,
    template_count: z.int().min(0),
  })
  .register(apiSchemas, { id: "Category" });

export const publicCategory = z
  .strictObject({
    id,
    slug: z.string().optional(),
    name: z.string(),
    icon: z.string(),
    creation_type: categoryCreationType,
    template_count: z.int().min(0),
  })
  .register(apiSchemas, { id: "PublicCategory" });

const categoryFields = {
  creation_type: categoryCreationType.optional(),
  icon: z.string().max(CATEGORY_LIMITS.ICON).optional().describe("An emoji"),
  visible: z.boolean().optional(),
  template_ids: z
    .array(id)
    .optional()
    .describe("Replaces the category's templates"),
};
export const newCategory = z
  .strictObject({
    name: z.string().min(1).max(CATEGORY_LIMITS.NAME),
    ...categoryFields,
  })
  .register(apiSchemas, { id: "NewCategory" });
export const categoryChanges = z
  .strictObject({
    name: z.string().min(1).max(CATEGORY_LIMITS.NAME).optional(),
    ...categoryFields,
  })
  .register(apiSchemas, { id: "CategoryChanges" });

export const order = z
  .strictObject({
    ids: z.array(id).describe("Every item, each once, in the new order"),
  })
  .register(apiSchemas, { id: "Order" });

// Collections

export const adminCollection = z
  .strictObject({
    id,
    uuid: z.string(),
    name: z.string(),
    keyword: z
      .string()
      .describe(
        "Templates with a tag equal to this keyword belong to the collection",
      ),
    description: z.string(),
    long_description: z.string(),
    cover_file_id: z.string().nullable(),
    cover_url: url,
    banner_file_id: z.string().nullable(),
    banner_url: url,
    visible: z.boolean(),
    featured: z.boolean(),
    template_count: z.int().min(0),
    listed_count: z.int().min(0),
    created_at: timestamp,
    updated_at: timestamp,
  })
  .register(apiSchemas, { id: "AdminCollection" });

export const publicCollection = z
  .strictObject({
    slug: z.string().optional(),
    id,
    uuid: z.string(),
    name: z.string(),
    description: z.string(),
    long_description: z.string(),
    cover_url: url,
    banner_url: url,
    featured: z.boolean(),
    template_count: z.int().min(0),
  })
  .register(apiSchemas, { id: "PublicCollection" });

const collectionFields = {
  long_description: z
    .string()
    .max(COLLECTION_LIMITS.LONG_DESCRIPTION)
    .optional(),
  description: z.string().max(COLLECTION_LIMITS.DESCRIPTION).optional(),
  visible: z.boolean().optional(),
  featured: z.boolean().optional(),
  cover_file_id: z
    .string()
    .nullable()
    .optional()
    .describe("file_id of a finished cover upload, or null to remove"),
  banner_file_id: z
    .string()
    .nullable()
    .optional()
    .describe("file_id of a finished cover upload, or null to remove"),
};
const collectionName = z.string().min(1).max(COLLECTION_LIMITS.NAME);
const collectionKeyword = z
  .string()
  .min(1)
  .max(COLLECTION_LIMITS.KEYWORD)
  .describe("No commas");
export const newCollection = z
  .strictObject({
    name: collectionName,
    keyword: collectionKeyword,
    ...collectionFields,
  })
  .register(apiSchemas, { id: "NewCollection" });
export const collectionChanges = z
  .strictObject({
    name: collectionName.optional(),
    keyword: collectionKeyword.optional(),
    ...collectionFields,
  })
  .register(apiSchemas, { id: "CollectionChanges" });
export const collectionSort = z
  .strictObject({
    template_ids: z
      .array(id)
      .describe(
        "Templates of this collection, each at most once; the rest become unsorted",
      ),
  })
  .register(apiSchemas, { id: "CollectionSort" });

// Bulk changes to collections and banners

const batchIds = z
  .array(id)
  .min(1)
  .max(1000)
  .describe("Unique ids, up to 1000; all change or none");
export const batchIdsBody = z
  .strictObject({ ids: batchIds })
  .register(apiSchemas, { id: "BatchIds" });
export const collectionBulkChanges = z
  .strictObject({
    ids: batchIds,
    visible: z.boolean().optional(),
    featured: z.boolean().optional(),
  })
  .describe("At least one of visible and featured")
  .register(apiSchemas, { id: "CollectionBulkChanges" });
export const categoryBulkChanges = z
  .strictObject({ ids: batchIds, visible: z.boolean() })
  .register(apiSchemas, { id: "CategoryBulkChanges" });
export const bannerBulkChanges = z
  .strictObject({ ids: batchIds, visible: z.boolean() })
  .register(apiSchemas, { id: "BannerBulkChanges" });

// Banners

const bannerTarget = z
  .enum(["collection", "template"])
  .describe("What the banner links to");
export const adminBanner = z
  .strictObject({
    id,
    title: z.string(),
    description: z.string(),
    button_text: z.string(),
    image_file_id: z.string(),
    image_url: url,
    target_type: bannerTarget,
    target_id: id,
    target_name: z
      .string()
      .describe(
        "The target collection name or template title; Unavailable once it is deleted",
      ),
    visible: z.boolean(),
    created_at: timestamp,
    updated_at: timestamp,
  })
  .register(apiSchemas, { id: "AdminBanner" });
export const publicBanner = adminBanner
  .omit({
    image_file_id: true,
    visible: true,
    created_at: true,
    updated_at: true,
  })
  .register(apiSchemas, { id: "PublicBanner" });
const bannerFields = {
  description: z.string().max(512).optional(),
  button_text: z.string().max(64).optional(),
  visible: z.boolean().optional(),
};
export const newBanner = z
  .strictObject({
    title: z.string().min(1).max(128),
    image_file_id: z.string().describe("file_id of a finished cover upload"),
    target_type: bannerTarget,
    target_id: id,
    ...bannerFields,
  })
  .register(apiSchemas, { id: "NewBanner" });
export const bannerChanges = z
  .strictObject({
    title: z.string().min(1).max(128).optional(),
    image_file_id: z
      .string()
      .optional()
      .describe("file_id of a finished cover upload"),
    target_type: bannerTarget.optional(),
    target_id: id.optional(),
    ...bannerFields,
  })
  .register(apiSchemas, { id: "BannerChanges" });

// Uploads

export const uploadKind = z.enum(["vnt", "graphic_vnt", "cover", "preview", "workflow_inputs"]);
export const newUpload = z
  .strictObject({
    kind: uploadKind,
    file_size: z.int().positive().describe("Bytes"),
    file_name: z
      .string()
      .optional()
      .describe(
        "Required for vnt, graphic_vnt and workflow_inputs: a vnt must end in .vnt, a graphic_vnt in .vnt or .flow, a workflow_inputs in .json",
      ),
  })
  .register(apiSchemas, { id: "NewUpload" });
export const upload = z
  .strictObject({
    upload_id: z.string(),
    part_size: z.int().positive(),
    part_count: z.int().positive(),
  })
  .register(apiSchemas, { id: "Upload" });

// Settings, account and tokens

export const siteLanguage = z.enum(showcaseLocales);
export const settings = z
  .strictObject({
    store_name: z.string(),
    site_language: siteLanguage,
    has_store_key: z.boolean(),
    vn_app_url: z.string().optional(),
  })
  .register(apiSchemas, { id: "Settings" });
export const settingsChanges = z
  .strictObject({ store_name: z.string().min(1).max(STORE_NAME_MAX_LENGTH) })
  .register(apiSchemas, { id: "SettingsChanges" });

const apiTokenFields = {
  id,
  name: z.string(),
  token_prefix: z
    .string()
    .describe("The first characters of the token, to tell tokens apart"),
  created_at: timestamp,
  last_used_at: timestamp.nullable(),
};
export const apiToken = z
  .strictObject(apiTokenFields)
  .register(apiSchemas, { id: "ApiToken" });
export const apiTokenList = z
  .strictObject({
    items: z.array(apiToken),
    usage: z.strictObject({
      api_base_url: z.string(),
      mcp_url: z.string(),
      openapi_url: z.string(),
      docs_ui_url: z.string().optional().describe("Only when Swagger UI is on"),
    }),
  })
  .register(apiSchemas, { id: "ApiTokenList" });
export const createdApiToken = z
  .strictObject({
    ...apiTokenFields,
    token: z.string().describe("The token itself; shown this once only"),
  })
  .register(apiSchemas, { id: "CreatedApiToken" });
export const newApiToken = z
  .strictObject({ name: z.string().min(1).max(API_TOKEN_LIMITS.NAME) })
  .register(apiSchemas, { id: "NewApiToken" });
