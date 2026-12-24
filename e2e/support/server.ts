import { chromium } from '@playwright/test';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { buildServer } from '../../src/server.js';
import { openDatabase } from '../../src/db.js';
import { insertFile, MEDIA_TYPE, UPLOAD_STATUS } from '../../src/media.js';
import { insertTemplate } from '../../src/templates.js';
import { insertCategory } from '../../src/categories.js';
import {
  apiPort,
  webURL,
  ownerEmail,
  ownerPassword,
  mediaIds,
  vnPort,
  workflowFixture,
} from './environment.js';

const directory = mkdtempSync(path.join(tmpdir(), 'vn-collection-e2e-'));
const filesDir = path.join(directory, 'files');
mkdirSync(filesDir, { recursive: true });

// Generate original test media. The suite does not depend on ignored samples
// or public network assets, and cannot touch the developer's data directory.
const browser = await chromium.launch();
let videoPath: string;
try {
  const context = await browser.newContext({
    viewport: { width: 360, height: 640 },
    recordVideo: {
      dir: path.join(directory, 'media'),
      size: { width: 360, height: 640 },
    },
  });
  const page = await context.newPage();
  await page.setContent(
    '<html><body style="margin:0;height:100vh;display:grid;place-items:center;color:white;font:36px sans-serif;background:linear-gradient(145deg,#244c61,#c98661)"><h1>Travel<br>Stories</h1></body></html>',
  );
  await page.screenshot({ path: path.join(filesDir, 'cover.png') });
  await page.setContent(
    '<html><body style="margin:0;height:100vh;display:grid;place-items:center;color:white;font:36px sans-serif;background:linear-gradient(145deg,#536445,#b0bca3)"><h1>Everyday<br>Moments</h1></body></html>',
  );
  await page.screenshot({ path: path.join(filesDir, 'banner.png') });
  await page.waitForTimeout(500); // Produce several frames in the synthetic video fixture.
  const video = page.video()!;
  await context.close();
  videoPath = await video.path();
} finally {
  await browser.close();
}
copyFileSync(videoPath!, path.join(filesDir, 'preview.webm'));
writeFileSync(path.join(filesDir, 'sample.vnt'), 'E2E fixture only');
// A stand-in for VN's template API and CDN, so Workflow imports never reach
// the real service.
const vnBase = `http://127.0.0.1:${vnPort}`;
const workflowInputs = JSON.stringify({
  inputs: [
    { data_type: 'Text', node_title: 'Story', port_id: 'port-1' },
    { data_type: 'Image', node_title: 'Photo', port_id: 'port-2' },
  ],
});
const vnFiles = new Map<string, Buffer>([
  ['/assets/cover.png', readFileSync(path.join(filesDir, 'cover.png'))],
  ['/assets/intro.png', readFileSync(path.join(filesDir, 'banner.png'))],
  ['/assets/inputs.json', Buffer.from(workflowInputs)],
]);
const vnTemplate = {
  uuid: workflowFixture.uuid,
  title: workflowFixture.title,
  description: 'Write a story and get a picture',
  creation_type: 7,
  version: 2,
  price: 5,
  payment_type: 'credit',
  pixel_width: 360,
  pixel_height: 640,
  background: `${vnBase}/assets/cover.png`,
  used_ai_kits: [{ vendor: 'ExampleVendor', app_id: 'story', model_id: 'example-model', model_name: 'Example Model', icon: '' }],
  workflow_param: {
    inputs: { text_count: 1, image_count: 1 },
    outputs: { image_count: 1 },
    public_workflow_id: workflowFixture.workflowId,
    intro_images: [`${vnBase}/assets/cover.png`, `${vnBase}/assets/intro.png`],
    intro_files: [`${vnBase}/assets/cover.png`, `${vnBase}/assets/intro.png`],
  },
  project: {
    configs: [{
      download_url: `${vnBase}/assets/inputs.json`,
      file_md5: createHash('md5').update(workflowInputs).digest('hex'),
      media_type: 10033,
      unique_id: 'config-1',
    }],
  },
};
const vnServer = createServer((request, response) => {
  const url = request.url ?? '';
  const detail = /^\/vnflow\/api\/v1\/public\/template\/unique_id\/([^/]+)$/.exec(url);
  if (detail) {
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify(decodeURIComponent(detail[1]) === workflowFixture.uuid
      ? { code: 1, msg: 'success', data: vnTemplate }
      : { code: 20004, msg: 'template not found' }));
    return;
  }
  const file = vnFiles.get(url);
  response.statusCode = file ? 200 : 404;
  response.end(file);
});
await new Promise<void>((resolve) => vnServer.listen(vnPort, '127.0.0.1', resolve));

