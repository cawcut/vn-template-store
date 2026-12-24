import type { FastifyPluginAsync } from 'fastify';

import type { StoreContext } from '../context.js';
import { newId, parseId } from '../ids.js';
import { AI_ZIP_MEDIA_TYPES, type FileRow, MEDIA_TYPE, VNT_MEDIA_TYPES, getUploadedFileByPath } from '../media.js';
import {
  CREATION_TYPE,
  CREATION_TYPES_TEXT,
  LIMITS,
  type TemplateMusicFile,
  getTemplateMusicPaths,
  getListedTemplateById,
  getListedTemplateByUuid,
  getTemplateById,
  incrementApplyNum,
  type TemplateRow,
  insertTemplate,
  parseTags,
  tagsError,
  toApiTemplate,
  workflowProject,
} from '../templates.js';
import { storeFileName } from '../file-urls.js';
import { CODE, failure, success } from './response.js';

const TEMPLATE_NOT_FOUND = failure(CODE.TEMPLATE_NOT_FOUND, 'template not found');

function optionalInteger(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

function optionalString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

interface TemplateFiles {
  vnt?: FileRow;
  aiZip?: FileRow;
  music: TemplateMusicFile[];
}

// The files a template of its creation_type must have, or why it cannot be
// created. A missing or wrong reference refuses the whole template, so no
// template is stored that the app could not download.
function templateFiles(param: Record<string, unknown>, uploaded: (url: unknown) => FileRow | undefined): TemplateFiles | string {
  const required = (field: string, mediaTypes: readonly number[], what: string): FileRow | string => {
    if (!optionalString(param[field])) return `${field} is empty`;
    const file = uploaded(param[field]);
    if (!file) return `${field} is not a file uploaded to this store`;
    if (!mediaTypes.includes(file.media_type)) return `${field} must be ${what}`;
    return file;
  };
  switch (param.creation_type) {
    case CREATION_TYPE.VIDEO_VNT:
    case CREATION_TYPE.PHOTO_VNT: {
      const vnt = required('vnt_url', VNT_MEDIA_TYPES, `a VNT package (media_type ${VNT_MEDIA_TYPES.join(' or ')})`);
      return typeof vnt === 'string' ? vnt : { vnt, music: [] };
    }
    case CREATION_TYPE.AI_KIT: {
      const aiZip = required('ai_zip_url', AI_ZIP_MEDIA_TYPES, `an AI zip (media_type ${AI_ZIP_MEDIA_TYPES.join(' or ')})`);
      return typeof aiZip === 'string' ? aiZip : { aiZip, music: [] };
    }
    case CREATION_TYPE.VIDEO: {
      const preview = required('postvideourl', [MEDIA_TYPE.VIDEO], `a video (media_type ${MEDIA_TYPE.VIDEO})`);
      if (typeof preview === 'string') return preview;
      const music = paramsMusic(param.params, uploaded);
      return typeof music === 'string' ? music : { music: music.uploaded };
    }
    // As on VN, where only the workflow service publishes them.
    case CREATION_TYPE.WORKFLOW:
      return 'Workflow templates (creation_type 7) are imported from CawCut in the admin page, not published by the app';
    case CREATION_TYPE.MUSIC: {
      const music = paramsMusic(param.params, uploaded);
      if (typeof music === 'string') return music;
      if (music.count === 0) return 'params.music is empty';
      return { music: music.uploaded };
    }
    default:
      return `creation_type must be ${CREATION_TYPES_TEXT}`;
  }
}

function parseParams(params: unknown): Record<string, unknown> | undefined {
  if (params === undefined || params === null || params === '') return {};
  if (typeof params !== 'string') return undefined;
  try {
    const parsed: unknown = JSON.parse(params);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

// How many entries params.music has, and the uploaded music among them by
// position. Official music (id > 0) comes from VN's music library and has
// no file here.
function paramsMusic(
  params: unknown,
  uploaded: (url: unknown) => FileRow | undefined,
): { count: number; uploaded: TemplateMusicFile[] } | string {
  const parsed = parseParams(params);
  if (!parsed) return 'params must be a JSON object string';
  const music = parsed.music ?? [];
  if (!Array.isArray(music)) return 'params.music must be an array';
  const files: TemplateMusicFile[] = [];
  for (const [position, entry] of music.entries()) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return `params.music[${position}] must be an object`;
    const { id, external_url: url } = entry as Record<string, unknown>;
    if (Number(id) > 0) continue;
    if (!optionalString(url)) return `params.music[${position}].external_url is empty`;
    const file = uploaded(url);
    if (!file) return `params.music[${position}].external_url is not a file uploaded to this store`;
    if (file.media_type !== MEDIA_TYPE.MP3) return `params.music[${position}].external_url must be music (media_type ${MEDIA_TYPE.MP3})`;
    files.push({ position, fileId: file.id });
  }
  return { count: music.length, uploaded: files };
}

export const userTemplateRoutes: FastifyPluginAsync<StoreContext> = async (app, { db, config }) => {
  // VN's CreateTemplate for V1 templates sent through the Store
  // channel, which always sends version 1. The query
  // parameters (client_country_code, client_system_language, zone) are
  // accepted and ignored.
  app.post('/template', async (request) => {
    const param = (request.body ?? {}) as Record<string, unknown>;
    if (param.version !== undefined && param.version !== null && param.version !== 1) {
      return failure(CODE.PARAMS_INVALID, 'only version 1 templates are supported');
    }
    const title = optionalString(param.title);
    const description = optionalString(param.description);
    if ([...title].length > LIMITS.TITLE) return failure(CODE.PARAMS_INVALID, `title must be at most ${LIMITS.TITLE} characters`);
    if ([...description].length > LIMITS.DESCRIPTION) {
      return failure(CODE.PARAMS_INVALID, `description must be at most ${LIMITS.DESCRIPTION} characters`);
    }
    const tags = parseTags(optionalString(param.tags));
    const tagProblem = tagsError(tags);
    if (tagProblem) return failure(CODE.PARAMS_INVALID, tagProblem);

    // vnt_url, ai_zip_url, background, postvideourl and the music in params
    // carry the file_key URLs media/new returned; only files this store
    // holds, fully uploaded, are accepted.
    const uploaded = (url: unknown) => {
      const name = storeFileName(config, url);
      return name ? getUploadedFileByPath(db, name) : undefined;
    };
    const files = templateFiles(param, uploaded);
    if (typeof files === 'string') return failure(CODE.PARAMS_INVALID, files);
    const cover = uploaded(param.background);
    const preview = uploaded(param.postvideourl);

    const id = insertTemplate(db, {
      uuid: newId(),
      title,
      description,
      tags,
      // The app sends an official VN category id, which means nothing
      // here; the store owner assigns a category in the admin page.
      categoryId: null,
      creationType: optionalInteger(param.creation_type),
      duration: optionalInteger(param.duration),
      // VN's field is clips; the client doc names it clip_count.
      clips: optionalInteger(param.clips) ?? optionalInteger(param.clip_count),
      pixelWidth: optionalInteger(param.pixel_width),
      pixelHeight: optionalInteger(param.pixel_height),
      vntFileId: files.vnt?.id ?? null,
      aiZipFileId: files.aiZip?.id ?? null,
      music: files.music,
      coverFileId: cover?.id ?? null,
      previewFileId: preview?.id ?? null,
      rawParam: param,
    });
    const row = getTemplateById(db, id);
    if (!row) throw new Error(`template ${id} vanished after insert`);
    return success(toApiTemplate(row, config, getTemplateMusicPaths(db, row.id)));
  });

  // VN counts this once per user after an export. The store has no
  // users, and the Use report below already counts, so it only succeeds.
  app.post('/template/:id/apply', async () => success());
};

export const publicTemplateRoutes: FastifyPluginAsync<StoreContext> = async (app, { db, config }) => {
  // VN's template detail: a Workflow template also carries its project,
  // whose config is the workflow's inputs definition.
  const detail = (row: TemplateRow) => {
    const template = toApiTemplate(row, config, getTemplateMusicPaths(db, row.id));
    return success(row.creation_type === CREATION_TYPE.WORKFLOW ? { ...template, project: workflowProject(row, config) } : template);
  };

  app.get<{ Params: { id: string } }>('/template/:id', async (request) => {
    const id = parseId(request.params.id);
    if (id === undefined) return failure(CODE.PARAMS_INVALID, 'invalid id');
    const row = getListedTemplateById(db, id);
    return row ? detail(row) : TEMPLATE_NOT_FOUND;
  });

  // Sent when Use is tapped, in VN or on the store's website; each call
  // counts, as in VN. Unknown ids succeed and count nothing.
  app.post<{ Params: { id: string } }>('/template/apply/:id', async (request) => {
    const id = parseId(request.params.id);
    if (id === undefined) return failure(CODE.PARAMS_INVALID, 'invalid id');
    incrementApplyNum(db, id);
    return success();
  });

  // Scanning a template QR code looks the template up by uuid.
  app.get<{ Params: { uniqueId: string } }>('/template/unique_id/:uniqueId', async (request) => {
    const row = getListedTemplateByUuid(db, request.params.uniqueId);
    return row ? detail(row) : TEMPLATE_NOT_FOUND;
  });
};
