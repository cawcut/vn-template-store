import { escapeHtml } from "./showcase-paths.js";
import { createHash } from "node:crypto";
import type { Config } from "./config.js";

export function showcaseBuildHash(
  shell: string | Buffer,
  renderer: Buffer,
  config: Pick<Config, "publicUrl" | "fileBaseUrl" | "showcasePublicUrl">,
) {
  return createHash("sha256")
    .update(shell)
    .update(renderer)
    .update(
      JSON.stringify({
        publicUrl: config.publicUrl,
        fileBaseUrl: config.fileBaseUrl,
        showcasePublicUrl: config.showcasePublicUrl,
      }),
    )
    .digest("hex");
}

export function withAssetBase(shell: string, market = "") {
  const base = `<base href="${escapeHtml(market)}/">`;
  return /<base\b[^>]*>/i.test(shell)
    ? shell.replace(/<base\b[^>]*>/i, base)
    : shell.replace("<head>", "<head>" + base);
}

/** Preserve the bundled fallback when no custom identity is configured. */
export function withStoreIcon(shell: string, logo?: string) {
  if (!logo) return shell;
  const icon = `<link rel="icon" href="${escapeHtml(logo)}">`;
  const pattern = /<link\b(?=[^>]*\brel=["']icon["'])[^>]*>/gi;
  return pattern.test(shell)
    ? shell.replace(pattern, () => icon)
    : shell.replace("</head>", () => icon + "</head>");
}

/** Keep the initial document title in sync with the saved store identity. */
export function withStoreTitle(shell: string, name?: string) {
  if (!name?.trim()) return shell;
  return shell.replace(/<title>.*?<\/title>/s, () => `<title>${escapeHtml(name.trim())}</title>`);
}
