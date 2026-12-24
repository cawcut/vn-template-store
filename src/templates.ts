import { templateOrder, type TemplateSort } from './admin-service/table-sort.js';
import type Database from 'better-sqlite3';

import { fileUrl, type SiteUrls } from './file-urls.js';
import { MEDIA_TYPE } from './media.js';

// VN's limits for template fields.
export const LIMITS = {
  TITLE: 128,
  DESCRIPTION: 512,
  TAG_COUNT: 30,
  TAG_LENGTH: 30,
  TAGS_TOTAL: 1024,
} as const;

// creation_type values the store accepts (VN's enum). Video uploads a
// preview video and optional music, Music only music, VNTs a .vnt (Photo VNT
// a .flow), and AIKit an AI zip; all of them a cover. A Workflow template
// points at a public workflow on VN's workflow service, which runs it; it
// is imported from CawCut or created by the admin, never published by the
// app.
export const CREATION_TYPE = {
  VIDEO: 1,
  MUSIC: 2,
  VIDEO_VNT: 3,
  PHOTO_VNT: 4,
  AI_KIT: 5,
  WORKFLOW: 7,
} as const;
export const CREATION_TYPES: readonly number[] = Object.values(CREATION_TYPE);
export const CREATION_TYPES_TEXT = `${CREATION_TYPES.slice(0, -1).join(', ')} or ${CREATION_TYPES.at(-1)}`;

// How many text, image and video inputs (or outputs) a workflow has, as
// VN's Workflow input and output counts.
export interface WorkflowCounts {
  text_count: number;
  image_count: number;
  video_count: number;
}

// What a Workflow template keeps besides its files.
export interface WorkflowMeta {
  inputs: WorkflowCounts;
  outputs: WorkflowCounts;
  // The cover is left out of intro_files, as VN does when the cover was
  // taken from one of the intro videos.
  skip_background: boolean;
}

export const NO_WORKFLOW_COUNTS: WorkflowCounts = Object.freeze({ text_count: 0, image_count: 0, video_count: 0 });

export function parseWorkflowMeta(value: string | null): WorkflowMeta {
  const parsed = (value ? JSON.parse(value) : {}) as Partial<WorkflowMeta>;
  return {
    inputs: { ...NO_WORKFLOW_COUNTS, ...parsed.inputs },
    outputs: { ...NO_WORKFLOW_COUNTS, ...parsed.outputs },
    skip_background: parsed.skip_background === true,
  };
}

// An intro image or video of a Workflow template, in order.
export interface IntroFile {
  path: string;
  media_type: number;
  file_id: string;
}

// An uploaded music file, by its index in params.music.
export interface TemplateMusicFile {
  position: number;
  fileId: number;
}

// An optional creation_type filter from a query string (or an MCP number);
// null when it is not one the store accepts.
export function parseCreationTypeFilter(value: unknown): number | undefined | null {
  if (value === undefined || value === '') return undefined;
  const type = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return typeof type === 'number' && CREATION_TYPES.includes(type) ? type : null;
}

export interface TemplateRow {
  id: number;
  uuid: string;
  title: string;
  description: string;
  tags: string;
  // A store category, or null when uncategorized.
  category_id: number | null;
  category_name: string | null;
  apply_num: number;
  creation_type: number | null;
  duration: number | null;
  clips: number | null;
  pixel_width: number | null;
  pixel_height: number | null;
  version: number;
  raw_param: string;
  slug: string | null;
  status: 'listed' | 'unlisted';
  created_at: string;
  updated_at: string;
  // null for templates without a VNT (1 Video, 2 Music, 5 AIKit).
  vnt_path: string | null;
  ai_zip_path: string | null;
  cover_path: string | null;
  preview_path: string | null;
  optimized_cover_path: string | null;
  optimized_preview_path: string | null;
  cover_uid: string | null;
  cover_md5: string | null;
  cover_size: number | null;
  // Workflow templates (creation_type 7) only; null otherwise.
  public_workflow_id: string | null;
  workflow_meta: string | null;
  workflow_inputs_path: string | null;
  workflow_inputs_uid: string | null;
  workflow_inputs_md5: string | null;
  workflow_inputs_size: number | null;
  // JSON array of IntroFile, in order; [] for other templates.
  intro_files: string;
}