const db = openDatabase(directory);
for (const [uniqueId, name, mediaType] of [
  [mediaIds.cover, 'cover.png', MEDIA_TYPE.COVER_IMG],
  [mediaIds.banner, 'banner.png', MEDIA_TYPE.COVER_IMG],
  ['33333333333333333333333333333333', 'preview.webm', MEDIA_TYPE.VIDEO],
  ['44444444444444444444444444444444', 'sample.vnt', MEDIA_TYPE.VNT],
] as const) {
  insertFile(db, {
    uniqueId,
    path: name,
    mediaType,
    size: readFileSync(path.join(filesDir, name)).length,
    md5: uniqueId,
    uploadStatus: UPLOAD_STATUS.SUCCESS,
    uploadToken: randomToken(),
  });
}
function randomToken() {
  return process.env.E2E_AUTH_SECRET!;
}
const category = insertCategory(db, {
  name: 'Travel',
  icon: '✈️',
  visible: true,
});
const lifestyle = insertCategory(db, {
  name: 'Lifestyle',
  icon: '☀️',
  visible: true,
});
for (let index = 1; index <= (process.env.E2E_CAPACITY === '1' ? 276 : 36); index++) {
  insertTemplate(db, {
    uuid: index.toString(16).padStart(32, '0'),
    title: `Journey ${String(index).padStart(2, '0')}`,
    description: 'A synthetic collection test template.',
    tags: [index > 36 ? 'capacity' : index <= 30 ? 'journey' : 'daily'],
    categoryId: index % 2 ? category : lifestyle,
    creationType: 3,
    duration: 2000,
    clips: 3,
    pixelWidth: 360,
    pixelHeight: 640,
    vntFileId: 4,
    aiZipFileId: null,
    music: [],
    coverFileId: index % 2 ? 1 : 2,
    previewFileId: 3,
    rawParam: {},
  });
}
const seedTemplates = db.prepare('SELECT * FROM template ORDER BY id').all() as Record<string, unknown>[];
db.close();
const app = await buildServer({
  mediaOptimizationWorker: false,
  env: {
    DATA_DIR: directory,
    PUBLIC_URL: webURL,
    STORE_NAME: 'Collection E2E Store',
    ADMIN_EMAIL: ownerEmail,
    ADMIN_PASSWORD: ownerPassword,
    AUTH_SECRET: process.env.E2E_AUTH_SECRET,
    AUTH_RATE_LIMIT: 'off',
    MAX_UPLOAD_MB: process.env.E2E_LOCAL_UPLOAD === '1' ? '100' : '2',
    VN_IMPORT_API_URL: `${vnBase}/vnflow/api/v1`,
  },
  logger: false,
});
const authDb = openDatabase(directory);
authDb.prepare('UPDATE user SET mustChangePassword = 0').run();
authDb.close();
// This route exists only in the disposable E2E server, never in production.
app.post('/__e2e/reset-templates', async (request, reply) => {
  if (request.headers['x-e2e-key'] !== process.env.E2E_AUTH_SECRET) return reply.code(403).send();
  const database = openDatabase(directory);
  try {
    let changed = false;
    database.transaction(() => {
      const ids = seedTemplates.map(row => row.id);
      const extras = database.prepare(`SELECT id FROM template WHERE id NOT IN (${ids.map(() => '?').join(',')})`).all(...ids) as {id:number}[];
      for (const row of extras) {
        database.prepare('DELETE FROM collection_template WHERE template_id=?').run(row.id);
        database.prepare('DELETE FROM template_intro_file WHERE template_id=?').run(row.id);
        database.prepare('DELETE FROM template WHERE id=?').run(row.id);
        changed = true;
      }
      for (const baseline of seedTemplates) {
        const current = database.prepare('SELECT * FROM template WHERE id=?').get(baseline.id) as Record<string,unknown> | undefined;
        if (JSON.stringify(current) === JSON.stringify(baseline)) continue;
        const keys = Object.keys(baseline);
        database.prepare(`INSERT OR REPLACE INTO template (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map(key => baseline[key]));
        changed = true;
      }
      if (changed) database.prepare('UPDATE showcase_revision SET version=version+1, removal=removal+1 WHERE id=1').run();
    })();
    return { restored: true };
  } finally { database.close(); }
});
await app.listen({ host: '127.0.0.1', port: apiPort });
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await app.close();
  vnServer.close();
  rmSync(directory, { recursive: true, force: true });
}
process.on('SIGTERM', () => {
  void close().then(() => process.exit(0));
});
process.on('SIGINT', () => {
  void close().then(() => process.exit(0));
});
console.log('Isolated collection E2E backend ready.');
