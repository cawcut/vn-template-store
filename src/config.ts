import path from 'node:path';
import { isSupportedLocale, marketPrefix, showcaseLocales, type Locale } from './showcase-locales.js';

export interface Config {
  showcase?: {
    usesTtlMs?: number;
    publishDebounceMs?: number;
    revalidateMs?: number;
    sitemapTtlMs?: number;
    cacheTtlMs: number;
    cacheCapacity: number;
    versions: number;
    ageMs: number;
    bytes: number;
  };
  port: number;
  // Origin (and optional path prefix) the store is reached at; file URLs and
  // QR codes are built from it.
  publicUrl: string;
  publicUrlDefaulted: boolean;
  // Optional shared storefront URL, including the market prefix.
  showcasePublicUrl?: string;
  // Google Tag Manager container loaded on storefront pages.
  gtmContainerId?: string;
  gaMeasurementId?: string;
  adminGateway?: { url: string; origin: string; prefix: string; token: string };
  dataDir: string;
  maxUploadBytes: number;
  // Bootstrap only: written to the database on first start when no Store key
  // exists yet, ignored afterwards (the admin page owns it).
  storeKey: string;
  storeName: string;
  // Bootstrap only: the storefront language is recorded in SQLite.
  siteLanguage: Locale;
  // The one admin account, created on first start when both are set.
  adminEmail: string;
  adminPassword: string;
  // Signs admin sessions. Better Auth refuses to start without it when
  // NODE_ENV=production.
  authSecret: string | undefined;
  // Trust X-Forwarded-For from a reverse proxy in front of the store, so
  // sign-in rate limits apply per visitor rather than per proxy.
  trustProxy: boolean;
  // Sign-in rate limiting; only tests turn it off.
  authRateLimit: boolean;
  // Requests per minute one client address may make with API tokens.
  apiRateLimit: number;
  // Serve Swagger UI at /api-docs (the OpenAPI document is always served).
  apiDocsUi: boolean;
  // Uploaded files go to this bucket when set, to DATA_DIR otherwise.
  s3: S3Config | undefined;
  // What file URLs start with: S3_PUBLIC_BASE_URL (a CDN or public bucket)
  // when files are served from there, `${publicUrl}/files` otherwise.
  fileBaseUrl: string;
  // VN's template API (up to /vnflow/api/v1), where Workflow
  // templates are imported from by their CawCut QR code.
  vnImportApiUrl: string;
}

// VN's public template API, which CawCut's template QR codes point at.
export const DEFAULT_VN_IMPORT_API_URL = 'https://api2.vlognow.me/vnflow/api/v1';

export interface S3Config {
  bucket: string;
  region: string;
  // The S3 API the store calls; undefined for AWS's own.
  endpoint: string | undefined;
  // The S3 API in URLs handed to the app and browsers, when phones reach the
  // storage at another address than the store does.
  publicEndpoint: string | undefined;
  // Path-style addressing (bucket in the path), which MinIO and NAS S3
  // services need; on whenever an endpoint is set.
  forcePathStyle: boolean;
  // Unset: the AWS SDK finds credentials itself (an EC2 instance role).
  accessKeyId: string | undefined;
  secretAccessKey: string | undefined;
  // A CDN or public-read bucket address files are downloaded from.
  publicBaseUrl: string | undefined;
  // Uploads and downloads go through the store instead of straight to S3.
  proxy: boolean;
}

// VNT files are normally under 500 MB.
const DEFAULT_MAX_UPLOAD_MB = 500;
const DEFAULT_API_RATE_LIMIT = 300;