// extra adds columns after the template's own, joins adds joins.
function selectTemplates(extra = '', joins = ''): string {
  return `
  SELECT t.id, t.uuid, t.title, t.description, t.tags, t.category_id, t.apply_num, t.creation_type,
         t.duration, t.clips, t.pixel_width, t.pixel_height, t.version, t.raw_param, t.status,
         t.created_at, t.updated_at,
         vnt.path AS vnt_path, ai_zip.path AS ai_zip_path, cover.path AS cover_path, preview.path AS preview_path,
         optimized_cover.path AS optimized_cover_path, optimized_preview.path AS optimized_preview_path,
         cover.unique_id AS cover_uid, cover.md5 AS cover_md5, cover.size AS cover_size,
         t.public_workflow_id, t.workflow_meta,
         workflow_inputs.path AS workflow_inputs_path, workflow_inputs.unique_id AS workflow_inputs_uid,
         workflow_inputs.md5 AS workflow_inputs_md5, workflow_inputs.size AS workflow_inputs_size,
         (SELECT json_group_array(json_object('path', f.path, 'media_type', f.media_type, 'file_id', f.unique_id) ORDER BY i.position)
            FROM template_intro_file i JOIN file f ON f.id = i.file_id WHERE i.template_id = t.id) AS intro_files,
         c.name AS category_name,
         (SELECT slug FROM showcase_slug WHERE kind = 'template' AND resource_key = CAST(t.id AS TEXT)) AS slug${extra}
  FROM template t
  LEFT JOIN category c ON c.id = t.category_id AND c.deleted_at IS NULL
  LEFT JOIN file vnt ON vnt.id = t.vnt_file_id
  LEFT JOIN file ai_zip ON ai_zip.id = t.ai_zip_file_id
  LEFT JOIN file cover ON cover.id = t.cover_file_id
  LEFT JOIN file preview ON preview.id = t.preview_file_id
  LEFT JOIN file workflow_inputs ON workflow_inputs.id = t.workflow_inputs_file_id
  LEFT JOIN template_media_optimization cover_job ON cover_job.template_id=t.id AND cover_job.kind='cover'
  LEFT JOIN template_media_optimization preview_job ON preview_job.template_id=t.id AND preview_job.kind='preview'
  LEFT JOIN file optimized_cover ON optimized_cover.id=cover_job.output_file_id AND optimized_cover.deleted_at IS NULL
  LEFT JOIN file optimized_preview ON optimized_preview.id=preview_job.output_file_id AND optimized_preview.deleted_at IS NULL${joins}`;
}

const SELECT = selectTemplates();

// A collection, as far as picking and ordering its templates goes.
export interface CollectionScope {
  id: number;
  keyword: string;
}

// VN's collection membership: template t has a tag equal to the
// keyword, any case. lowercaseKeyword is an SQL expression already folded
// with unicode_lower (or a parameter folded the same way in JS).
export function taggedWith(lowercaseKeyword: string): string {
  return `EXISTS (SELECT 1 FROM json_each(t.tags) WHERE unicode_lower(ltrim(json_each.value, '#')) = ltrim(${lowercaseKeyword}, '#'))`;
}

const IN_COLLECTION = taggedWith('@keyword');

// The manual order inside a collection; templates never sorted come first,
// newest first, then the sorted ones in order (as in VN:
// isnull(order) desc, order, created_at desc, id desc).
const COLLECTION_ORDER_JOIN = `
  LEFT JOIN collection_template ct
    ON ct.collection_id = @collectionId AND ct.template_id = t.id AND ct.deleted_at IS NULL`;
const COLLECTION_ORDER = 'ct.sort_order IS NOT NULL, ct.sort_order, t.created_at DESC, t.id DESC';

function collectionParams(collection: CollectionScope) {
  return { collectionId: collection.id, keyword: collection.keyword.toLowerCase() };
}


// VN stores tags comma joined; empty entries and spaces around a tag
// are dropped (ValidateTemplateTagsString).
export function parseTags(tags: string): string[] {
  return tags
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag !== '');
}

export function tagsError(tags: string[]): string | undefined {
  if ([...tags.join(',')].length > LIMITS.TAGS_TOTAL) return `tags must be at most ${LIMITS.TAGS_TOTAL} characters`;
  if (tags.length > LIMITS.TAG_COUNT) return `tags must have at most ${LIMITS.TAG_COUNT} tags`;
  const long = tags.find((tag) => [...tag].length > LIMITS.TAG_LENGTH);
  if (long) return `each tag must be at most ${LIMITS.TAG_LENGTH} characters`;
  // Tags are stored comma joined by VN's contract.
  if (tags.some((tag) => tag.includes(','))) return 'a tag must not contain a comma';
  return undefined;
}

