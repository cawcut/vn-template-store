import { test, expect } from '../support/fixtures.js';
import { apiURL } from '../support/environment.js';
import { writeFileSync, mkdirSync } from 'node:fs';
const root = 'test-results/screenshots';

test('ten published pages keep DOM, media and heap bounded during previews', async ({ page, data }) => {
  test.skip(process.env.E2E_CAPACITY !== '1', 'Opt in to the isolated 276-template capacity fixture.');
  test.setTimeout(120_000);
  void data;
  const session = await page.context().newCDPSession(page);
  await session.send('Performance.enable');
  const records: unknown[] = [];
  let initialHeap = 0;
  for (let number = 1; number <= 10; number++) {
    if (number === 1) await page.goto(apiURL + '/tag/capacity');
    else await page.getByRole('link', {name:'Next page', exact:true}).click();
    await expect(page.locator('.showcase-card')).toHaveCount(24);
    await page.locator('.showcase-card a').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', {name:'Close template details', exact:true}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('video')).toHaveCount(0);
    await session.send('HeapProfiler.collectGarbage');
    const metrics = await session.send('Performance.getMetrics');
    const heap = metrics.metrics.find(value => value.name === 'JSHeapUsedSize')!.value;
    if (number === 1) initialHeap = heap;
    const counters = await session.send('Memory.getDOMCounters');
    records.push({page:number, heap, ...counters});
    expect(counters.nodes).toBeLessThan(10_000);
    expect(heap - initialHeap).toBeLessThan(32 * 1024 * 1024);
  }
  mkdirSync(root, {recursive:true});
  writeFileSync(root + '/dec14-ten-pages.json', JSON.stringify(records, null, 2));
});

test('published content and search remain usable with a constrained mobile connection', async ({ page }) => {
  test.skip(process.env.E2E_CAPACITY !== '1', 'Opt in to the capacity and network measurement run.');
  test.setTimeout(120_000);
  await page.setViewportSize({width:390,height:844});
  const session = await page.context().newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.setCacheDisabled', {cacheDisabled:true});
  await session.send('Network.emulateNetworkConditions', {offline:false,latency:500,downloadThroughput:64*1024,uploadThroughput:32*1024,connectionType:'cellular2g'});
  await page.addInitScript(`window.__showcasePerf = {lcp:0,cls:0}; new PerformanceObserver(list => {for (const entry of list.getEntries()) window.__showcasePerf.lcp=entry.startTime}).observe({type:'largest-contentful-paint',buffered:true}); new PerformanceObserver(list => {for (const entry of list.getEntries()) if(!entry.hadRecentInput) window.__showcasePerf.cls+=entry.value}).observe({type:'layout-shift',buffered:true});`);
  await page.goto(apiURL + '/tag/capacity', {waitUntil:'commit', timeout:60_000});
  await expect(page.getByRole('heading', {name:'capacity',exact:true})).toBeVisible();
  await page.waitForLoadState('domcontentloaded', {timeout:90_000});
  await expect(page.getByRole('searchbox')).toBeVisible();
  await page.getByRole('searchbox').fill('no-match-capacity-fixture');
  await page.getByRole('searchbox').press('Enter');
  await expect(page.getByText('No Matching Templates', {exact:true})).toBeVisible({timeout:30_000});
  await page.getByRole('button', {name:'Clear Filters',exact:true}).click();
  await expect(page.locator('.showcase-card').first()).toBeVisible();
  const metrics = await page.evaluate('({...window.__showcasePerf,navigation:performance.getEntriesByType("navigation")[0].toJSON()})');
  writeFileSync(root + '/dec14-mobile-network.json', JSON.stringify(metrics,null,2));
});
