import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, test } from 'node:test';
import { handleRequest } from '../src/index.mjs';
import { INDEXNOW_KEY } from '../src/indexnow-key.mjs';
import pdfRoutes from '../src/pdf-routes.json' with { type: 'json' };
import { PDF_ROUTE_REDIRECTS } from '../src/route-remediation.mjs';

const originalFetch = globalThis.fetch;
const env = {
  PDF_ORIGIN: 'https://pdf-processor-4mc.pages.dev',
  EDITORIAL_ORIGIN: 'https://dayfiles.pages.dev',
  ROUTER_MODE: 'production',
};

beforeEach(() => {
  globalThis.fetch = async (request) => new Response(`upstream:${new URL(request.url).origin}${new URL(request.url).pathname}`, {
    status: 200,
    headers: { 'content-type': 'text/plain', location: '/next/' },
  });
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('routes PDF app pages to the PDF Pages origin', async () => {
  const response = await handleRequest(new Request('https://dayfiles.com/merge-pdf/?a=1'), env);
  assert.equal(await response.text(), 'upstream:https://pdf-processor-4mc.pages.dev/merge-pdf/');
  assert.equal(response.headers.get('location'), 'https://dayfiles.com/next/');
});

test('routes thelast30days legal pages to the PDF Pages origin', async () => {
  for (const path of ['/thelast30days/privacy-policy/', '/thelast30days/terms-of-use/']) {
    const response = await handleRequest(new Request(`https://dayfiles.com${path}`), env);
    assert.equal(await response.text(), `upstream:https://pdf-processor-4mc.pages.dev${path}`);
  }
});

test('routes Simple Invoice Maker legal and support pages to the PDF Pages origin', async () => {
  for (const path of ['/simple-invoice-maker/privacy-policy/', '/simple-invoice-maker/terms/', '/simple-invoice-maker/support/']) {
    const response = await handleRequest(new Request(`https://dayfiles.com${path}`), env);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), `upstream:https://pdf-processor-4mc.pages.dev${path}`);
  }
});

test('routes articles and exact editorial inventory to editorial Pages', async () => {
  for (const path of ['/blog/fill-sign-merge-lock-pdf-packet/', '/editorial-policy/', '/images/']) {
    const response = await handleRequest(new Request(`https://dayfiles.com${path}`), env);
    assert.match(await response.text(), /^upstream:https:\/\/dayfiles\.pages\.dev/);
  }
});

test('routes Body Layers platform legal pages to the PDF Pages origin', async () => {
  for (const path of ['/human-anatomy-3d-body-layers/ios/privacy-policy/', '/human-anatomy-3d-body-layers/ios/terms-of-use/', '/human-anatomy-3d-body-layers/android/privacy-policy/', '/human-anatomy-3d-body-layers/android/terms-of-use/']) {
    const response = await handleRequest(new Request(`https://dayfiles.com${path}`), env);
    assert.match(await response.text(), /^upstream:https:\/\/pdf-processor-4mc\.pages\.dev/);
  }
});

test('consolidates redundant blog articles and retires unsupported stories', async () => {
  const redirect = await handleRequest(new Request('https://dayfiles.com/blog/merge-pdf-without-upload/'), env);
  assert.equal(redirect.status, 301);
  assert.equal(
    redirect.headers.get('location'),
    'https://dayfiles.com/guides/how-to-merge-pdf-files-without-uploading/',
  );

  const gone = await handleRequest(
    new Request('https://dayfiles.com/blog/story-remote-hr-private-onboarding-routine/'),
    env,
  );
  assert.equal(gone.status, 410);
  assert.match(await gone.text(), /did not meet the current Dayfiles evidence standard/);
});

test('consolidates thin comparison routes into the tested comparison hub', async () => {
  const response = await handleRequest(new Request('https://dayfiles.com/sejda-alternative/'), env);
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), 'https://dayfiles.com/best-private-pdf-tools/');
});

