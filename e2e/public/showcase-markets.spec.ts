import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { insertCategory } from '../../src/categories.js';
import { openDatabase } from '../../src/db.js';
import { buildServer } from '../../src/server.js';
import { marketPrefix } from '../../src/showcase-locales.js';
import { insertTemplate } from '../../src/templates.js';
import { test, expect } from '../support/fixtures.js';

test('a shared host keeps storefront content, routes and assets scoped to the market', async ({ page }) => {
  test.setTimeout(90_000);
  const temporary = mkdtempSync(path.join(tmpdir(), 'vn-market-e2e-'));
  const stores = new Map<string, Awaited<ReturnType<typeof buildServer>>>();
  const origins = new Map<string, string>();
  const gateway = createServer((incoming, outgoing) => {
    const url = incoming.url ?? '/';
    const origin = origins.get(marketPrefix(url.split('?')[0]));
    if (!origin) {
      outgoing.writeHead(404).end();
      return;
    }
    const upstream = request(origin + url, { method: incoming.method }, (response) => {
      outgoing.writeHead(response.statusCode ?? 502, response.headers);
      response.pipe(outgoing);
    });
    upstream.on('error', () => outgoing.writeHead(502).end());
    incoming.pipe(upstream);
  });
  await new Promise<void>((resolve) => gateway.listen(0, '127.0.0.1', resolve));
  const shared = `http://127.0.0.1:${(gateway.address() as AddressInfo).port}`;
  try {
    for (const [market, language, title] of [['', 'en', 'English Demo'], ['jp', 'ja', 'Japan Journey'], ['kr', 'ko', 'Korea Journey']]) {
      const dataDir = path.join(temporary, market || 'demo');
      const prefix = market ? '/' + market : '';
      const app = await buildServer({
        logger: false,
        env: {
          DATA_DIR: dataDir,
          PUBLIC_URL: `https://${market || 'demo'}.origin.test`,
          SHOWCASE_PUBLIC_URL: shared + prefix,
          SITE_LANGUAGE: language,
          STORE_NAME: title,
        },
      });
      stores.set(market, app);
      const db = openDatabase(dataDir);
      try {
        const categoryId = insertCategory(db, { name: 'Travel', icon: '', visible: true });
        insertTemplate(db, {
          uuid: '11111111111111111111111111111111',
          title,
          description: '',
          tags: [],
          categoryId,
          creationType: 3,
          duration: 2000,
          clips: 2,
          pixelWidth: 720,
          pixelHeight: 1280,
          vntFileId: null,
          aiZipFileId: null,
          coverFileId: null,
          previewFileId: null,
          music: [],
          rawParam: {},
        });
      } finally {
        db.close();
      }
      origins.set(prefix, await app.listen({ host: '127.0.0.1', port: 0 }));
    }

    await page.goto(shared + '/');
    await expect(page.locator('.showcase-card a').first()).toContainText('English Demo');
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', shared + '/');
    expect((await (await page.request.get(shared + '/sitemap.xml')).text())).toContain('<loc>' + shared + '/</loc>');

    const jp = stores.get('jp')!;
    const old = await jp.inject({ url: '/ja/templates?source=old' });
    expect(old.statusCode).toBe(302);
    expect(old.headers.location).toBe(shared + '/jp/ja/templates?source=old');
    const legacyHome = await page.request.get(shared + '/jp/ja/templates?source=old', { maxRedirects: 0 });
    expect(legacyHome.status()).toBe(301);
    expect(legacyHome.headers().location).toBe('/jp/ja/?source=old');
    expect((await jp.inject({ url: '/admin/settings' })).statusCode).toBe(200);
    expect((await page.request.get(shared + '/jp/admin/settings')).status()).toBe(404);
    expect((await page.request.post(shared + '/jp/api/auth/sign-in/email')).status()).toBe(404);
    expect((await page.request.get(shared + '/kr2/api/public/store')).status()).toBe(404);
    const marketRoot = await page.request.get(shared + '/jp/?source=home', { maxRedirects: 0 });
    expect(marketRoot.status()).toBe(200);
    expect(marketRoot.headers().location).toBeUndefined();
    expect((await page.request.get(shared + '/jp/ja/', { maxRedirects: 0 })).status()).toBe(200);
    expect((await page.request.get(shared + '/kr/ko/', { maxRedirects: 0 })).status()).toBe(200);
    const japanProfile = await page.request.get(shared + '/jp/api/public/store');
    const koreaProfile = await page.request.get(shared + '/kr/api/public/store');
    expect((await japanProfile.json()).store_name).toBe('Japan Journey');
    expect((await koreaProfile.json()).store_name).toBe('Korea Journey');
    const japanHome = await page.request.get(shared + '/jp/showcase-data', { params: { path: '/' } });
    expect((await japanHome.json()).list.items[0].title).toBe('Japan Journey');
    const sitemap = await (await page.request.get(shared + '/jp/sitemap.xml')).text();
    expect(sitemap).toContain('<loc>' + shared + '/jp/</loc>');
    expect(sitemap).not.toContain('<loc>' + shared + '/jp/ja/</loc>');

    const requests: string[] = [];
    page.on('request', (r) => {
      if (r.url().startsWith(shared)) requests.push(new URL(r.url()).pathname);
    });
    await page.goto(shared + '/jp/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
    await expect(page.locator('.showcase-card a').first()).toContainText('Japan Journey');
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', shared + '/jp/');
    await page.locator('.showcase-locale-pill button').click();
    await page.getByRole('option', { name: 'English', exact: true }).click();
    await expect(page).toHaveURL(shared + '/jp/en/');
    await expect(page.locator('.showcase-card a').first()).toContainText('Japan Journey');
    await page.locator('.showcase-locale-pill button').click();
    await page.getByRole('option', { name: '日本語', exact: true }).click();
    await expect(page).toHaveURL(shared + '/jp/');

    await page.goto(shared + '/kr/category/travel');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
    await expect(page.locator('.showcase-card a').first()).toContainText('Korea Journey');
    await page.locator('.showcase-card a').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page).toHaveURL(shared + '/kr/template/korea-journey/1');
    await expect(page.getByRole('dialog').locator('a[href^="VN:"]')).toHaveAttribute(
      'href', /&host=kr\.origin\.test$/
    );
    await expect(page.getByRole('dialog').locator('.showcase-locale')).toHaveCount(0);
    await page.locator('.showcase-close').click();
    await page.locator('.showcase-locale-pill button').click();
    await page.getByRole('option', { name: '日本語', exact: true }).click();
    await page.locator('.showcase-card a').first().click();
    await expect(page).toHaveURL(shared + '/kr/ja/template/korea-journey/1');
    await expect(page.getByRole('dialog')).toHaveAccessibleName('Korea Journey');
    await page.reload();
    await expect(page.getByRole('dialog')).toHaveAccessibleName('Korea Journey');
    await page.locator('.showcase-close').click();
    await page.locator('.showcase-locale-pill button').click();
    await page.getByRole('option', { name: /한국어/ }).click();
    await page.locator('.showcase-card a').first().click();
    await expect(page).toHaveURL(shared + '/kr/template/korea-journey/1');

    expect(requests.some((url) => url.startsWith('/jp/assets/'))).toBeTruthy();
    expect(requests.some((url) => url.startsWith('/kr/assets/'))).toBeTruthy();
    expect(requests.filter((url) => /^\/(assets\/|api\/|showcase-data)/.test(url))).toEqual([]);
  } finally {
    await Promise.all([...stores.values()].map((app) => app.close()));
    await new Promise<void>((resolve) => gateway.close(() => resolve()));
    rmSync(temporary, { recursive: true, force: true });
  }
});
