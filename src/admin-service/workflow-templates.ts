import type Database from 'better-sqlite3';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';

import { categoryTakes, getCategory } from '../categories.js';
import type { Config } from '../config.js';
import { newId, newToken } from '../ids.js';
import { KeyedLock } from '../lock.js';
import { MEDIA_TYPE, UPLOAD_STATUS, getFileByUniqueId, insertFile, setUploadStatus, type FileRow } from '../media.js';
import { toAdminTemplate } from '../showcase.js';
import { UploadTooLargeError, type FileStorage } from '../storage.js';
import {
  CREATION_TYPE,
  LIMITS,
  NO_WORKFLOW_COUNTS,
  getTemplateById,
  insertTemplate,
  parseTags,
  parseWorkflowMeta,
  tagsError,
  templateUuidTaken,
  type TemplateChanges,
  type TemplateRow,
  type WorkflowCounts,
  type WorkflowMeta,
} from '../templates.js';
import { fail, isObject, ok, type Problem, type Result } from './result.js';

// The inputs definition is a small JSON file.
export const WORKFLOW_INPUTS_MAX_BYTES = 1024 * 1024;
// Intro images and videos besides the cover.
export const INTRO_FILES_MAX = 9;
export const USED_AI_KITS_MAX = 10;
// VN's template version for scripted templates, which Workflow templates are.
const WORKFLOW_VERSION = 2;
// The data_version VN's workflow service publishes with.
const WORKFLOW_DATA_VERSION = 136;

const SOURCE_TIMEOUT_MS = 15_000;
const DOWNLOAD_TIMEOUT_MS = 120_000;
const SOURCE_MAX_BYTES = 2 * 1024 * 1024;

const PUBLIC_WORKFLOW_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
// VN's template uuid: 32 hex characters (a dashed UUID is accepted too).
const TEMPLATE_UUID = /^[0-9a-fA-F]{32}$|^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

type Failure = { ok: false; problem: Problem };

export interface UsedAiKit {
  vendor: string;
  app_id: string;
  model_id: string;
  model_name: string;
  icon: string;
}

// The template uuid a CawCut QR code carries: VN://template?uuid=<uuid>,
// or the bare uuid. A link with a host comes from another template store.
export function parseWorkflowLink(value: unknown): { uuid: string } | string {
  if (typeof value !== 'string' || !value.trim()) return 'link must be a VN://template link or a template uuid';
  const text = value.trim();
  if (TEMPLATE_UUID.test(text)) return { uuid: text.replaceAll('-', '').toLowerCase() };
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return 'link must be a VN://template link or a template uuid';
  }
  if (url.protocol.toLowerCase() !== 'vn:' || url.hostname.toLowerCase() !== 'template') {
    return 'link must be a VN://template link or a template uuid';
  }
  if (url.searchParams.get('host')) return 'This QR code is from another template store, not from CawCut';
  const uuid = url.searchParams.get('uuid') ?? '';
  if (!TEMPLATE_UUID.test(uuid)) return 'The link has no valid template uuid';
  return { uuid: uuid.replaceAll('-', '').toLowerCase() };
}

// The inputs of a workflow inputs definition ({"inputs": [...]}), counted
// by data_type as VN counts them; total counts every input, as clips does.
export function countWorkflowInputs(text: string): { counts: WorkflowCounts; total: number } | string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return 'The workflow inputs file is not valid JSON';
  }
  const inputs = isObject(parsed) ? parsed.inputs : undefined;
  if (!Array.isArray(inputs)) return 'The workflow inputs file must be a JSON object with an inputs array';
  const counts = { ...NO_WORKFLOW_COUNTS };
  for (const input of inputs) {
    const type = isObject(input) && typeof input.data_type === 'string' ? input.data_type.toLowerCase() : '';
    if (type === 'text') counts.text_count++;
    else if (type === 'image') counts.image_count++;
    else if (type === 'video') counts.video_count++;
  }
  return { counts, total: inputs.length };
}