export interface NewTemplate {
  status?: TemplateStatus;
  uuid: string;
  title: string;
  description: string;
  tags: string[];
  categoryId: number | null;
  creationType: number | null;
  duration: number | null;
  clips: number | null;
  pixelWidth: number | null;
  pixelHeight: number | null;
  vntFileId: number | null;
  aiZipFileId: number | null;
  coverFileId: number | null;
  previewFileId: number | null;
  music: TemplateMusicFile[];
  rawParam: unknown;
  // VN's template version: 1 by default, 2 for a Workflow template.
  version?: number;
  publicWorkflowId?: string | null;
  workflowInputsFileId?: number | null;
  workflowMeta?: WorkflowMeta | null;
  // Intro images and videos of a Workflow template, in order.
  introFileIds?: number[];
}

export function insertTemplate(db: Database.Database, template: NewTemplate): number {
  const now = new Date().toISOString();
  const { music, introFileIds, workflowMeta, ...columns } = template;
  return db.transaction(() => {
    const result = db
      .prepare(
        `INSERT INTO template (uuid, title, description, tags, category_id, creation_type, duration, clips,
           pixel_width, pixel_height, version, vnt_file_id, ai_zip_file_id, cover_file_id, preview_file_id, raw_param,
           public_workflow_id, workflow_inputs_file_id, workflow_meta, status, created_at, updated_at)
         VALUES (@uuid, @title, @description, @tags, @categoryId, @creationType, @duration, @clips,
           @pixelWidth, @pixelHeight, @version, @vntFileId, @aiZipFileId, @coverFileId, @previewFileId, @rawParam,
           @publicWorkflowId, @workflowInputsFileId, @workflowMeta, @status, @now, @now)`,
      )
      .run({
        ...columns,
        version: template.version ?? 1,
        publicWorkflowId: template.publicWorkflowId ?? null,
        workflowInputsFileId: template.workflowInputsFileId ?? null,
        workflowMeta: workflowMeta ? JSON.stringify(workflowMeta) : null,
        status: template.status ?? 'listed',
        tags: JSON.stringify(template.tags),
        rawParam: JSON.stringify(template.rawParam),
        now,
      });
    const id = Number(result.lastInsertRowid);
    const addMusic = db.prepare('INSERT INTO template_music (template_id, file_id, position) VALUES (?, ?, ?)');
    for (const entry of music) addMusic.run(id, entry.fileId, entry.position);
    setIntroFiles(db, id, introFileIds ?? []);
    return id;
  })();
}

// Replaces a template's intro files with fileIds, in order.
function setIntroFiles(db: Database.Database, templateId: number, fileIds: number[]): void {
  db.prepare('DELETE FROM template_intro_file WHERE template_id = ?').run(templateId);
  const add = db.prepare('INSERT INTO template_intro_file (template_id, position, file_id) VALUES (?, ?, ?)');
  for (const [position, fileId] of fileIds.entries()) add.run(templateId, position, fileId);
}

// Whether any template, deleted or not, has this uuid: an imported
// template keeps the uuid it has on VN.
export function templateUuidTaken(db: Database.Database, uuid: string): boolean {
  return db.prepare('SELECT 1 FROM template WHERE uuid = ?').get(uuid) !== undefined;
}

// Templates the public sees: listed and not deleted.
export function getListedTemplateById(db: Database.Database, id: number): TemplateRow | undefined {
  return db.prepare(`${SELECT} WHERE t.id = ? AND t.status = 'listed' AND t.deleted_at IS NULL`).get(id) as
    | TemplateRow
    | undefined;
}

export function getListedTemplateByUuid(db: Database.Database, uuid: string): TemplateRow | undefined {
  return db.prepare(`${SELECT} WHERE t.uuid = ? AND t.status = 'listed' AND t.deleted_at IS NULL`).get(uuid) as
    | TemplateRow
    | undefined;
}

export function getTemplateById(db: Database.Database, id: number): TemplateRow | undefined {
  return db.prepare(`${SELECT} WHERE t.id = ? AND t.deleted_at IS NULL`).get(id) as TemplateRow | undefined;
}

