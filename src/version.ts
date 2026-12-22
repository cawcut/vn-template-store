import { readFileSync } from 'node:fs';

export interface BuildInfo {
  version: string;
  commit: string | null;
}

// package.json sits one level above both src/ (tsx) and dist/ (built).
const packageVersion = (
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
).version;

// Release images set APP_VERSION (e.g. 0.2.0-rc.1) and APP_COMMIT at build
// time (see Dockerfile); a source build or `npm run dev`
// falls back to the package.json version and reports no commit.
export function buildInfo(env: Record<string, string | undefined>): BuildInfo {
  return {
    version: env.APP_VERSION?.trim() || packageVersion,
    commit: env.APP_COMMIT?.trim() || null,
  };
}