// Counts from a request ({text_count, image_count, video_count}, each
// optional), or an error message.
function parseCounts(value: unknown, name: string): WorkflowCounts | string {
  if (!isObject(value)) return `${name} must be an object with text_count, image_count and video_count`;
  const counts = { ...NO_WORKFLOW_COUNTS };
  for (const key of Object.keys(value)) {
    if (!(key in counts)) return `${name} has an unknown field ${key}`;
    const count = value[key];
    if (!(typeof count === 'number' && Number.isInteger(count) && count >= 0 && count <= 100)) {
      return `${name}.${key} must be a whole number from 0 to 100`;
    }
    counts[key as keyof WorkflowCounts] = count;
  }
  return counts;
}

function parseUsedAiKits(value: unknown): UsedAiKit[] | string {
  if (!Array.isArray(value) || value.length > USED_AI_KITS_MAX) return `used_ai_kits must be a list of at most ${USED_AI_KITS_MAX} AI models`;
  const kits: UsedAiKit[] = [];
  for (const [index, entry] of value.entries()) {
    if (!isObject(entry)) return `used_ai_kits[${index}] must be an object`;
    const text = (key: string, max: number, required: boolean): string | undefined => {
      const field = entry[key];
      if (field === undefined && !required) return '';
      if (typeof field !== 'string' || (required && !field.trim()) || field.length > max) return undefined;
      return field.trim();
    };
    const kit = {
      vendor: text('vendor', 64, true),
      app_id: text('app_id', 64, false),
      model_id: text('model_id', 64, true),
      model_name: text('model_name', 128, false),
      icon: text('icon', 512, false),
    };
    const missing = Object.entries(kit).find(([, field]) => field === undefined);
    if (missing) return `used_ai_kits[${index}].${missing[0]} is missing or too long`;
    kits.push(kit as UsedAiKit);
  }
  return kits;
}

function parsePrice(value: unknown): number | string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1_000_000) return 'price must be a number from 0 to 1000000';
  return value;
}

// VN charges credits for a workflow that costs any; it is free otherwise.
function paymentType(price: number): string {
  return price > 0 ? 'credit' : 'free';
}

// The CreateTemplateParam fields VN's workflow service publishes a
// Workflow template with; the app detail echoes them.
function workflowRawParam(fields: { price: number; paymentType?: string; usedAiKits: UsedAiKit[]; dataVersion?: number }) {
  return {
    version: WORKFLOW_VERSION,
    creation_type: CREATION_TYPE.WORKFLOW,
    data_version: fields.dataVersion ?? WORKFLOW_DATA_VERSION,
    params: '{}',
    platform: 'Web',
    free_edit_mode: false,
    price: fields.price,
    payment_type: fields.paymentType ?? paymentType(fields.price),
    used_ai_kits: fields.usedAiKits,
  };
}

// The first video among the intro files stands in as the preview video.
function previewOf(files: FileRow[]): number | null {
  return files.find((file) => file.media_type === MEDIA_TYPE.VIDEO)?.id ?? null;
}

async function readText(storage: FileStorage, name: string, maxBytes: number): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of await storage.openRead(name)) {
    size += (chunk as Buffer).length;
    if (size > maxBytes) throw new UploadTooLargeError(`The file is larger than ${maxBytes} bytes`);
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

// What a file downloaded from VN becomes, by its extension (or, without
// one, its Content-Type).
const DOWNLOAD_KINDS: Record<string, { mediaType: number; extension: string }> = {
  '.jpg': { mediaType: MEDIA_TYPE.COVER_IMG, extension: '.jpg' },
  '.jpeg': { mediaType: MEDIA_TYPE.COVER_IMG, extension: '.jpg' },
  '.png': { mediaType: MEDIA_TYPE.COVER_IMG, extension: '.png' },
  '.webp': { mediaType: MEDIA_TYPE.COVER_IMG, extension: '.webp' },
  '.mp4': { mediaType: MEDIA_TYPE.VIDEO, extension: '.mp4' },
  '.m4v': { mediaType: MEDIA_TYPE.VIDEO, extension: '.mp4' },
  '.mov': { mediaType: MEDIA_TYPE.VIDEO, extension: '.mov' },
  '.json': { mediaType: MEDIA_TYPE.WORKFLOW_INPUTS, extension: '.json' },
};
const CONTENT_TYPE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'video/mp4': '.mp4',
  'video/quicktime': '.mov',
  'application/json': '.json',
};