test('retargets former comparison URLs in one 301 on the apex and PDF host', async () => {
  const cases = [
    ['/pdf24-vs-ilovepdf/', '/alternatives/ilovepdf/'],
    ['/pdfgear-vs-ilovepdf/', '/compare/private-pdf-vs-pdfgear/'],
    ['/smallpdf-vs-pdf24/', '/alternatives/smallpdf/'],
  ];
  const knownRoutes = new Set(pdfRoutes.map((route) => (route === '/' ? '/' : route.replace(/\/+$/, ''))));

  for (const [source, destination] of cases) {
    const normalizedDestination = destination.replace(/\/+$/, '');
    assert.equal(PDF_ROUTE_REDIRECTS[normalizedDestination], undefined, destination);
    assert.equal(knownRoutes.has(normalizedDestination), true, destination);

    for (const host of ['https://dayfiles.com', 'https://pdf.dayfiles.com', 'https://www.dayfiles.com']) {
      const response = await handleRequest(new Request(`${host}${source}?ref=old`), env);
      assert.equal(response.status, 301, `${host}${source}`);
      assert.equal(response.headers.get('location'), `https://dayfiles.com${destination}?ref=old`);
    }

    const landed = await handleRequest(new Request(`https://dayfiles.com${destination}`), env);
    assert.equal(landed.status, 200, destination);
    assert.equal(await landed.text(), `upstream:${env.PDF_ORIGIN}${destination}`);
  }

  const http = await handleRequest(new Request('http://dayfiles.com/pdf24-vs-ilovepdf/?ref=old'), env);
  assert.equal(http.status, 301);
  assert.equal(http.headers.get('location'), 'https://dayfiles.com/alternatives/ilovepdf/?ref=old');
});

test('consolidates templated audience and workflow routes into detailed guides', async () => {
  const audience = await handleRequest(new Request('https://dayfiles.com/students-pdf-tools/'), env);
  assert.equal(audience.status, 301);
  assert.equal(
    audience.headers.get('location'),
    'https://dayfiles.com/guides/how-to-use-private-pdf-tools-as-a-student/',
  );

  const workflow = await handleRequest(
    new Request('https://dayfiles.com/pdf-tools-for-client-documents/'),
    env,
  );
  assert.equal(workflow.status, 301);
  assert.equal(
    workflow.headers.get('location'),
    'https://dayfiles.com/guides/how-to-prepare-a-pdf-for-client-delivery/',
  );
});

test('does not capture nested PDF image assets as the editorial images page', async () => {
  const response = await handleRequest(new Request('https://dayfiles.com/images/tool-preview.webp'), env);
  assert.equal(await response.text(), 'upstream:https://pdf-processor-4mc.pages.dev/images/tool-preview.webp');
});

test('keeps colliding form APIs with the page origin that submitted them', async () => {
  const editorial = await handleRequest(new Request('https://dayfiles.com/api/subscribe', {
    method: 'POST',
    headers: { referer: 'https://dayfiles.com/blog/' },
    body: '{}',
  }), env);
  assert.equal(await editorial.text(), 'upstream:https://dayfiles.pages.dev/api/subscribe');

  const pdf = await handleRequest(new Request('https://dayfiles.com/api/subscribe', {
    method: 'POST',
    headers: { referer: 'https://dayfiles.com/' },
    body: '{}',
  }), env);
  assert.equal(await pdf.text(), 'upstream:https://pdf-processor-4mc.pages.dev/api/subscribe');
});

test('redirects old PDF trust paths in one hop and keeps the query', async () => {
  const response = await handleRequest(new Request('https://pdf.dayfiles.com/about/?ref=old'), env);
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), 'https://dayfiles.com/private-pdf/about/?ref=old');
  const oldPdfSitemap = await handleRequest(new Request('https://pdf.dayfiles.com/sitemaps/pdf.xml?ref=old'), env);
  assert.equal(oldPdfSitemap.status, 301);
  assert.equal(oldPdfSitemap.headers.get('location'), 'https://dayfiles.com/sitemap.xml?ref=old');
});

test('redirects the complete historical PDF inventory to final apex destinations in one hop', async () => {
  const trustDestinations = new Map([
    ['/about', '/private-pdf/about/'],
    ['/contact', '/private-pdf/contact/'],
    ['/terms', '/private-pdf/terms/'],
  ]);

  const historicalRoutes = [...new Set([...pdfRoutes, ...Object.keys(PDF_ROUTE_REDIRECTS)])];

  for (const route of historicalRoutes) {
    const normalized = route === '/' ? '/' : route.replace(/\/+$/, '');
    const destination =
      trustDestinations.get(normalized) ??
      PDF_ROUTE_REDIRECTS[normalized] ??
      `${normalized || '/'}${normalized === '/' ? '' : '/'}`;
    const expected = new URL(destination, 'https://dayfiles.com');
    expected.searchParams.append('migration_check', '1');

    const sourcePath = normalized === '/' ? '/' : `${normalized}/`;
    const response = await handleRequest(
      new Request(`https://pdf.dayfiles.com${sourcePath}?migration_check=1`),
      env,
    );

    assert.equal(response.status, 301, `expected permanent redirect for ${route}`);
    assert.equal(response.headers.get('location'), expected.toString(), `unexpected destination for ${route}`);
  }
});

