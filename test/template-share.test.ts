import test from 'node:test';
import assert from 'node:assert/strict';
import { platformShareUrl, templateShareUrl, shareNetworks } from '../web/src/utils/templateShare.js';
import type { TemplateDetail } from '../web/src/api/showcase.js';
const detail = { id: 126, title: 'Travel & memories', showcase_url: 'https://store.example.test/jp/' } as TemplateDetail;

test('public share links preserve only explicit market and locale prefixes', () => {
  for (const [pathname, expected] of [
    ['/template/slug/126', '/template/126'],
    ['/zh-CN/template/slug/126', '/zh-CN/template/126'],
    ['/jp/ja/template/slug/126', '/jp/ja/template/126'],
    ['/jp/template/slug/126', '/jp/template/126'],
  ]) assert.equal(templateShareUrl(detail, { pathname, origin: 'https://store.test' }), 'https://store.test' + expected);
});

test('Admin preview shares the configured public domain and market', () => {
  assert.equal(templateShareUrl(detail, { pathname: '/admin/templates/126', origin: 'https://admin.test' }, true), 'https://store.example.test/jp/template/126');
});

test('platform links encode the exact selected template title and short link', () => {
  const short = 'https://store.test/zh-CN/template/126';
  for (const network of shareNetworks) {
    if (network.service === 'email') continue;
    const url = new URL(platformShareUrl(network.service, short, detail.title));
    assert.equal(url.origin, 'https://www.addtoany.com');
    assert.equal(url.pathname, '/add_to/' + network.service);
    assert.equal(url.searchParams.get('linkurl'), short);
    assert.equal(url.searchParams.get('linkname'), detail.title);
  }
});


test('email sharing opens a native draft with an encoded subject and body', () => {
  const short = 'https://store.test/zh-CN/template/126';
  const title = 'Travel & memories #1';
  const url = new URL(platformShareUrl('email', short, title));
  assert.equal(url.protocol, 'mailto:');
  assert.equal(url.searchParams.get('subject'), title);
  assert.equal(url.searchParams.get('body'), title + '\r\n' + short);
});