export function listListedTemplates(
  db: Database.Database,
  filter: Pick<TemplateSearch, 'categoryId' | 'collection' | 'creationType'>,
  offset: number,
  limit: number,
): TemplateRow[] {
  return searchListedTemplates(db, filter, offset, limit);
}

export function countListedTemplates(
  db: Database.Database,
  filter: Pick<TemplateSearch, 'categoryId' | 'collection' | 'creationType'> = {},
): number {
  return countSearchedTemplates(db, filter);
}

export type TemplateStatus = TemplateRow['status'];
export const TEMPLATE_STATUSES: readonly TemplateStatus[] = ['listed', 'unlisted'];

// A category id, or 'none' for uncategorized templates.
export type CategoryFilter = number | 'none' | undefined;

export interface AdminTemplateFilter extends TemplateSort {
  q?: string;
  status?: TemplateStatus;
  category?: CategoryFilter;
  creationType?: number;
}

const ADMIN_WHERE = `
  t.deleted_at IS NULL
  AND (@q IS NULL OR t.id = @templateId OR unicode_lower(t.title) LIKE @q ESCAPE '\\' OR unicode_lower(t.description) LIKE @q ESCAPE '\\' OR EXISTS (SELECT 1 FROM json_each(t.tags) WHERE unicode_lower(json_each.value) LIKE @q ESCAPE '\\'))
  AND (@status IS NULL OR t.status = @status)
  AND (@category IS NULL OR (@category = 'none' AND t.category_id IS NULL) OR t.category_id = @category)
  AND (@creationType IS NULL OR t.creation_type = @creationType)`;

function adminParams(filter: AdminTemplateFilter) {
  return {
    q: filter.q ? likePattern(filter.q) : null,
    templateId: filter.q && /^[0-9]+$/.test(filter.q) && Number.isSafeInteger(Number(filter.q)) ? Number(filter.q) : null,
    status: filter.status ?? null,
    category: filter.category ?? null,
    creationType: filter.creationType ?? null,
  };
}

// Every undeleted template, for the admin page.
export function listTemplatesForAdmin(db: Database.Database, filter: AdminTemplateFilter, offset: number, limit: number): TemplateRow[] {
  return db
    .prepare(`${SELECT} WHERE ${ADMIN_WHERE} ORDER BY ${templateOrder(filter, 't.id DESC')} LIMIT @limit OFFSET @offset`)
    .all({ ...adminParams(filter), limit, offset }) as TemplateRow[];
}

export function countTemplatesForAdmin(db: Database.Database, filter: AdminTemplateFilter): number {
  return (db.prepare(`SELECT COUNT(*) AS count FROM template t WHERE ${ADMIN_WHERE}`).get(adminParams(filter)) as { count: number })
    .count;
}

export interface TemplateChanges {
  coverFileId?: number | null;
  previewFileId?: number | null;
  duration?: number | null;
  clips?: number | null;
  title?: string;
  description?: string;
  tags?: string[];
  status?: TemplateStatus;
  // null moves the template to uncategorized.
  categoryId?: number | null;
  publicWorkflowId?: string;
  workflowInputsFileId?: number | null;
  workflowMeta?: WorkflowMeta;
  introFileIds?: number[];
  // Replaces the stored CreateTemplateParam fields.
  rawParam?: Record<string, unknown>;
}

// Applies the given changes to an undeleted template; false when there is
// no such template.
export function updateTemplate(db: Database.Database, id: number, changes: TemplateChanges): boolean {
  return db.transaction(() => {
    const updated = updateTemplateRow(db, id, changes);
    if (updated && changes.introFileIds) setIntroFiles(db, id, changes.introFileIds);
    return updated;
  })();
}