test('routes the searchable PDF OCR page to the PDF Pages origin', async () => {
  const response = await handleRequest(new Request('https://dayfiles.com/ocr-pdf/?ref=old'), env);

  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'upstream:https://pdf-processor-4mc.pages.dev/ocr-pdf/');
});

test('routes the free web workflow pages to the PDF Pages origin', async () => {
  for (const path of [
    '/bates-numbering-pdf/',
    '/bank-statement-to-excel/',
    '/compare-pdf/',
    '/search-redact-pdf/',
  ]) {
    const response = await handleRequest(new Request(`https://dayfiles.com${path}`), env);
    assert.equal(response.status, 200);
    assert.equal(
      await response.text(),
      `upstream:https://pdf-processor-4mc.pages.dev${path}`,
    );
  }
});

test('uses 308 for non-GET requests from the old PDF hostname', async () => {
  const response = await handleRequest(new Request('https://pdf.dayfiles.com/api/contact', { method: 'POST' }), env);
  assert.equal(response.status, 308);
  assert.equal(response.headers.get('location'), 'https://dayfiles.com/api/contact');
});

test('redirects blog and www aliases without creating mirrors', async () => {
  const blog = await handleRequest(new Request('https://blog.dayfiles.com/article/?x=1'), env);
  assert.equal(blog.headers.get('location'), 'https://dayfiles.com/blog/article/?x=1');
  const www = await handleRequest(new Request('https://www.dayfiles.com/blog/a/'), env);
  assert.equal(www.headers.get('location'), 'https://dayfiles.com/blog/a/');
});

test('serves SEO control files and genuine unknown-route 404s', async () => {
  const sitemapIndex = await handleRequest(new Request('https://dayfiles.com/sitemap-index.xml'), env);
  const sitemapIndexText = await sitemapIndex.text();
  assert.match(sitemapIndexText, /<loc>https:\/\/dayfiles\.com\/sitemap\.xml<\/loc>/);
  assert.match(sitemapIndexText, /sitemaps\/editorial\.xml/);
  assert.doesNotMatch(sitemapIndexText, /<lastmod>/);
  const robots = await handleRequest(new Request('https://dayfiles.com/robots.txt'), env);
  const robotsText = await robots.text();
  assert.match(robotsText, /User-agent: GPTBot/);
  assert.match(robotsText, /User-agent: Yandex\nAllow: \/$/m);
  assert.doesNotMatch(robotsText, /^Clean-param:/im);
  assert.match(robotsText, /Sitemap: https:\/\/dayfiles\.com\/sitemap-index\.xml/);
  const ads = await handleRequest(new Request('https://dayfiles.com/ads.txt'), env);
  assert.match(await ads.text(), /pub-1193261985740702/);
  const pdfSitemap = await handleRequest(new Request('https://dayfiles.com/sitemap.xml'), env);
  assert.equal(await pdfSitemap.text(), 'upstream:https://pdf-processor-4mc.pages.dev/sitemap.xml');
  const legacyPdfSitemap = await handleRequest(new Request('https://dayfiles.com/sitemaps/pdf.xml?source=gsc'), env);
  assert.equal(legacyPdfSitemap.status, 301);
  assert.equal(legacyPdfSitemap.headers.get('location'), 'https://dayfiles.com/sitemap.xml?source=gsc');
  const editorialSitemap = await handleRequest(new Request('https://dayfiles.com/sitemaps/editorial.xml'), env);
  assert.equal(await editorialSitemap.text(), 'upstream:https://dayfiles.pages.dev/sitemap.xml');
  const missing = await handleRequest(new Request('https://dayfiles.com/not-a-real-page'), env);
  assert.equal(missing.status, 404);
  assert.match(missing.headers.get('content-type'), /^text\/html/);
});

