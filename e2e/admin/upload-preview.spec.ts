import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { test, expect } from "../support/fixtures.js";
import {
  editCollection,
  imageFile,
  setImageFiles,
} from "../support/actions.js";

async function unusedPort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = (server.address() as { port: number }).port;
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}

function dependencyCache(source: string) {
  const url = source.match(/from "([^"\n]*\/deps\/react\.js[^"\n]*)"/)?.[1];
  expect(url, "The browser must load the optimized React module").toBeTruthy();
  return url!.split("/deps/")[0];
}

test("newly uploaded template images preview repeatedly and after replacement without hook errors", async ({
  adminPage: page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/admin/templates");
  await page.getByRole("button", { name: "Add Template", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Add Template", exact: true });
  const cover = panel.locator(".template-file-field").nth(1);
  for (const name of ["first.png", "replacement.png"]) {
    await cover
      .locator("input[type=file]")
      .setInputFiles(await imageFile(page, name));
    await expect(cover.locator(".uploaded-file-upload-mask")).toHaveCount(0);
    for (let attempt = 0; attempt < 2; attempt++) {
      await cover
        .getByRole("button", { name: "Preview Cover image", exact: true })
        .click();
      await expect(page.locator(".yarl__root")).toBeVisible();
      await expect(page.locator(".yarl__slide_image")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator(".yarl__root")).toHaveCount(0);
      await expect(panel).toBeVisible();
    }
  }
  expect(errors).toEqual([]);
  await panel.getByRole("button", { name: "Cancel", exact: true }).click();
});

test("starting a concurrent Vite server cannot corrupt the existing page lazy image preview", async ({
  adminPage: page,
  data,
}) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/admin/collections");
  const panel = await editCollection(page, data.travel.name);
  const field = panel.getByRole("group", { name: "Banner Image", exact: true });
  await setImageFiles(field, await imageFile(page, "pending-preview.png"));
  // Keep ReactDOM and the app mounted before a second optimizer starts. The
  // lightbox stays lazy until after that optimizer has finished warming up.
  const before = await (await page.request.get("/src/main.tsx")).text();
  const port = await unusedPort();
  const child = spawn(process.execPath, ["e2e/support/frontend.mjs"], {
    env: { ...process.env, E2E_WEB_PORT: String(port) },
    stdio: "ignore",
  });
  const other = await page.context().newPage();
  try {
    const base = `http://127.0.0.1:${port}`;
    await expect
      .poll(
        async () => {
          try {
            return (await page.request.get(`${base}/src/main.tsx`)).ok();
          } catch {
            return false;
          }
        },
        { timeout: 20_000 },
      )
      .toBe(true);
    await other.goto(`${base}/admin/collections`);
    await expect(
      other.getByRole("heading", { name: "Collections", exact: true }),
    ).toBeVisible();
    const sibling = await (
      await other.request.get(`${base}/src/main.tsx`)
    ).text();
    expect(dependencyCache(before)).not.toBe(dependencyCache(sibling));
    const after = await (await page.request.get("/src/main.tsx")).text();
    expect(dependencyCache(after)).toBe(dependencyCache(before));
    await field
      .getByRole("button", { name: "Preview Banner Image", exact: true })
      .click();
    await expect(page.locator(".yarl__root")).toBeVisible();
    await expect(page.locator(".yarl__slide_image")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".yarl__root")).toHaveCount(0);
    await expect(
      panel.getByRole("textbox", { name: "Name", exact: true }),
    ).toHaveValue(data.travel.name);
    expect(errors).toEqual([]);
    await panel.getByRole("button", { name: "Cancel", exact: true }).click();
  } finally {
    await other.close();
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await once(child, "exit");
    }
  }
});
