import { readFile } from "node:fs/promises";
import { preview } from "../../web/node_modules/vite/dist/node/index.js";
const backend = `http://127.0.0.1:${process.env.E2E_API_PORT ?? 3417}`;
const proxy = Object.fromEntries(
  ["/api", "/files", "/vnflow", "/upload", "/healthz", "/showcase-data"].map(
    (path) => [path, backend],
  ),
);
await preview({
  root: new URL("../../web", import.meta.url).pathname,
  configFile: false,
  plugins: [
    {
      name: "analytics-preview-config",
      configurePreviewServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (!req.headers.accept?.includes("text/html")) return next();
          const shell = await readFile(
            new URL("../../web/dist/index.html", import.meta.url),
            "utf8",
          );
          res.setHeader("Content-Type", "text/html");
          res.end(
            shell.replace(
              "<head>",
              '<head><script>window.__GA_MEASUREMENT_ID__="G-TEST123";</script>',
            ),
          );
        });
      },
    },
  ],
  preview: {
    host: "127.0.0.1",
    port: Number(process.env.E2E_WEB_PORT ?? 8917),
    strictPort: true,
    proxy,
  },
});