test('removes the replaced apex homepage from the editorial child sitemap', async () => {
  globalThis.fetch = async () => new Response(`<?xml version="1.0"?><urlset>
    <url><loc>https://dayfiles.com/</loc><lastmod>2026-07-23</lastmod></url>
    <url><loc>https://dayfiles.com/blog/</loc></url>
  </urlset>`, { headers: { 'content-type': 'application/xml' } });

  const response = await handleRequest(new Request('https://dayfiles.com/sitemaps/editorial.xml'), env);
  const xml = await response.text();
  assert.doesNotMatch(xml, /<loc>https:\/\/dayfiles\.com\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/dayfiles\.com\/blog\/<\/loc>/);
});

test('redirects the legacy sign-pdf URL to the live e-sign page', async () => {
  for (const path of ['/sign-pdf', '/sign-pdf/']) {
    const response = await handleRequest(new Request(`https://dayfiles.com${path}?ref=gsc`), env);
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), 'https://dayfiles.com/e-sign-pdf/?ref=gsc');
    assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000; includeSubDomains');
    assert.doesNotMatch(response.headers.get('strict-transport-security'), /preload/);
  }

  const pdfHost = await handleRequest(new Request('https://pdf.dayfiles.com/sign-pdf/'), env);
  assert.equal(pdfHost.status, 301);
  assert.equal(pdfHost.headers.get('location'), 'https://dayfiles.com/e-sign-pdf/');

  const www = await handleRequest(new Request('https://www.dayfiles.com/sign-pdf/'), env);
  assert.equal(www.status, 301);
  assert.equal(www.headers.get('location'), 'https://dayfiles.com/e-sign-pdf/');
});

test('redirects apex http requests to https', async () => {
  const response = await handleRequest(new Request('http://dayfiles.com/merge-pdf/?a=1'), env);
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), 'https://dayfiles.com/merge-pdf/?a=1');
});

test('serves both app association files on the three PDF hosts', async () => {
  globalThis.fetch = async (request) => {
    const url = new URL(request.url);
    assert.equal(url.origin, env.PDF_ORIGIN);
    if (request.headers.has('if-none-match')) return new Response(null, { status: 304 });
    return new Response(request.method === 'HEAD' ? null : JSON.stringify({ path: url.pathname }), {
      headers: { 'content-type': 'application/json' },
    });
  };
  for (const host of ['dayfiles.com', 'www.dayfiles.com', 'pdf.dayfiles.com', 'dayfiles.com.', 'www.dayfiles.com.', 'pdf.dayfiles.com.']) {
    for (const path of ['/.well-known/assetlinks.json', '/.well-known/apple-app-site-association', '/apple-app-site-association']) {
      const url = `https://${host}${path}`;
      const response = await handleRequest(new Request(url), env);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('location'), null);
      assert.deepEqual(await response.json(), {
        path: path === '/apple-app-site-association' ? '/.well-known/apple-app-site-association' : path,
      });
      const head = await handleRequest(new Request(url, { method: 'HEAD' }), env);
      assert.equal(head.status, 200);
      assert.equal(await head.text(), '');
      const conditional = await handleRequest(new Request(url, { headers: { 'if-none-match': '"v1"' } }), env);
      assert.equal(conditional.status, 304);
    }
  }
});

test('rejects an app association fallback and keeps duplicate-origin directives off canonical PDF pages', async () => {
  globalThis.fetch = async () => new Response('<html></html>', {
    headers: { 'content-type': 'text/html', 'x-robots-tag': 'noindex, follow' },
  });
  assert.equal((await handleRequest(new Request('https://dayfiles.com/.well-known/assetlinks.json'), env)).status, 404);
  assert.equal((await handleRequest(new Request('https://dayfiles.com/apple-app-site-association'), env)).status, 404);
  const pdf = new Request('https://dayfiles.com/merge-pdf/');
  assert.equal((await handleRequest(pdf, env)).headers.get('x-robots-tag'), null);
  assert.equal((await handleRequest(pdf, { ...env, ROUTER_MODE: 'staging' })).headers.get('x-robots-tag'), 'noindex, nofollow');
  const blog = new Request('https://dayfiles.com/blog/');
  assert.equal((await handleRequest(blog, env)).headers.get('x-robots-tag'), 'noindex, follow');
});

