import { readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { isFileName } from "./file-urls.js";

function missing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === "ENOENT";
}

// Called inside the claim transaction. Publishers rename manifest.json
// under the same SQLite write lock, so a changed snapshot cancels the claim.
export function snapshotSignature(root: string): string {
  try {
    return readFileSync(path.join(root, "manifest.json"), "utf8");
  } catch (error) {
    if (missing(error)) return "";
    throw error;
  }
}

function collect(value: unknown, names: Set<string>): void {
  if (typeof value === "string") {
    try {
      const name = decodeURIComponent(
        new URL(value, "http://snapshot.invalid").pathname.split("/").pop() ??
          "",
      );
      if (isFileName(name)) names.add(name);
    } catch {
      /* Non-URL content carries no stored file path. */
    }
  } else if (Array.isArray(value)) {
    for (const item of value) collect(item, names);
  } else if (value && typeof value === "object") {
    for (const item of Object.values(value)) collect(item, names);
  }
}

type Manifest = {
  version: string;
  encoding?: string;
  pages: Record<string, { file: string }>;
};

// Older retained versions can still be requested by clients. Inspect their
// JSON resources too, including legacy manifests without a media inventory.
// A corrupt/missing published artifact fails closed: no GC on that sweep.
export async function snapshotFileReferences(
  root: string,
): Promise<{ signature: string; paths: Set<string> }> {
  const signature = snapshotSignature(root);
  const current: Manifest | undefined = signature
    ? JSON.parse(signature)
    : undefined;
  let folders;
  try {
    folders = await readdir(root, { withFileTypes: true });
  } catch (error) {
    if (missing(error) && !current) return { signature, paths: new Set() };
    throw error;
  }
  const versions = new Set(
    folders
      .filter((entry) => entry.isDirectory() && /^\d+-\d+$/.test(entry.name))
      .map((entry) => entry.name),
  );
  if (current) {
    if (!/^\d+-\d+$/.test(current.version))
      throw new Error("Invalid published snapshot version");
    versions.add(current.version);
  }
  const paths = new Set<string>();
  for (const version of versions) {
    let manifest: Manifest;
    try {
      manifest = JSON.parse(
        await readFile(path.join(root, version, "manifest.json"), "utf8"),
      );
    } catch (error) {
      // An unfinished build has no manifest and cannot be served.
      if (missing(error) && version !== current?.version) continue;
      throw error;
    }
    if (manifest.version !== version)
      throw new Error("Snapshot version does not match its directory");
    if (!manifest.pages || typeof manifest.pages !== "object")
      throw new Error("Invalid snapshot pages");
    const pages =
      version === current?.version
        ? { ...manifest.pages, ...current.pages }
        : manifest.pages;
    const files = new Set(Object.values(pages).map((page) => page.file));
    for (const file of files) {
      if (!isFileName(file) || file === "." || file === "..")
        throw new Error("Invalid snapshot artifact name");
      const compressed = manifest.encoding === "gzip";
      const bytes = await readFile(
        path.join(root, version, `${file}.json${compressed ? ".gz" : ""}`),
      );
      collect(
        JSON.parse((compressed ? gunzipSync(bytes) : bytes).toString("utf8")),
        paths,
      );
    }
  }
  return { signature, paths };
}