function sourceProblem(message: string): Failure {
  return fail(502, 'source_unavailable', message);
}

// A Workflow template as VN's template API answers for it, checked.
export interface SourceTemplate {
  uuid: string;
  title: string;
  description: string;
  tags: string[];
  coverUrl: string;
  introUrls: string[];
  skipBackground: boolean;
  inputsUrl: string | null;
  inputsMd5: string | null;
  publicWorkflowId: string;
  inputs: WorkflowCounts;
  outputs: WorkflowCounts;
  price: number;
  paymentType: string;
  usedAiKits: UsedAiKit[];
  dataVersion: number;
  clips: number;
  pixelWidth: number | null;
  pixelHeight: number | null;
}

function sourceCounts(value: unknown): WorkflowCounts {
  const counts = { ...NO_WORKFLOW_COUNTS };
  if (!isObject(value)) return counts;
  for (const key of Object.keys(counts) as Array<keyof WorkflowCounts>) {
    const count = value[key];
    if (typeof count === 'number' && Number.isInteger(count) && count >= 0) counts[key] = count;
  }
  return counts;
}

function wholeOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

// Reads VN's template detail into a SourceTemplate, or why it cannot be
// imported.
export function parseSourceTemplate(uuid: string, data: unknown): SourceTemplate | Failure {
  if (!isObject(data)) return sourceProblem('VN answered without a template');
  if (data.creation_type !== CREATION_TYPE.WORKFLOW) {
    return fail(
      400,
      'unsupported_template_type',
      `Only Workflow templates (creation_type ${CREATION_TYPE.WORKFLOW}) can be imported; this one is creation_type ${String(data.creation_type)}`,
    );
  }
  const workflow = isObject(data.workflow_param) ? data.workflow_param : {};
  const publicWorkflowId = typeof workflow.public_workflow_id === 'string' ? workflow.public_workflow_id.trim() : '';
  if (!publicWorkflowId) return sourceProblem('The template has no public workflow id');
  const coverUrl = typeof data.background === 'string' ? data.background : '';
  if (!coverUrl) return sourceProblem('The template has no cover image');
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  if (!title || [...title].length > LIMITS.TITLE) return sourceProblem(`The template title must be 1 to ${LIMITS.TITLE} characters`);
  const description = typeof data.description === 'string' ? data.description.trim() : '';
  if ([...description].length > LIMITS.DESCRIPTION) return sourceProblem(`The template description is longer than ${LIMITS.DESCRIPTION} characters`);

  const introFiles = Array.isArray(workflow.intro_files) ? workflow.intro_files.filter((url): url is string => typeof url === 'string' && url !== '') : [];
  const introUrls = [...new Set(introFiles.filter((url) => url !== coverUrl))];
  if (introUrls.length > INTRO_FILES_MAX) return sourceProblem(`The template has more than ${INTRO_FILES_MAX} intro files`);
  const project = isObject(data.project) ? data.project : {};
  const config = (Array.isArray(project.configs) ? project.configs : []).find(
    (entry) => isObject(entry) && entry.media_type === MEDIA_TYPE.WORKFLOW_INPUTS && typeof entry.download_url === 'string' && entry.download_url,
  ) as Record<string, unknown> | undefined;

  const price = typeof data.price === 'number' && Number.isFinite(data.price) && data.price >= 0 ? data.price : 0;
  const kits = parseUsedAiKits(Array.isArray(data.used_ai_kits) ? data.used_ai_kits.slice(0, USED_AI_KITS_MAX) : []);
  const tags = typeof data.tags === 'string' ? parseTags(data.tags) : [];
  return {
    uuid,
    title,
    description,
    tags: tagsError(tags) ? [] : tags,
    coverUrl,
    introUrls,
    skipBackground: introFiles.length > 0 && introFiles[0] !== coverUrl,
    inputsUrl: config ? (config.download_url as string) : null,
    inputsMd5: config && typeof config.file_md5 === 'string' && /^[0-9a-f]{32}$/i.test(config.file_md5) ? config.file_md5.toLowerCase() : null,
    publicWorkflowId,
    inputs: sourceCounts(workflow.inputs),
    outputs: sourceCounts(workflow.outputs),
    price,
    paymentType: typeof data.payment_type === 'string' && data.payment_type ? data.payment_type : paymentType(price),
    usedAiKits: typeof kits === 'string' ? [] : kits,
    dataVersion: wholeOrNull(data.data_version) ?? WORKFLOW_DATA_VERSION,
    clips: wholeOrNull(data.clips) ?? 0,
    pixelWidth: wholeOrNull(data.pixel_width),
    pixelHeight: wholeOrNull(data.pixel_height),
  };
}