test('turns extension-path SPA fallbacks into real 404s and keeps real assets', async () => {
  globalThis.fetch = async (request) => {
    const { pathname } = new URL(request.url);
    if (pathname === '/foo.html' || pathname === '/x.json' || pathname === '/abc.txt' || pathname === '/blog/foo.html') {
      return new Response('<!doctype html><title>Home</title>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }
    if (pathname === '/index.html') {
      return new Response(null, { status: 308, headers: { location: '/' } });
    }
    if (pathname === '/merge-pdf/index.html') {
      return new Response(null, { status: 308, headers: { location: '/merge-pdf/' } });
    }
    if (pathname === '/assets/app.js') {
      return new Response('console.log(1)', { headers: { 'content-type': 'application/javascript' } });
    }
    if (pathname === '/blog/feed.xml') {
      return new Response('<rss></rss>', { headers: { 'content-type': 'application/xml' } });
    }
    if (pathname === '/private-pdf-icon.png') {
      return new Response('png', { headers: { 'content-type': 'image/png' } });
    }
    return new Response('missing', { status: 404, headers: { 'content-type': 'text/plain' } });
  };

  for (const path of ['/foo.html', '/x.json', '/abc.txt', '/blog/foo.html']) {
    const response = await handleRequest(new Request(`https://dayfiles.com${path}`), env);
    assert.equal(response.status, 404, path);
    assert.match(await response.text(), /Page not found/);
  }

  const asset = await handleRequest(new Request('https://dayfiles.com/assets/app.js'), env);
  assert.equal(asset.status, 200);
  assert.equal(await asset.text(), 'console.log(1)');

  const icon = await handleRequest(new Request('https://dayfiles.com/private-pdf-icon.png'), env);
  assert.equal(icon.status, 200);
  assert.equal(await icon.text(), 'png');

  const feed = await handleRequest(new Request('https://dayfiles.com/blog/feed.xml'), env);
  assert.equal(feed.status, 200);
  assert.match(await feed.text(), /<rss>/);

  const index = await handleRequest(new Request('https://dayfiles.com/index.html'), env);
  assert.equal(index.status, 308);
  assert.equal(index.headers.get('location'), 'https://dayfiles.com/');

  const nestedIndex = await handleRequest(new Request('https://dayfiles.com/merge-pdf/index.html'), env);
  assert.equal(nestedIndex.status, 308);
  assert.equal(nestedIndex.headers.get('location'), 'https://dayfiles.com/merge-pdf/');

  const extensionless = await handleRequest(new Request('https://dayfiles.com/not-a-real-page'), env);
  assert.equal(extensionless.status, 404);
});

test('retains source sitemap dates and drops redirected URLs', async () => {
  globalThis.fetch = async (request) => {
    const { pathname } = new URL(request.url);
    if (pathname !== '/sitemap.xml') return new Response('missing', { status: 404 });
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://dayfiles.com/merge-pdf/</loc></url>
  <url><loc>https://dayfiles.com/sign-pdf/</loc></url>
  <url><loc>https://dayfiles.com/e-sign-pdf/</loc><lastmod>2026-08-01</lastmod></url>
  <url><loc>https://dayfiles.com/bank-statement-to-excel/</loc></url>
  <url><loc>https://dayfiles.com/alternatives/ilovepdf/</loc></url>
  <url><loc>https://dayfiles.com/delete-pdf-pages/</loc></url>
  <url><loc>https://dayfiles.com/best-pdf-apps-android/</loc></url>
</urlset>`, { headers: { 'content-type': 'application/xml' } });
  };

  const response = await handleRequest(new Request('https://dayfiles.com/sitemap.xml'), env);
  const xml = await response.text();
  assert.match(xml, /<loc>https:\/\/dayfiles\.com\/merge-pdf\/<\/loc>/);
  assert.doesNotMatch(xml, /<loc>https:\/\/dayfiles\.com\/sign-pdf\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/dayfiles\.com\/e-sign-pdf\/<\/loc>\s*<lastmod>2026-08-01<\/lastmod>/);
  assert.match(xml, /bank-statement-to-excel\/<\/loc>/);
  assert.match(xml, /alternatives\/ilovepdf\/<\/loc>/);
  assert.match(xml, /delete-pdf-pages\/<\/loc>/);
  assert.match(xml, /best-pdf-apps-android\/<\/loc>/);
  assert.equal(xml.match(/<lastmod>/g)?.length, 1);
  assert.match(response.headers.get('content-type'), /^application\/xml/);
});

test('marks staging output noindex', async () => {
  const response = await handleRequest(new Request('https://staging.example/merge-pdf/'), {
    ...env,
    ROUTER_MODE: 'staging',
  });
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(response.headers.get('location'), 'https://staging.example/next/');
  const robots = await handleRequest(new Request('https://staging.example/robots.txt'), {
    ...env,
    ROUTER_MODE: 'staging',
  });
  assert.match(await robots.text(), /Disallow: \/$/m);
});

for (const slug of ['android-pdf-app', 'iphone-pdf-app']) {
  test(`routes ${slug} to PDF_ORIGIN without changing its HTML`, async () => {
    const html = `<html><head><link rel="canonical" href="https://dayfiles.com/${slug}/"></head><body><h1>Private PDF app</h1><a href="https://apps.apple.com/app/id6809184465">App Store</a></body></html>`;
    globalThis.fetch = async request => {
      assert.equal(request.url, `${env.PDF_ORIGIN}/${slug}/?source=guide`);
      return new Response(html, { headers: { 'content-type': 'text/html' } });
    };
    const response = await handleRequest(new Request(`https://dayfiles.com/${slug}/?source=guide`), env);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), html);
  });
  test(`redirects legacy PDF host for ${slug} to its canonical apex`, async () => {
    const response = await handleRequest(new Request(`https://pdf.dayfiles.com/${slug}/?source=guide`), env);
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), `https://dayfiles.com/${slug}/?source=guide`);
  });
}


