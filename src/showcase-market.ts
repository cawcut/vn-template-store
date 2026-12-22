import { isShowcasePath } from './showcase-routes.js';

// The shared host exposes storefront pages, their public resources and the
// usage counter. Management and VN upload routes stay on the store host.
export function rewriteMarketRequest(url: string, method: string, market: string): string {
  if (!market) return url;
  const pathname = url.split('?')[0];
  if (pathname !== market && !pathname.startsWith(market + '/')) return url;
  const inner = pathname.slice(market.length) || '/';
  const read = method === 'GET' || method === 'HEAD';
  const page = isShowcasePath(inner);
  const publicRead = page ||
    /^\/(?:api\/public|assets)\//.test(inner) ||
    /^\/(?:showcase-data|robots\.txt|sitemap\.xml)$/.test(inner);
  const use = method === 'POST' && /^\/vnflow\/api\/v1\/public\/template\/apply\/[0-9]+$/.test(inner);
  if (!(read && publicRead) && !use) return url;
  // Preserve encoded tag names on showcase pages. Resource requests cannot
  // use encoded separators, and neither kind may change the normalized path.
  if (new URL(pathname, 'http://store.local').pathname !== pathname ||
      (!page && /%2f|%5c|\\/i.test(inner))) return url;
  return inner + url.slice(pathname.length);
}
