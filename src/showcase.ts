import type { CollectionRow } from './collections.js';
import { fileUrl, type SiteUrls } from './file-urls.js';
import { MEDIA_TYPE } from './media.js';
import { CREATION_TYPE, introFiles, parseWorkflowMeta, type TemplateRow } from './templates.js';

// The link a template's QR code and "Use Template in VN App" button carry:
// VN://template?uuid=<uuid>&host=<host[:port][/prefix]>&tls=<0|1>, with tls
// left out for https (the app's default). See the T1 requirements doc §5.
export function appLink(publicUrl: string, uuid: string): string {
  const url = new URL(publicUrl);
  const host = `${url.host}${url.pathname.replace(/\/+$/, '')}`;
  const tls = url.protocol === 'https:' ? '' : '&tls=0';
  return `VN://template?uuid=${uuid}&host=${host}${tls}`;
}

// Cover and preview each stand in for the other when missing, as in
// VN's template API.
function media(row: TemplateRow, urls: SiteUrls, optimizeCover: boolean, optimizePreview: boolean) {
  const cover = fileUrl(urls, (optimizeCover && row.optimized_cover_path) || row.cover_path);
  const preview = fileUrl(urls, (optimizePreview && row.optimized_preview_path) || row.preview_path);
  return {
    cover_url: cover || preview,
    preview_url: preview || cover,
  };
}

export function toTemplateSummary(row: TemplateRow, urls: SiteUrls) {
  return {
    id: row.id,
    uuid: row.uuid,
    title: row.title,
    tags: JSON.parse(row.tags) as string[],
    category_id: row.category_id,
    creation_type: row.creation_type,
    ...media(row, urls, true, true),
    apply_num: row.apply_num,
    duration: row.duration,
    created_at: row.created_at,
  };
}

export function toTemplateDetail(row: TemplateRow, urls: SiteUrls & { showcasePublicUrl?: string }, optimized = true) {
  return {
    ...toTemplateSummary(row, urls),
    ...media(row, urls, false, optimized),
    description: row.description,
    category_name: row.category_name,
    creation_type: row.creation_type,
    clips: row.clips,
    pixel_width: row.pixel_width,
    pixel_height: row.pixel_height,
    app_link: appLink(urls.publicUrl, row.uuid),
    showcase_url: urls.showcasePublicUrl ?? urls.publicUrl,
  };
}

// A Workflow template's own fields, as the admin edits them; null for
// other templates.
function adminWorkflow(row: TemplateRow, urls: SiteUrls) {
  if (row.creation_type !== CREATION_TYPE.WORKFLOW) return null;
  const meta = parseWorkflowMeta(row.workflow_meta);
  const raw = JSON.parse(row.raw_param) as Record<string, unknown>;
  return {
    public_workflow_id: row.public_workflow_id ?? '',
    inputs: meta.inputs,
    outputs: meta.outputs,
    skip_background: meta.skip_background,
    intro_files: introFiles(row).map((file) => ({
      file_id: file.file_id,
      url: fileUrl(urls, file.path),
      kind: file.media_type === MEDIA_TYPE.VIDEO ? ('video' as const) : ('image' as const),
    })),
    workflow_inputs_file_id: row.workflow_inputs_uid,
    workflow_inputs_url: fileUrl(urls, row.workflow_inputs_path),
    price: typeof raw.price === 'number' ? raw.price : 0,
    payment_type: typeof raw.payment_type === 'string' && raw.payment_type ? raw.payment_type : 'free',
    used_ai_kits: Array.isArray(raw.used_ai_kits) ? (raw.used_ai_kits as Array<Record<string, string>>) : [],
  };
}

export function toAdminTemplate(row: TemplateRow, urls: SiteUrls) {
  return {
    workflow: adminWorkflow(row, urls),
    cover_file_url: fileUrl(urls, row.cover_path),
    preview_file_url: fileUrl(urls, row.preview_path),
    clips: row.clips,
    ...toTemplateSummary(row, urls),
    ...media(row, urls, false, false),
    description: row.description,
    category_name: row.category_name,
    status: row.status,
    slug: row.slug,
    updated_at: row.updated_at,
  };
}

export function toAdminCollection(row: CollectionRow, urls: SiteUrls) {
  return {
    id: row.id,
    uuid: row.uuid,
    name: row.name,
    keyword: row.keyword,
    long_description: row.long_description,
    description: row.description,
    // The upload file_id, as the admin API takes it.
    cover_file_id: row.cover_file_uid,
    cover_url: fileUrl(urls, row.cover_path),
    banner_file_id: row.banner_file_uid,
    banner_url: fileUrl(urls, row.banner_path),
    visible: row.visible === 1,
    featured: row.featured === 1,
    template_count: row.template_count,
    listed_count: row.listed_count,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// The keyword stays private: it is how the admin picks templates.
export function toPublicCollection(row: CollectionRow, urls: SiteUrls) {
  return {
    long_description: row.long_description,
    id: row.id,
    uuid: row.uuid,
    name: row.name,
    description: row.description,
    cover_url: fileUrl(urls, row.cover_path),
    banner_url: fileUrl(urls, row.banner_path),
    featured: row.featured === 1,
    template_count: row.listed_count,
  };
}
