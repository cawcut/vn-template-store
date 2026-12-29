import { spawn } from "node:child_process";
import { networkInterfaces } from "node:os";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const publicUrl = process.env.SHARE_PUBLIC_URL?.trim();
if (!publicUrl) {
  throw new Error("Set SHARE_PUBLIC_URL in .env before running dev:share-link.");
}
const shareBase = new URL(publicUrl);
if (
  shareBase.protocol !== "https:" ||
  shareBase.username ||
  shareBase.password ||
  shareBase.search ||
  shareBase.hash ||
  !["/", "/jp", "/jp/", "/kr", "/kr/", "/in", "/in/", "/cn", "/cn/"].includes(
    shareBase.pathname,
  )
) {
  throw new Error(
    "SHARE_PUBLIC_URL must be an HTTPS origin with an optional market prefix.",
  );
}
const fixedShareLink = process.env.SHARE_LINK_OVERRIDE?.trim() || "";
if (fixedShareLink) {
  const link = new URL(fixedShareLink);
  if (link.protocol !== "https:" || link.username || link.password)
    throw new Error(
      "SHARE_LINK_OVERRIDE must be a complete HTTPS URL without credentials.",
    );
}
let port = Number(process.env.SHARE_LINK_PORT || 0);
if (!Number.isInteger(port) || port < 0 || port > 65535)
  throw new Error("SHARE_LINK_PORT must be between 1 and 65535.");
const address =
  Object.values(networkInterfaces())
    .flat()
    .find((item) => item && item.family === "IPv4" && !item.internal)
    ?.address || "127.0.0.1";
const reservation = createServer();
await new Promise((resolve, reject) => {
  reservation.once("error", reject);
  reservation.listen(port, "0.0.0.0", resolve);
});
port = reservation.address().port;
await new Promise((resolve) => reservation.close(resolve));
const localOrigin = `http://${address}:${port}`;
let build;
let buildDirectory;
let app;
let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  if (build && build.exitCode === null) {
    const child = build;
    await new Promise((resolve) => {
      const timeout = setTimeout(() => child.kill("SIGKILL"), 5000);
      child.once("exit", () => {
        clearTimeout(timeout);
        resolve();
      });
      child.kill("SIGTERM");
    });
  }
  await app?.close();
  if (buildDirectory)
    await rm(buildDirectory, { recursive: true, force: true });
  process.exit(code);
}
process.once("SIGINT", () => void stop());
process.once("SIGTERM", () => void stop());
try {
  console.log(
    `Building the local preview with share links under ${shareBase.href}`,
  );
  const webDirectory = fileURLToPath(new URL("../web/", import.meta.url));
  const previewRoot = path.join(webDirectory, ".dev-share");
  await mkdir(previewRoot, { recursive: true });
  buildDirectory = await mkdtemp(path.join(previewRoot, "preview-"));
  const clientDirectory = path.join(buildDirectory, "client");
  const ssrDirectory = path.join(buildDirectory, "dist-ssr");
  async function runBuild(args) {
    await new Promise((resolve, reject) => {
      build = spawn(process.execPath, args, {
        cwd: webDirectory,
        stdio: "inherit",
        env: {
          ...process.env,
          DEV_SHARE_PUBLIC_URL: shareBase.href,
          DEV_SHARE_LINK_OVERRIDE: fixedShareLink,
        },
      });
      build.once("error", reject);
      build.once("exit", (code) =>
        code === 0 ? resolve() : reject(new Error("Frontend build failed.")),
      );
    });
    build = undefined;
  }
  await runBuild([
    path.join(webDirectory, "node_modules/typescript/bin/tsc"),
    "-b",
  ]);
  const vite = path.join(webDirectory, "node_modules/vite/bin/vite.js");
  await runBuild([vite, "build", "--outDir", clientDirectory, "--emptyOutDir"]);
  await runBuild([
    vite,
    "build",
    "--ssr",
    "src/entry-server.tsx",
    "--outDir",
    ssrDirectory,
    "--emptyOutDir",
  ]);
  const { buildServer } = await import("../src/server.ts");
  app = await buildServer({
    env: {
      ...process.env,
      PUBLIC_URL: localOrigin,
      SHOWCASE_PUBLIC_URL: localOrigin,
      ADMIN_PUBLIC_URL: "",
      ADMIN_ORIGIN_TOKEN: "",
      GA_MEASUREMENT_ID: "disabled",
      GTM_CONTAINER_ID: "disabled",
    },
    webDistDirectory: clientDirectory,
    logger: false,
    mediaOptimizationWorker: false,
  });
  await app.listen({ host: "0.0.0.0", port });
  console.log(
    `\nLocal preview: http://localhost:${port}\nPhone preview: ${localOrigin}\nShared template links: ${fixedShareLink || `${shareBase.href}template/<id>`}\n${fixedShareLink ? "Fixed online test template; local preview content is unchanged." : "Facebook reads the online template; matching template IDs must exist online."}\nCtrl+C stops the preview. Restart after frontend edits.\n`,
  );
} catch (error) {
  console.error(`Share preview failed: ${error.message}`);
  await stop(1);
}