test('preserves the four additional production PDF routes', async () => {
  for (const path of ['/pdf-to-markdown/', '/scan-to-pdf/', '/extract-pdf-images/', '/pdf-to-powerpoint/']) {
    const response = await handleRequest(new Request(`https://dayfiles.com${path}`), env);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), `upstream:https://pdf-processor-4mc.pages.dev${path}`);
  }
});

test('routes the released local PDF tools and illustrated guides to PDF origin', async () => {
  for (const path of ['/android-pdf-app/', '/iphone-pdf-app/', '/repair-pdf/', '/create-pdf-forms/', '/image-watermark-pdf/', '/pdf-workflows/', '/guides/how-to-create-a-fillable-pdf-without-uploading/', '/guides/how-to-add-a-logo-or-image-watermark-to-a-pdf/', '/guides/how-to-create-reusable-pdf-workflow-recipes/']) {
    const response = await handleRequest(new Request(`https://dayfiles.com${path}`), env);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), `upstream:${env.PDF_ORIGIN}${path}`);
    assert.equal(response.headers.has('x-robots-tag'), false);
  }
});

test('routes the new comparison, Android, and delete-pages HTML to the PDF origin', async () => {
  for (const path of [
    '/alternatives/',
    '/alternatives/adobe-acrobat/',
    '/compare/',
    '/compare/private-pdf-vs-xodo/',
    '/best-pdf-apps-android/',
    '/delete-pdf-pages/',
  ]) {
    const response = await handleRequest(new Request(`https://dayfiles.com${path}`), env);
    assert.equal(response.status, 200, path);
    assert.equal(await response.text(), `upstream:${env.PDF_ORIGIN}${path}`);
  }

  const dropped = await handleRequest(new Request('https://dayfiles.com/bank-statement-to-excel-android/'), env);
  assert.equal(dropped.status, 404);
});

test('does not route or redirect the missing PDF Expert Android alternative', async () => {
  const path = '/alternatives/pdf-expert-android';
  assert.equal(pdfRoutes.includes(path), false);
  assert.equal(Object.hasOwn(PDF_ROUTE_REDIRECTS, path), false);
  assert.equal(Object.values(PDF_ROUTE_REDIRECTS).includes(`${path}/`), false);

  const response = await handleRequest(new Request(`https://dayfiles.com${path}/`), env);
  assert.equal(response.status, 404);
  assert.match(await response.text(), /Page not found/);
});

test('routes the IndexNow key file to the PDF origin', async () => {
  const response = await handleRequest(
    new Request('https://dayfiles.com/dd8edf05c78de2b2ec72f36b6b662176.txt'),
    env,
  );
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') || '', /^text\/plain/);
  assert.equal(
    await response.text(),
    `upstream:${env.PDF_ORIGIN}/dd8edf05c78de2b2ec72f36b6b662176.txt`,
  );
});