function updateTemplateRow(db: Database.Database, id: number, changes: TemplateChanges): boolean {
  const result = db
    .prepare(
      `UPDATE template
       SET title = COALESCE(@title, title),
           description = COALESCE(@description, description),
           tags = COALESCE(@tags, tags),
           status = COALESCE(@status, status),
           category_id = CASE WHEN @setCategory THEN @categoryId ELSE category_id END,
           duration = CASE WHEN @setDuration THEN @duration ELSE duration END,
           clips = CASE WHEN @setClips THEN @clips ELSE clips END,
           cover_file_id = CASE WHEN @setCover THEN @coverFileId ELSE cover_file_id END,
           preview_file_id = CASE WHEN @setPreview THEN @previewFileId ELSE preview_file_id END,
           public_workflow_id = COALESCE(@publicWorkflowId, public_workflow_id),
           workflow_inputs_file_id = CASE WHEN @setWorkflowInputs THEN @workflowInputsFileId ELSE workflow_inputs_file_id END,
           workflow_meta = COALESCE(@workflowMeta, workflow_meta),
           raw_param = COALESCE(@rawParam, raw_param),
           updated_at = @now
       WHERE id = @id AND deleted_at IS NULL`,
    )
    .run({
      id,
      title: changes.title ?? null,
      description: changes.description ?? null,
      tags: changes.tags ? JSON.stringify(changes.tags) : null,
      status: changes.status ?? null,
      setCover: changes.coverFileId === undefined ? 0 : 1,
      coverFileId: changes.coverFileId ?? null,
      setPreview: changes.previewFileId === undefined ? 0 : 1,
      previewFileId: changes.previewFileId ?? null,
      setDuration: changes.duration === undefined ? 0 : 1,
      duration: changes.duration ?? null,
      setClips: changes.clips === undefined ? 0 : 1,
      clips: changes.clips ?? null,
      setCategory: changes.categoryId === undefined ? 0 : 1,
      categoryId: changes.categoryId ?? null,
      publicWorkflowId: changes.publicWorkflowId ?? null,
      setWorkflowInputs: changes.workflowInputsFileId === undefined ? 0 : 1,
      workflowInputsFileId: changes.workflowInputsFileId ?? null,
      workflowMeta: changes.workflowMeta ? JSON.stringify(changes.workflowMeta) : null,
      rawParam: changes.rawParam ? JSON.stringify(changes.rawParam) : null,
      now: new Date().toISOString(),
    });
  return result.changes > 0;
}

// Soft delete: the row stays, with deleted_at set, and every query skips it.
export function softDeleteTemplate(db: Database.Database, id: number): boolean {
  const now = new Date().toISOString();
  return db.prepare('UPDATE template SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL').run(now, now, id).changes > 0;
}

export interface TemplateSearch {
  // Substring of the title, description or a tag, any case.
  q?: string;
  // A whole tag, any case.
  tag?: string;
  categoryId?: number;
  // Only the collection's templates, in collection order.
  collection?: CollectionScope;
  creationType?: number;
}

