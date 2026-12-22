import { readdir, stat, rm } from 'node:fs/promises';
import path from 'node:path';

async function directoryBytes(folder: string): Promise<number> {
  let total = 0;
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) total += await directoryBytes(file);
    else if (entry.isFile()) total += (await stat(file)).size;
  }
  return total;
}
/** Keep the published snapshot even when it alone exceeds the budget. */
export async function pruneSnapshots(root: string, current: string, limits: {
  versions: number; ageMs: number; bytes: number;
}, now = Date.now()) {
  const folders = (await readdir(root, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && /^\d+-\d+$/.test(entry.name))
    .map(entry => entry.name)
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  let bytes = await directoryBytes(path.join(root, current));
  let count = 1;
  for (const folder of folders) {
    if (folder === current) continue;
    const size = await directoryBytes(path.join(root, folder));
    if (count >= limits.versions || now - Number(folder.split('-')[1]) > limits.ageMs || bytes + size > limits.bytes) {
      await rm(path.join(root, folder), { recursive: true, force: true });
    } else { bytes += size; count++; }
  }
  return { bytes, count, exceedsBudget: bytes > limits.bytes };
}
