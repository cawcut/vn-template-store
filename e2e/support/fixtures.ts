import { randomBytes } from 'node:crypto';
import {
  test as base,
  expect,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import { ownerEmail, ownerPassword, webURL, apiURL, mediaIds } from './environment.js';

export interface TestCollection {
  id: number;
  name: string;
  keyword: string;
  visible: boolean;
  featured: boolean;
  cover_file_id: string | null;
  banner_file_id: string | null;
}
interface CollectionData {
  travel: TestCollection;
  daily: TestCollection;
  hidden: TestCollection;
  empty: TestCollection;
  third: TestCollection;
  suffix: string;
  track: (id: number) => void;
  create: (values: Record<string, unknown>) => Promise<TestCollection>;
}
export async function login(page: Page) {
  const response = await page
    .context()
    .request.post('/api/auth/sign-in/email', {
      headers: { origin: webURL },
      data: { email: ownerEmail, password: ownerPassword },
    });
  expect(response.ok(), 'Authenticate disposable E2E owner').toBeTruthy();
}
export const test = base.extend<
  { data: CollectionData; adminPage: Page; isolateTemplates: void },
  { adminApi: APIRequestContext }
>({
  adminApi: [
    async ({ playwright }, use) => {
      const api = await playwright.request.newContext({
        baseURL: webURL,
        extraHTTPHeaders: { origin: webURL },
      });
      const response = await api.post('/api/auth/sign-in/email', {
        data: { email: ownerEmail, password: ownerPassword },
      });
      expect(response.ok()).toBeTruthy();
      await use(api);
      await api.dispose();
    },
    { scope: 'worker' },
  ],
  isolateTemplates: [async ({ adminApi }, use) => {
    const reset = async () => {
      const response = await adminApi.post(apiURL + '/__e2e/reset-templates', {
        headers: { 'x-e2e-key': process.env.E2E_AUTH_SECRET! },
      });
      expect(response.ok(), 'Restore isolated seed templates').toBeTruthy();
    };
    await reset();
    try { await use(); } finally { await reset(); }
  }, {auto:true}],
  data: async ({ adminApi }, use) => {
    const suffix = randomBytes(4).toString('hex');
    const ids: number[] = [];
    const create = async (values: Record<string, unknown>) => {
      const response = await adminApi.post('/api/admin/collections', {
        data: values,
      });
      expect(response.status()).toBe(201);
      const item = (await response.json()) as TestCollection;
      ids.push(item.id);
      return item;
    };
    const travel = await create({
      name: `Travel ${suffix}`,
      keyword: 'journey',
      description: 'Adventure stories and travel inspiration.',
      featured: true,
      cover_file_id: mediaIds.cover,
      banner_file_id: mediaIds.banner,
    });
    const daily = await create({
      name: `Daily ${suffix}`,
      keyword: 'daily',
      description: 'Everyday stories.',
      cover_file_id: mediaIds.banner,
    });
    const hidden = await create({
      name: `Hidden ${suffix}`,
      keyword: 'journey',
      visible: false,
    });
    const empty = await create({
      name: `Empty ${suffix}`,
      keyword: `empty-${suffix}`,
      featured: true,
    });
    const third = await create({
      name: `Third ${suffix}`,
      keyword: 'journey',
      cover_file_id: mediaIds.cover,
    });
    try {
      await use({
        travel,
        daily,
        hidden,
        empty,
        third,
        suffix,
        create,
        track: (id) => ids.push(id),
      });
    } finally {
      for (const id of ids)
        await adminApi.delete(`/api/admin/collections/${id}`);
      // Remove any banners pointing at this test's collections as well.
      const banners = await (await adminApi.get('/api/admin/banners')).json();
      for (const banner of banners.items)
        if (
          banner.target_type === 'collection' &&
          ids.includes(banner.target_id)
        )
          await adminApi.delete(`/api/admin/banners/${banner.id}`);
    }
  },
  adminPage: async ({ page, data }, use) => {
    void data;
    await login(page);
    await page.goto('/admin/collections');
    await expect(
      page.getByRole('heading', { name: 'Collections', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('grid', {name:'Collections',exact:true}).getByText(data.travel.name, {exact:true})).toBeVisible();
    await use(page);
  },
});
export { expect };