function setting(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function httpUrl(name: string, value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be an http(s) URL, got "${value}"`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error(`${name} must be an http(s) URL, got "${value}"`);
  return value.replace(/\/+$/, '');
}

// S3 settings, read on every start. S3_BUCKET turns S3 on.
function loadS3Config(env: Record<string, string | undefined>): S3Config | undefined {
  const bucket = setting(env.S3_BUCKET);
  if (!bucket) return undefined;
  const endpoint = httpUrl('S3_ENDPOINT', setting(env.S3_ENDPOINT));
  const region = setting(env.S3_REGION) ?? (endpoint ? 'us-east-1' : undefined);
  if (!region) throw new Error('S3_REGION is required for AWS S3: the region the bucket is in, such as us-west-2');
  const accessKeyId = setting(env.S3_ACCESS_KEY_ID);
  const secretAccessKey = setting(env.S3_SECRET_ACCESS_KEY);
  if (!accessKeyId !== !secretAccessKey) {
    throw new Error('Set both S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY, or neither to use the instance role');
  }
  return {
    bucket,
    region,
    endpoint,
    publicEndpoint: httpUrl('S3_PUBLIC_ENDPOINT', setting(env.S3_PUBLIC_ENDPOINT)),
    forcePathStyle: endpoint !== undefined,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl: httpUrl('S3_PUBLIC_BASE_URL', setting(env.S3_PUBLIC_BASE_URL)),
    proxy: env.S3_PROXY === 'true',
  };
}

export function loadConfig(env: Record<string, string | undefined>): Config {
  const positive = (key: string, fallback: number) => {
    const value = Number(setting(env[key]) ?? fallback);
    if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`${key} must be a positive integer`);
    return value;
  };
  const showcase = {
    usesTtlMs: positive('SHOWCASE_USES_TTL_MS', 300_000),
    publishDebounceMs: positive('SHOWCASE_PUBLISH_DEBOUNCE_MS', 1000),
    revalidateMs: positive('SHOWCASE_REVALIDATE_MS', 3_600_000),
    sitemapTtlMs: positive('SHOWCASE_SITEMAP_TTL_MS', 21_600_000),
    cacheTtlMs: positive('SHOWCASE_SEARCH_TTL_MS', 300_000),
    cacheCapacity: positive('SHOWCASE_SEARCH_CAPACITY', 200),
    versions: positive('SHOWCASE_RETAIN_VERSIONS', 2),
    ageMs: positive('SHOWCASE_RETAIN_AGE_MS', 7 * 24 * 60 * 60 * 1000),
    bytes: positive('SHOWCASE_RETAIN_BYTES', 512 * 1024 * 1024),
  };
  const port = Number(setting(env.PORT) ?? 3000);
  const maxUploadMb = Number(setting(env.MAX_UPLOAD_MB) ?? DEFAULT_MAX_UPLOAD_MB);
  const publicUrl = setting(env.PUBLIC_URL);
  const showcasePublicUrl = httpUrl('SHOWCASE_PUBLIC_URL', setting(env.SHOWCASE_PUBLIC_URL));
  const gaMeasurementId = setting(env.GA_MEASUREMENT_ID) ?? 'G-JE0F3EG7EJ';
  if (gaMeasurementId && gaMeasurementId !== 'disabled' && !/^G-[A-Z0-9]{1,60}$/.test(gaMeasurementId)) {
    throw new Error('GA_MEASUREMENT_ID must be a GA4 measurement ID (G-...) or disabled');
  }
  const gtmContainerId = setting(env.GTM_CONTAINER_ID);
  if (gtmContainerId && gtmContainerId !== 'disabled' && !/^GTM-[A-Z0-9]{1,60}$/.test(gtmContainerId)) {
    throw new Error('GTM_CONTAINER_ID must be a GTM container ID (GTM-...) or disabled');
  }
  const adminPublicUrl = httpUrl('ADMIN_PUBLIC_URL', setting(env.ADMIN_PUBLIC_URL));
  let adminGateway: Config['adminGateway'];
  if (adminPublicUrl) {
    const url = new URL(adminPublicUrl);
    const token = setting(env.ADMIN_ORIGIN_TOKEN);
    const prefix = url.pathname === '/' ? '' : marketPrefix(url.pathname);
    if (url.protocol !== 'https:' || (url.pathname !== '/' && prefix !== url.pathname) ||
        url.username || url.password || url.search || url.hash) {
      throw new Error('ADMIN_PUBLIC_URL must be an HTTPS origin, optionally followed by /jp, /kr, /in or /cn');
    }
    if (!token || !/^[A-Za-z0-9]{32,}$/.test(token)) {
      throw new Error('ADMIN_ORIGIN_TOKEN must contain at least 32 alphanumeric characters when ADMIN_PUBLIC_URL is set');
    }
    adminGateway = { url: url.origin + prefix, origin: url.origin, prefix, token };
  }
  if (showcasePublicUrl) {
    const url = new URL(showcasePublicUrl);
    if ((url.pathname !== '/' && marketPrefix(url.pathname) !== url.pathname) ||
        url.username || url.password || url.search || url.hash) {
      throw new Error('SHOWCASE_PUBLIC_URL must be an origin, optionally followed by /jp, /kr, /in or /cn');
    }
  }
  if (!Number.isInteger(port) || port <= 0) throw new Error(`PORT must be a positive integer, got "${env.PORT}"`);
  if (!Number.isFinite(maxUploadMb) || maxUploadMb <= 0) {
    throw new Error(`MAX_UPLOAD_MB must be a positive number, got "${env.MAX_UPLOAD_MB}"`);
  }
  const apiRateLimit = Number(setting(env.API_RATE_LIMIT) ?? DEFAULT_API_RATE_LIMIT);
  if (!Number.isInteger(apiRateLimit) || apiRateLimit <= 0) {
    throw new Error(`API_RATE_LIMIT must be a positive integer, got "${env.API_RATE_LIMIT}"`);
  }
  const authSecret = setting(env.AUTH_SECRET);
  if (!authSecret && env.NODE_ENV === 'production') {
    throw new Error('AUTH_SECRET is required; generate one with: openssl rand -base64 32');
  }
  const siteLanguage = setting(env.SITE_LANGUAGE) ?? 'en';
  if (!isSupportedLocale(siteLanguage)) {
    throw new Error(`SITE_LANGUAGE must be one of: ${showcaseLocales.join(', ')}`);
  }
  const s3 = loadS3Config(env);
  const resolvedPublicUrl = (publicUrl ?? `http://localhost:${port}`).replace(/\/+$/, '');
  return {
    showcase,
    port,
    publicUrl: resolvedPublicUrl,
    publicUrlDefaulted: publicUrl === undefined,
    showcasePublicUrl,
    gtmContainerId: gtmContainerId === 'disabled' ? undefined : gtmContainerId,
    gaMeasurementId: gaMeasurementId === 'disabled' ? undefined : gaMeasurementId,
    adminGateway,
    dataDir: path.resolve(env.DATA_DIR || 'data'),
    maxUploadBytes: Math.floor(maxUploadMb * 1024 * 1024),
    storeKey: (env.STORE_KEY ?? '').trim(),
    storeName: (env.STORE_NAME ?? '').trim(),
    siteLanguage,
    adminEmail: (env.ADMIN_EMAIL ?? '').trim().toLowerCase(),
    adminPassword: env.ADMIN_PASSWORD ?? '',
    authSecret,
    trustProxy: env.TRUST_PROXY === 'true',
    authRateLimit: env.AUTH_RATE_LIMIT !== 'off',
    apiRateLimit,
    apiDocsUi: env.API_DOCS_UI === 'true',
    s3,
    fileBaseUrl: s3?.publicBaseUrl ?? `${resolvedPublicUrl}/files`,
    vnImportApiUrl: httpUrl('VN_IMPORT_API_URL', setting(env.VN_IMPORT_API_URL)) ?? DEFAULT_VN_IMPORT_API_URL,
  };
}
