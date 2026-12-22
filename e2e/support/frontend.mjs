import { resolve } from "node:path";
import { createServer } from "../../web/node_modules/vite/dist/node/index.js";
const backend = `http://127.0.0.1:${process.env.E2E_API_PORT ?? 3417}`;
const server = await createServer({
  configFile: resolve("web/vite.config.ts"),
  root: resolve("web"),
  // Each test server owns its optimizer output, including concurrent runs.
  cacheDir: resolve(
    "web/node_modules/.vite",
    `e2e-${process.env.E2E_WEB_PORT ?? 8917}`,
  ),
  server: {
    host: "127.0.0.1",
    port: Number(process.env.E2E_WEB_PORT ?? 8917),
    strictPort: true,
    proxy: Object.fromEntries(
      [
        "/api",
        "/files",
        "/vnflow",
        "/upload",
        "/healthz",
        "/showcase-data",
      ].map((prefix) => [prefix, backend]),
    ),
  },
});
await server.listen();
process.on("SIGTERM", () => {
  void server.close().then(() => process.exit(0));
});
process.on("SIGINT", () => {
  void server.close().then(() => process.exit(0));
});