test('serves the repository IndexNow key from the edge router', async () => {
  const keyFile = readFileSync(
    new URL(`../indexnow/${INDEXNOW_KEY}.txt`, import.meta.url),
    'utf8',
  );
  assert.equal(keyFile, INDEXNOW_KEY);
  assert.match(INDEXNOW_KEY, /^[0-9a-f]{32}$/);

  globalThis.fetch = async () => {
    throw new Error('IndexNow key must be served by the router, not an upstream origin');
  };

  const response = await handleRequest(
    new Request(`https://dayfiles.com/${INDEXNOW_KEY}.txt`),
    env,
  );
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') || '', /^text\/plain/);
  assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000; includeSubDomains');
  assert.equal(await response.text(), INDEXNOW_KEY);

  const slashed = await handleRequest(
    new Request(`https://dayfiles.com/${INDEXNOW_KEY}.txt/`),
    env,
  );
  assert.equal(slashed.status, 200);
  assert.equal(await slashed.text(), INDEXNOW_KEY);

  const staging = await handleRequest(
    new Request(`https://dayfiles.com/${INDEXNOW_KEY}.txt`),
    { ...env, ROUTER_MODE: 'staging' },
  );
  assert.equal(await staging.text(), INDEXNOW_KEY);
  assert.equal(staging.headers.get('x-robots-tag'), 'noindex, nofollow');

  const www = await handleRequest(
    new Request(`https://www.dayfiles.com/${INDEXNOW_KEY}.txt`),
    env,
  );
  assert.equal(www.status, 301);
  assert.equal(www.headers.get('location'), `https://dayfiles.com/${INDEXNOW_KEY}.txt`);
});

test('keeps llms.txt assembled from both origins', async () => {
  globalThis.fetch = async (request) => {
    const url = new URL(request.url ?? request);
    return new Response(`upstream:${url.origin}${url.pathname}`, {
      status: 200,
      headers: { 'content-type': 'text/plain' },
    });
  };
  const response = await handleRequest(new Request('https://dayfiles.com/llms.txt'), env);
  assert.equal(response.status, 200);
  const text = await response.text();
  assert.match(text, /upstream:https:\/\/dayfiles\.pages\.dev\/llms\.txt/);
  assert.match(text, /upstream:https:\/\/pdf-processor-4mc\.pages\.dev\/llms\.txt/);
  assert.match(response.headers.get('content-type') || '', /^text\/plain/);
});

test('keeps the PDF-owned workflow URL only in the PDF sitemap', async () => {
  globalThis.fetch = async () => new Response('<?xml version="1.0"?><urlset><url><loc>https://dayfiles.com/pdf-workflows/</loc></url><url><loc>https://dayfiles.com/blog/example/</loc></url></urlset>', {headers:{'content-type':'application/xml'}});
  const editorial = await handleRequest(new Request('https://dayfiles.com/sitemaps/editorial.xml'), env);
  const xml = await editorial.text();
  assert.doesNotMatch(xml, /<loc>https:\/\/dayfiles.com\/pdf-workflows\//);
  assert.match(xml, /blog\/example/);
  const pdf = await handleRequest(new Request('https://dayfiles.com/sitemap.xml'), env);
  assert.match(await pdf.text(), /pdf-workflows\/<\/loc>/);
});

test('redirects the legacy view-pdf URL to the article reader', async () => {
  for (const path of ['/view-pdf', '/view-pdf/']) {
    const response = await handleRequest(new Request(`https://dayfiles.com${path}?open=demo`), env);
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), 'https://dayfiles.com/read-pdf-as-article/?open=demo');
    assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000; includeSubDomains');
  }

  const pdfHost = await handleRequest(new Request('https://pdf.dayfiles.com/view-pdf/'), env);
  assert.equal(pdfHost.status, 301);
  assert.equal(pdfHost.headers.get('location'), 'https://dayfiles.com/read-pdf-as-article/');

  const www = await handleRequest(new Request('https://www.dayfiles.com/view-pdf/'), env);
  assert.equal(www.status, 301);
  assert.equal(www.headers.get('location'), 'https://dayfiles.com/read-pdf-as-article/');
});

test('routes the iOS purchase privacy link to its deployed policy', async () => {
  const response = await handleRequest(new Request('https://dayfiles.com/private-pdf/ios/privacy-policy/'), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'upstream:https://pdf-processor-4mc.pages.dev/private-pdf/ios/privacy-policy/');
});

test('routes the standalone article tool to PDF Pages', async () => {
  const response = await handleRequest(new Request('https://dayfiles.com/read-pdf-as-article/'), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'upstream:https://pdf-processor-4mc.pages.dev/read-pdf-as-article/');
});
