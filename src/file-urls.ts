// The addresses file URLs are built from: the store itself, and where files
// are downloaded from (`${publicUrl}/files`, or a CDN in front of S3).
// Config has both.
export interface SiteUrls {
  publicUrl: string;
  fileBaseUrl: string;
}

const FILE_NAME = /^[A-Za-z0-9_.-]+$/;

// Whether name looks like a stored file's name (a bare name, no path).
export function isFileName(name: string): boolean {
  return FILE_NAME.test(name);
}

// The URL of a stored file; '' for none. Only the name is kept in the
// database, so changing where files are served from needs no migration.
export function fileUrl(urls: SiteUrls, name: string | null): string {
  return name ? `${urls.fileBaseUrl}/${name}` : '';
}

// The file name of a URL this store handed out as a file_key, or undefined
// for any other URL. URLs under /files are accepted too when files come
// from a CDN, so links handed out before it was set up still work.
export function storeFileName(urls: SiteUrls, url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  for (const base of new Set([urls.fileBaseUrl, `${urls.publicUrl}/files`])) {
    const prefix = `${base}/`;
    if (!url.startsWith(prefix)) continue;
    const name = url.slice(prefix.length);
    return isFileName(name) ? name : undefined;
  }
  return undefined;
}
