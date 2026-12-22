import { test, expect } from '../support/fixtures.js';

for (const width of [1440, 390]) test(`overlay scrollbar covers content and supports drag and keyboard at ${width}`, async ({page}) => {
  await page.setViewportSize({width,height:900});
  await page.goto('/tag/journey');
  const scroll = page.locator('.showcase-scroll');
  const thumb = page.getByRole('scrollbar',{name:'Page Scroll',exact:true});
  await expect(thumb).toBeVisible();
  const probe = await page.evaluate(() => {
    const node=document.createElement('div');node.style.cssText='position:fixed;left:-5000px;top:0;width:100px;height:100px;overflow:scroll;scrollbar-gutter:stable;scrollbar-width:auto';
    node.innerHTML='<div style="height:1000px"></div>';document.body.append(node);
    const reserved=node.offsetWidth-node.clientWidth;node.remove();return reserved;
  });
  expect(probe).toBeGreaterThan(0);
  // A system requiring a permanent gutter still cannot reserve space for our hidden native bar.
  await scroll.evaluate(node=>node.style.setProperty('scrollbar-gutter','stable','important'));
  await expect(scroll).toHaveCSS('scrollbar-width','none');
  const geometry=await scroll.evaluate(node=>({box:node.getBoundingClientRect().width,client:node.clientWidth,frame:node.parentElement!.getBoundingClientRect().width}));
  expect(Math.abs(geometry.box-geometry.client)).toBeLessThan(1);
  expect(Math.abs(geometry.frame-geometry.client)).toBeLessThan(1);
  await expect(page.locator('.showcase-scroll-frame > .overlay-scroll-track')).toHaveCSS('position','absolute');
  await expect(page.locator('.showcase-scroll-frame > .overlay-scroll-track')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  const box=(await thumb.boundingBox())!;
  await page.mouse.move(box.x+box.width/2,box.y+Math.min(10,box.height/2));await page.mouse.down();
  await page.mouse.move(box.x+box.width/2,box.y+140,{steps:8});await page.mouse.up();
  await expect.poll(()=>scroll.evaluate(node=>node.scrollTop)).toBeGreaterThan(100);
  await thumb.focus();await page.keyboard.press('Home');await expect.poll(()=>scroll.evaluate(node=>node.scrollTop)).toBe(0);
  await page.keyboard.press('PageDown');await expect.poll(()=>scroll.evaluate(node=>node.scrollTop)).toBeGreaterThan(100);
  await page.keyboard.press('End');
  await expect.poll(()=>scroll.evaluate(node=>Math.abs(node.scrollHeight-node.clientHeight-node.scrollTop))).toBeLessThan(2);
  await expect.poll(async()=>Math.abs(Number(await thumb.getAttribute('aria-valuenow'))-await scroll.evaluate(node=>node.scrollTop))).toBeLessThan(2);
  await expect.poll(async()=>{const thumbBox=(await thumb.boundingBox())!;const frameBox=(await page.locator('.showcase-scroll-frame').boundingBox())!;return Math.abs(thumbBox.y+thumbBox.height-frameBox.y-frameBox.height+2);}).toBeLessThan(2);
  await expect(page.locator('.showcase-card').last()).toBeInViewport();
  await page.screenshot({path:`test-results/screenshots/overlay-scroll/page-${width}.png`});
  await page.keyboard.press('Home');
  await page.locator('.showcase-card a').first().click();await expect(page.getByRole('dialog')).toBeVisible();
  const detail=page.locator('.showcase-detail');
  await expect(detail).toHaveCSS('scrollbar-width','none');
  const detailGeometry=await detail.evaluate(node=>({client:node.clientWidth,width:node.getBoundingClientRect().width}));
  expect(Math.abs(detailGeometry.client-detailGeometry.width)).toBeLessThan(1);
  await page.getByRole('button',{name:'Close template details',exact:true}).click();
  expect(await scroll.evaluate(node=>node.clientWidth)).toBe(geometry.client);
  expect(await page.evaluate(()=>document.documentElement.clientWidth===innerWidth)).toBe(true);
});