// LIKE treats % and _ as wildcards; a search for them means the characters.
function likePattern(text: string): string {
  return `%${text.toLowerCase().replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

const SEARCH_WHERE = `
  t.status = 'listed' AND t.deleted_at IS NULL
  AND (@q IS NULL
       OR unicode_lower(t.title) LIKE @q ESCAPE '\\'
       OR unicode_lower(t.description) LIKE @q ESCAPE '\\'
       OR EXISTS (SELECT 1 FROM json_each(t.tags) WHERE unicode_lower(json_each.value) LIKE @q ESCAPE '\\'))
  AND (@tag IS NULL
       OR EXISTS (SELECT 1 FROM json_each(t.tags) WHERE unicode_lower(ltrim(json_each.value, '#')) = @tag))
  AND (@categoryId IS NULL OR t.category_id = @categoryId)
  AND (@creationType IS NULL OR t.creation_type = @creationType)
  AND (@keyword IS NULL OR ${IN_COLLECTION})`;

function searchParams(search: TemplateSearch) {
  return {
    q: search.q ? likePattern(search.q) : null,
    tag: search.tag ? search.tag.replace(/^#+/, '').toLowerCase() : null,
    categoryId: search.categoryId ?? null,
    creationType: search.creationType ?? null,
    keyword: search.collection ? search.collection.keyword.toLowerCase() : null,
    collectionId: search.collection?.id ?? null,
  };
}

// Listed templates matching the search, newest first (in collection order
// within a collection); with neither q nor tag this is the plain list.
export function searchListedTemplates(db: Database.Database, search: TemplateSearch, offset: number, limit: number): TemplateRow[] {
  const select = search.collection ? selectTemplates('', COLLECTION_ORDER_JOIN) : SELECT;
  const order = search.collection ? COLLECTION_ORDER : 't.id DESC';
  return db
    .prepare(`${select} WHERE ${SEARCH_WHERE} ORDER BY ${order} LIMIT @limit OFFSET @offset`)
    .all({ ...searchParams(search), limit, offset }) as TemplateRow[];
}

export function countSearchedTemplates(db: Database.Database, search: TemplateSearch): number {
  return (db.prepare(`SELECT COUNT(*) AS count FROM template t WHERE ${SEARCH_WHERE}`).get(searchParams(search)) as { count: number })
    .count;
}

export function incrementApplyNum(db: Database.Database, id: number): void {
  db.prepare(
    `UPDATE template SET apply_num = apply_num + 1 WHERE id = ? AND status = 'listed' AND deleted_at IS NULL`,
  ).run(id);
}

function toMs(iso: string): number {
  return new Date(iso).getTime();
}

// The uploaded music of a 1 Video or 2 Music template, by position in
// params.music; only the app's detail API needs it.
export function getTemplateMusicPaths(db: Database.Database, templateId: number): Array<{ position: number; path: string }> {
  return db
    .prepare('SELECT m.position, f.path FROM template_music m JOIN file f ON f.id = m.file_id WHERE m.template_id = ? ORDER BY m.position')
    .all(templateId) as Array<{ position: number; path: string }>;
}

// The app sends params as a JSON string and downloads params.music[i]
// .external_url as written, so each uploaded music entry gets its URL
// rebuilt from the current file base URL; everything else is kept as sent.
// params that no longer parse, or no longer have that entry, go back as
// stored rather than failing the response.
function paramsWithMusicUrls(params: unknown, music: Array<{ position: number; path: string }>, urls: SiteUrls): unknown {
  if (music.length === 0 || typeof params !== 'string') return params;
  let parsed: unknown;
  try {
    parsed = JSON.parse(params);
  } catch {
    return params;
  }
  const entries = (parsed as { music?: unknown } | null)?.music;
  if (!Array.isArray(entries)) return params;
  for (const { position, path } of music) {
    const entry: unknown = entries[position];
    if (entry !== null && typeof entry === 'object' && !Array.isArray(entry)) {
      (entry as Record<string, unknown>).external_url = fileUrl(urls, path);
    }
  }
  return JSON.stringify(parsed);
}

// VN's template response, for a store that has no
// users, reviews, likes or thumbnails: those fields come back as fixed
// defaults rather than missing, so the app parses the response as it does
// VN's. The app's own CreateTemplateParam fields are echoed from
// raw_param, with the stored columns and current file URLs on top.
export function toApiTemplate(
  row: TemplateRow,
  urls: SiteUrls,
  music: Array<{ position: number; path: string }> = [],
): Record<string, unknown> {
  const raw = JSON.parse(row.raw_param) as Record<string, unknown>;
  const background = fileUrl(urls, row.cover_path);
  const preview = fileUrl(urls, row.preview_path);
  const createdMs = toMs(row.created_at);
  return {
    ...raw,
    creation_type: row.creation_type ?? 0,
    duration: row.duration ?? 0,
    clips: row.clips ?? 0,
    pixel_width: row.pixel_width ?? 0,
    pixel_height: row.pixel_height ?? 0,
    title: row.title,
    description: row.description,
    tags: (JSON.parse(row.tags) as string[]).join(','),
    // VN answers its default category for templates without one.
    category_id: row.category_id === null ? 'others' : String(row.category_id),
    version: row.version,
    params: paramsWithMusicUrls(raw.params, music, urls),
    vnt_url: fileUrl(urls, row.vnt_path),
    ai_zip_url: fileUrl(urls, row.ai_zip_path),
    background: background || preview,
    postvideourl: preview || background,
    payment_type: typeof raw.payment_type === 'string' && raw.payment_type ? raw.payment_type : 'free',
    price: typeof raw.price === 'number' ? raw.price : 0,
    free_edit_mode: raw.free_edit_mode === true,
    id: row.id,
    uuid: row.uuid,
    apply_num: row.apply_num,
    like_num: 0,
    liked: false,
    recommend: 0,
    type: 1,
    publish_status: true,
    order: 0,
    rate: 0,
    user_id: 0,
    author: '',
    user_channel: '',
    zone: '',
    country_code: '',
    language: '',
    page_count: 0,
    thumbnails: [],
    workflow_param: row.creation_type === CREATION_TYPE.WORKFLOW ? workflowParam(row, urls) : null,
    create_time: new Date(createdMs).toISOString(),
    create_time_ms: createdMs,
    created_at_ms: createdMs,
    audit_at_ms: createdMs,
    updated_at_ms: toMs(row.updated_at),
  };
}

// Input or output counts as VN sends them: counts of zero are left out.
function ioBrief(counts: WorkflowCounts): Partial<WorkflowCounts> {
  return Object.fromEntries(Object.entries(counts).filter(([, count]) => count > 0));
}

export function introFiles(row: Pick<TemplateRow, 'intro_files'>): IntroFile[] {
  return JSON.parse(row.intro_files ?? '[]') as IntroFile[];
}

// VN's workflow_param for a Workflow template: intro_files has the cover,
// unless skip_background, then the intro images and videos in order;
// intro_images (kept for older apps) always starts with the cover and has
// only images.
export function workflowParam(row: TemplateRow, urls: SiteUrls) {
  const meta = parseWorkflowMeta(row.workflow_meta);
  const background = fileUrl(urls, row.cover_path);
  const intro = introFiles(row);
  const extras = intro.map((file) => fileUrl(urls, file.path));
  const images = intro.filter((file) => file.media_type !== MEDIA_TYPE.VIDEO).map((file) => fileUrl(urls, file.path));
  return {
    inputs: ioBrief(meta.inputs),
    outputs: ioBrief(meta.outputs),
    public_workflow_id: row.public_workflow_id ?? '',
    intro_images: [background, ...images],
    intro_files: meta.skip_background ? extras : [background, ...extras],
  };
}

// VN's project for a Workflow template, sent with the app's template
// detail: the inputs definition (media_type 10033) as its one config, and
// the cover.
export function workflowProject(row: TemplateRow, urls: SiteUrls) {
  const createdMs = toMs(row.created_at);
  const updatedMs = toMs(row.updated_at);
  const configs = row.workflow_inputs_path
    ? [
        {
          download_url: fileUrl(urls, row.workflow_inputs_path),
          file_md5: row.workflow_inputs_md5 ?? '',
          media_type: MEDIA_TYPE.WORKFLOW_INPUTS,
          unique_id: row.workflow_inputs_uid ?? '',
        },
      ]
    : [];
  return {
    configs,
    cover_img_md5: row.cover_md5 ?? '',
    cover_img_unique_id: row.cover_uid ?? '',
    cover_img_url: fileUrl(urls, row.cover_path),
    // VN sends the title here.
    description: row.title,
    footages: [],
    generate_time: createdMs,
    materials: [],
    meta: (JSON.parse(row.raw_param) as { params?: unknown }).params ?? '{}',
    modifier_time: updatedMs,
    pages: null,
    size: (row.workflow_inputs_size ?? 0) + (row.cover_size ?? 0),
    status: 1,
    title: row.title,
    unique_id: row.uuid,
    upload_time: updatedMs,
    uploaded_time: createdMs,
    zone: '',
  };
}

export type CollectionTemplateRow = TemplateRow & { sorted: number };

const COLLECTION_ADMIN_WHERE = `${ADMIN_WHERE} AND ${IN_COLLECTION}`;

// A collection's undeleted templates, listed or not, in collection order.
export function listCollectionTemplatesForAdmin(
  db: Database.Database,
  collection: CollectionScope,
  status: TemplateStatus | undefined,
  offset: number,
  limit: number,
  filter: Omit<AdminTemplateFilter, 'status'> = {},
): CollectionTemplateRow[] {
  return db
    .prepare(
      `${selectTemplates(', ct.sort_order IS NOT NULL AS sorted', COLLECTION_ORDER_JOIN)}
       WHERE ${COLLECTION_ADMIN_WHERE} ORDER BY ${templateOrder(filter, COLLECTION_ORDER)} LIMIT @limit OFFSET @offset`,
    )
    .all({ ...collectionParams(collection), ...adminParams({ ...filter, status }), limit, offset }) as CollectionTemplateRow[];
}

export function countCollectionTemplatesForAdmin(db: Database.Database, collection: CollectionScope, status?: TemplateStatus, filter: Omit<AdminTemplateFilter, 'status'> = {}): number {
  return (
    db
      .prepare(`SELECT COUNT(*) AS count FROM template t WHERE ${COLLECTION_ADMIN_WHERE}`)
      .get({ keyword: collection.keyword.toLowerCase(), ...adminParams({ ...filter, status }) }) as { count: number }
  ).count;
}