type FetchLike = typeof fetch;

// Workflow templates (creation_type 7): imported from VN by a CawCut QR
// code, or created from uploads. The store keeps what the app shows and
// the public_workflow_id it runs on VN's workflow service.
const MAX_REDIRECTS = 3;

export function createWorkflowService(db: Database.Database, storage: FileStorage, config: Config, fetchImpl: FetchLike = fetch) {
  const lock = new KeyedLock();
  const apiUrl = new URL(config.vnImportApiUrl);

  // Files are only fetched over https, unless VN's API is itself plain
  // http (a local stand-in).
  function downloadUrl(value: string): URL | undefined {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return undefined;
    }
    const allowed = url.protocol === 'https:' || (url.protocol === 'http:' && apiUrl.protocol === 'http:');
    return allowed && !url.username && !url.password ? url : undefined;
  }

  async function fetchSource(uuid: string): Promise<SourceTemplate | Failure> {
    const url = `${config.vnImportApiUrl}/public/template/unique_id/${encodeURIComponent(uuid)}`;
    let body: unknown;
    try {
      const response = await fetchImpl(url, { signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS), headers: { accept: 'application/json' } });
      if (!response.ok) return sourceProblem(`VN's template API answered HTTP ${response.status}`);
      const text = await response.text();
      if (text.length > SOURCE_MAX_BYTES) return sourceProblem("VN's template API answered too much data");
      body = JSON.parse(text);
    } catch {
      return sourceProblem("VN's template API could not be reached; check the store's network access and try again");
    }
    if (!isObject(body)) return sourceProblem("VN's template API answered something unexpected");
    if (body.code !== 1) return fail(404, 'source_not_found', 'No template with this uuid on VN');
    return parseSourceTemplate(uuid, body.data);
  }

  // Downloads a file VN serves into the store's storage as a finished
  // file; expected decides what it may be.
  async function download(source: string, expected: readonly number[], maxBytes: number, md5?: string | null): Promise<FileRow | Failure> {
    const first = downloadUrl(source);
    if (!first) return sourceProblem(`Refused to download ${source}: only https URLs are fetched`);
    let url: URL = first;
    let response: Response;
    try {
      const signal = AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS);
      // Redirects are followed by hand so every hop passes downloadUrl: a
      // CDN may not send the store to plain http or to another scheme.
      for (let hop = 0; ; hop++) {
        response = await fetchImpl(url, { signal, redirect: 'manual' });
        const location = response.headers.get('location');
        if (response.status < 300 || response.status >= 400 || !location) break;
        await response.body?.cancel().catch(() => undefined);
        const next = hop < MAX_REDIRECTS ? downloadUrl(new URL(location, url).href) : undefined;
        if (!next) return sourceProblem(`Refused to follow the redirect from ${url.href}`);
        url = next;
      }
    } catch {
      return sourceProblem(`Could not download ${url.href}`);
    }
    if (!response.ok || !response.body) return sourceProblem(`Downloading ${url.href} answered HTTP ${response.status}`);
    const extension = /\.[a-z0-9]+$/i.exec(url.pathname)?.[0].toLowerCase();
    const byType = CONTENT_TYPE_EXTENSIONS[(response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()];
    const kind = DOWNLOAD_KINDS[extension ?? ''] ?? DOWNLOAD_KINDS[byType ?? ''];
    if (!kind || !expected.includes(kind.mediaType)) {
      await response.body.cancel().catch(() => undefined);
      return sourceProblem(`${url.href} is not a supported file type`);
    }
    const declared = Number(response.headers.get('content-length'));
    if (declared > maxBytes) {
      await response.body.cancel().catch(() => undefined);
      return sourceProblem(`${url.href} is larger than ${maxBytes} bytes`);
    }
    const uniqueId = newId();
    const ref = { stagingId: uniqueId, name: `${uniqueId}${kind.extension}`, uploadId: null };
    try {
      const received = await storage.stageWhole(ref, Readable.fromWeb(response.body as WebReadableStream<Uint8Array>), maxBytes);
      if (md5 && received.md5.toLowerCase() !== md5) {
        await storage.discard(ref);
        return sourceProblem(`${url.href} does not match its MD5`);
      }
      insertFile(db, {
        uniqueId,
        mediaType: kind.mediaType,
        path: ref.name,
        size: received.size,
        md5: received.md5,
        uploadStatus: UPLOAD_STATUS.INIT,
        uploadToken: newToken(),
      });
      const size = await storage.commitWhole(ref);
      const file = getFileByUniqueId(db, uniqueId)!;
      setUploadStatus(db, file.id, UPLOAD_STATUS.SUCCESS, size);
      return getFileByUniqueId(db, uniqueId)!;
    } catch (error) {
      await storage.discard(ref).catch(() => undefined);
      if (error instanceof UploadTooLargeError) return sourceProblem(`${url.href} is larger than ${maxBytes} bytes`);
      return sourceProblem(`Could not store ${url.href}`);
    }
  }

  const isFailure = <T>(value: T | Failure): value is Failure => isObject(value) && (value as { ok?: unknown }).ok === false;

  // The template already imported under this uuid: its id, or null when it
  // was deleted (the uuid stays taken).
  function imported(uuid: string): { id: number | null } | undefined {
    const row = db.prepare('SELECT id, deleted_at FROM template WHERE uuid = ?').get(uuid) as { id: number; deleted_at: string | null } | undefined;
    return row ? { id: row.deleted_at ? null : row.id } : undefined;
  }

  function alreadyImported(uuid: string): Failure {
    return fail(409, 'template_exists', `This template was already imported (uuid ${uuid})`);
  }

  function category(value: unknown): { id: number | null } | Failure {
    if (value === undefined || value === null) return { id: null };
    const found = typeof value === 'number' ? getCategory(db, value) : undefined;
    if (!found) return fail(400, 'invalid_template', 'No such category');
    if (!categoryTakes(found.creation_type, CREATION_TYPE.WORKFLOW)) {
      return fail(400, 'category_type_mismatch', `The category takes only creation_type ${found.creation_type} templates`);
    }
    return { id: found.id };
  }

  function tagList(value: unknown): string[] | undefined | Failure {
    if (value === undefined) return undefined;
    if (!Array.isArray(value) || value.some((tag) => typeof tag !== 'string')) return fail(400, 'invalid_template', 'tags must be a list of strings');
    const tags = (value as string[]).map((tag) => tag.trim()).filter((tag) => tag !== '');
    const problem = tagsError(tags);
    return problem ? fail(400, 'invalid_template', problem) : tags;
  }

  // A finished admin or MCP upload of one of mediaTypes.
  function uploaded(value: unknown, mediaTypes: readonly number[]): FileRow | undefined {
    if (typeof value !== 'string') return undefined;
    const file = getFileByUniqueId(db, value);
    return file && file.upload_status === UPLOAD_STATUS.SUCCESS && mediaTypes.includes(file.media_type) ? file : undefined;
  }

  function introUploads(value: unknown): FileRow[] | Failure {
    if (!Array.isArray(value) || value.length > INTRO_FILES_MAX || new Set(value).size !== value.length) {
      return fail(400, 'invalid_template', `intro_file_ids must list at most ${INTRO_FILES_MAX} different file ids`);
    }
    const files: FileRow[] = [];
    for (const [index, fileId] of value.entries()) {
      const file = uploaded(fileId, [MEDIA_TYPE.COVER_IMG, MEDIA_TYPE.VIDEO]);
      if (!file) return fail(400, 'invalid_template', `intro_file_ids[${index}] must be a finished cover or preview upload`);
      files.push(file);
    }
    return files;
  }

  // A finished workflow_inputs upload, read and counted.
  async function inputsUpload(value: unknown): Promise<{ file: FileRow; counts: WorkflowCounts; total: number } | Failure> {
    const file = uploaded(value, [MEDIA_TYPE.WORKFLOW_INPUTS]);
    if (!file) return fail(400, 'invalid_template', 'workflow_inputs_file_id must be a finished workflow_inputs upload');
    let text: string;
    try {
      text = await readText(storage, file.path, WORKFLOW_INPUTS_MAX_BYTES);
    } catch (error) {
      if (error instanceof UploadTooLargeError) return fail(400, 'invalid_template', `The workflow inputs file is larger than ${WORKFLOW_INPUTS_MAX_BYTES} bytes`);
      throw error;
    }
    const counted = countWorkflowInputs(text);
    if (typeof counted === 'string') return fail(400, 'invalid_template', counted);
    return { file, ...counted };
  }

  function publicWorkflowId(value: unknown): string | Failure {
    const id = typeof value === 'string' ? value.trim() : '';
    if (!PUBLIC_WORKFLOW_ID.test(id)) {
      return fail(400, 'invalid_template', 'public_workflow_id must be 1 to 128 letters, digits, dots, colons, hyphens or underscores');
    }
    return id;
  }

  return {
    // What a CawCut QR code would import, without importing it.
    async preview(body: unknown) {
      const link = parseWorkflowLink(isObject(body) ? body.link : undefined);
      if (typeof link === 'string') return fail(400, 'invalid_link', link);
      const source = await fetchSource(link.uuid);
      if (isFailure(source)) return source;
      const existing = imported(link.uuid);
      return ok({
        uuid: source.uuid,
        title: source.title,
        description: source.description,
        cover_url: source.coverUrl,
        intro_urls: source.introUrls,
        public_workflow_id: source.publicWorkflowId,
        inputs: source.inputs,
        outputs: source.outputs,
        has_inputs_definition: source.inputsUrl !== null,
        price: source.price,
        payment_type: source.paymentType,
        used_ai_kits: source.usedAiKits,
        already_imported: existing !== undefined,
        template_id: existing?.id ?? null,
      });
    },

    // Imports the Workflow template a CawCut QR code points at: its fields,
    // and copies of its cover, intro files and inputs definition. It keeps
    // VN's uuid, so a template is imported once; it starts unlisted.
    async importTemplate(body: unknown) {
      if (!isObject(body)) return fail(400, 'invalid_request', 'Send a JSON object');
      const link = parseWorkflowLink(body.link);
      if (typeof link === 'string') return fail(400, 'invalid_link', link);
      const picked = category(body.category_id);
      if (isFailure(picked)) return picked;
      const tags = tagList(body.tags);
      if (isFailure(tags)) return tags;

      return lock.run(link.uuid, async () => {
        if (templateUuidTaken(db, link.uuid)) return alreadyImported(link.uuid);
        const source = await fetchSource(link.uuid);
        if (isFailure(source)) return source;

        const cover = await download(source.coverUrl, [MEDIA_TYPE.COVER_IMG], config.maxUploadBytes);
        if (isFailure(cover)) return cover;
        const intro: FileRow[] = [];
        for (const url of source.introUrls) {
          const file = await download(url, [MEDIA_TYPE.COVER_IMG, MEDIA_TYPE.VIDEO], config.maxUploadBytes);
          if (isFailure(file)) return file;
          intro.push(file);
        }
        const inputs = source.inputsUrl
          ? await download(source.inputsUrl, [MEDIA_TYPE.WORKFLOW_INPUTS], WORKFLOW_INPUTS_MAX_BYTES, source.inputsMd5)
          : null;
        if (isFailure(inputs)) return inputs;

        // Files of a failed import are never referenced; file GC removes them.
        if (templateUuidTaken(db, link.uuid)) return alreadyImported(link.uuid);
        const id = insertTemplate(db, {
          uuid: source.uuid,
          status: 'unlisted',
          title: source.title,
          description: source.description,
          tags: tags ?? source.tags,
          categoryId: picked.id,
          creationType: CREATION_TYPE.WORKFLOW,
          duration: 0,
          clips: source.clips,
          pixelWidth: source.pixelWidth,
          pixelHeight: source.pixelHeight,
          vntFileId: null,
          aiZipFileId: null,
          coverFileId: cover.id,
          previewFileId: previewOf(intro),
          music: [],
          version: WORKFLOW_VERSION,
          publicWorkflowId: source.publicWorkflowId,
          workflowInputsFileId: inputs?.id ?? null,
          workflowMeta: { inputs: source.inputs, outputs: source.outputs, skip_background: source.skipBackground },
          introFileIds: intro.map((file) => file.id),
          rawParam: workflowRawParam({
            price: source.price,
            paymentType: source.paymentType,
            usedAiKits: source.usedAiKits,
            dataVersion: source.dataVersion,
          }),
        });
        return ok(toAdminTemplate(getTemplateById(db, id)!, config));
      });
    },

    // Creates a Workflow template from finished uploads: a cover, optional
    // intro images and videos, and an optional inputs definition, whose
    // inputs then decide the input counts.
    async create(body: unknown) {
      if (!isObject(body)) return fail(400, 'invalid_template', 'Send a JSON object');
      const invalid = (message: string) => fail(400, 'invalid_template', message);
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      if (!title || [...title].length > LIMITS.TITLE) return invalid(`title must be 1 to ${LIMITS.TITLE} characters`);
      if (body.description !== undefined && typeof body.description !== 'string') return invalid('description must be a string');
      const description = ((body.description as string | undefined) ?? '').trim();
      if ([...description].length > LIMITS.DESCRIPTION) return invalid(`description must be at most ${LIMITS.DESCRIPTION} characters`);
      const tags = tagList(body.tags);
      if (isFailure(tags)) return tags;
      if (body.status !== undefined && body.status !== 'listed' && body.status !== 'unlisted') return invalid('status must be listed or unlisted');
      const picked = category(body.category_id);
      if (isFailure(picked)) return picked;
      const workflowId = publicWorkflowId(body.public_workflow_id);
      if (isFailure(workflowId)) return workflowId;
      for (const name of ['pixel_width', 'pixel_height']) {
        const value = body[name];
        if (value !== undefined && !(typeof value === 'number' && Number.isInteger(value) && value >= 0)) return invalid(`${name} must be a whole number of 0 or more`);
      }
      const cover = uploaded(body.cover_file_id, [MEDIA_TYPE.COVER_IMG]);
      if (!cover) return invalid('A cover image is required. cover_file_id must be a finished cover upload');
      const intro = body.intro_file_ids === undefined ? [] : introUploads(body.intro_file_ids);
      if (isFailure(intro)) return intro;
      if (body.skip_background !== undefined && typeof body.skip_background !== 'boolean') return invalid('skip_background must be true or false');

      let inputs: WorkflowCounts = { ...NO_WORKFLOW_COUNTS };
      let inputsFile: FileRow | null = null;
      let clips: number;
      if (body.workflow_inputs_file_id !== undefined && body.workflow_inputs_file_id !== null) {
        if (body.inputs !== undefined) return invalid('Give inputs or workflow_inputs_file_id, not both: the file decides the input counts');
        const read = await inputsUpload(body.workflow_inputs_file_id);
        if (isFailure(read)) return read;
        inputs = read.counts;
        inputsFile = read.file;
        clips = read.total;
      } else {
        if (body.inputs !== undefined) {
          const counts = parseCounts(body.inputs, 'inputs');
          if (typeof counts === 'string') return invalid(counts);
          inputs = counts;
        }
        clips = inputs.text_count + inputs.image_count + inputs.video_count;
      }
      const outputs = body.outputs === undefined ? { ...NO_WORKFLOW_COUNTS } : parseCounts(body.outputs, 'outputs');
      if (typeof outputs === 'string') return invalid(outputs);
      const price = body.price === undefined ? 0 : parsePrice(body.price);
      if (typeof price === 'string') return invalid(price);
      const kits = body.used_ai_kits === undefined ? [] : parseUsedAiKits(body.used_ai_kits);
      if (typeof kits === 'string') return invalid(kits);

      const id = insertTemplate(db, {
        uuid: newId(),
        status: body.status as 'listed' | 'unlisted' | undefined,
        title,
        description,
        tags: tags ?? [],
        categoryId: picked.id,
        creationType: CREATION_TYPE.WORKFLOW,
        duration: 0,
        clips,
        pixelWidth: (body.pixel_width as number | undefined) ?? null,
        pixelHeight: (body.pixel_height as number | undefined) ?? null,
        vntFileId: null,
        aiZipFileId: null,
        coverFileId: cover.id,
        previewFileId: previewOf(intro),
        music: [],
        version: WORKFLOW_VERSION,
        publicWorkflowId: workflowId,
        workflowInputsFileId: inputsFile?.id ?? null,
        workflowMeta: { inputs, outputs, skip_background: body.skip_background === true },
        introFileIds: intro.map((file) => file.id),
        rawParam: workflowRawParam({ price, usedAiKits: kits }),
      });
      return ok(toAdminTemplate(getTemplateById(db, id)!, config));
    },

    // The workflow fields of a template edit (public_workflow_id,
    // intro_file_ids, workflow_inputs_file_id, inputs, outputs, price,
    // used_ai_kits, skip_background), as changes; only a Workflow template
    // takes them.
    async parseChanges(current: TemplateRow, body: Record<string, unknown>): Promise<TemplateChanges | Failure> {
      const fields = ['public_workflow_id', 'intro_file_ids', 'workflow_inputs_file_id', 'inputs', 'outputs', 'price', 'used_ai_kits', 'skip_background'];
      const given = fields.filter((name) => body[name] !== undefined);
      if (given.length === 0) return {};
      const invalid = (message: string) => fail(400, 'invalid_template', message);
      if (current.creation_type !== CREATION_TYPE.WORKFLOW) return invalid(`${given[0]} applies only to Workflow templates`);

      const changes: TemplateChanges = {};
      const meta: WorkflowMeta = parseWorkflowMeta(current.workflow_meta);
      const raw = JSON.parse(current.raw_param) as Record<string, unknown>;
      let metaChanged = false;
      let rawChanged = false;

      if (body.public_workflow_id !== undefined) {
        const id = publicWorkflowId(body.public_workflow_id);
        if (isFailure(id)) return id;
        changes.publicWorkflowId = id;
      }
      if (body.intro_file_ids !== undefined) {
        const intro = introUploads(body.intro_file_ids);
        if (isFailure(intro)) return intro;
        changes.introFileIds = intro.map((file) => file.id);
        changes.previewFileId = previewOf(intro);
      }
      if (body.workflow_inputs_file_id !== undefined) {
        if (body.workflow_inputs_file_id === null) {
          changes.workflowInputsFileId = null;
        } else {
          if (body.inputs !== undefined) return invalid('Give inputs or workflow_inputs_file_id, not both: the file decides the input counts');
          const read = await inputsUpload(body.workflow_inputs_file_id);
          if (isFailure(read)) return read;
          changes.workflowInputsFileId = read.file.id;
          changes.clips = read.total;
          meta.inputs = read.counts;
          metaChanged = true;
        }
      }
      if (body.inputs !== undefined) {
        if (current.workflow_inputs_path && body.workflow_inputs_file_id !== null) {
          return invalid('The workflow inputs file decides the input counts; remove it (workflow_inputs_file_id null) to set them by hand');
        }
        const counts = parseCounts(body.inputs, 'inputs');
        if (typeof counts === 'string') return invalid(counts);
        meta.inputs = counts;
        changes.clips = counts.text_count + counts.image_count + counts.video_count;
        metaChanged = true;
      }
      if (body.outputs !== undefined) {
        const counts = parseCounts(body.outputs, 'outputs');
        if (typeof counts === 'string') return invalid(counts);
        meta.outputs = counts;
        metaChanged = true;
      }
      if (body.skip_background !== undefined) {
        if (typeof body.skip_background !== 'boolean') return invalid('skip_background must be true or false');
        meta.skip_background = body.skip_background;
        metaChanged = true;
      }
      if (body.price !== undefined) {
        const price = parsePrice(body.price);
        if (typeof price === 'string') return invalid(price);
        raw.price = price;
        raw.payment_type = paymentType(price);
        rawChanged = true;
      }
      if (body.used_ai_kits !== undefined) {
        const kits = parseUsedAiKits(body.used_ai_kits);
        if (typeof kits === 'string') return invalid(kits);
        raw.used_ai_kits = kits;
        rawChanged = true;
      }
      if (metaChanged) changes.workflowMeta = meta;
      if (rawChanged) changes.rawParam = raw;
      return changes;
    },
  };
}

export type WorkflowService = ReturnType<typeof createWorkflowService>;

