// @vitest-environment node
/* global process, Buffer */
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { resolve } from 'node:path';
import { build } from 'vite';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppServer } from '../server.js';
import { INDEXABLE_ROUTES, NOT_FOUND_META, ROUTES, getCanonicalUrl } from '../src/routes.js';
import { stripFaqJsonLd } from '../vite.config.js';

const distDir = resolve(process.cwd(), 'dist');

function httpGet(port, path, headers = {}) {
  return new Promise((resolvePromise, reject) => {
    const req = httpRequest(
      { hostname: '127.0.0.1', port, path, method: 'GET', headers },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolvePromise({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

describe('production service worker & PWA build integrity', () => {
  afterEach(() => {
    if (existsSync(distDir)) rmSync(distDir, { recursive: true, force: true });
  });
  it('emits sw.js with build-hashed cache name, root manifest, icons, every runtime asset in precache, and serves cleanly via server.js', async () => {
    await build();

    const serviceWorkerPath = resolve(distDir, 'sw.js');
    const manifestPath = resolve(distDir, 'manifest.webmanifest');
    expect(existsSync(serviceWorkerPath)).toBe(true);
    expect(existsSync(manifestPath)).toBe(true);

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(Array.isArray(manifest.icons) && manifest.icons.length).toBeGreaterThanOrEqual(2);
    for (const icon of manifest.icons) {
      expect(existsSync(resolve(distDir, icon.src)), `Missing built PWA icon: ${icon.src}`).toBe(
        true,
      );
    }

    const indexHtml = readFileSync(resolve(distDir, 'index.html'), 'utf8');
    expect(indexHtml).toMatch(/href=["']\/manifest\.webmanifest["']/);

    const serviceWorker = readFileSync(serviceWorkerPath, 'utf8');
    expect(serviceWorker).toMatch(/const CACHE_NAME = "conjumaster-v2\.0\.0-[0-9a-f]{8}";/);

    const files = [
      'index.html',
      'manifest.webmanifest',
      'icons/icon-192.png',
      'icons/icon-512.png',
      ...readdirSync(resolve(distDir, 'assets')).filter((fileName) => !fileName.endsWith('.map')),
    ];

    expect(serviceWorker).toContain('const APP_SHELL = ["./","./index.html"');
    for (const fileName of files) {
      const relativePath =
        fileName.includes('/') || fileName === 'index.html' || fileName === 'manifest.webmanifest'
          ? `./${fileName}`
          : `./assets/${fileName}`;
      expect(serviceWorker).toContain(relativePath);
    }

    // Generated route shells, 404.html, sitemap.xml, and og-image.png must NOT be precached
    expect(serviceWorker).not.toContain('404.html');
    expect(serviceWorker).not.toContain('sitemap.xml');
    expect(serviceWorker).not.toContain('og-image.png');
    for (const route of ROUTES.filter((r) => r.path !== '/')) {
      expect(serviceWorker).not.toContain(`${route.path.slice(1)}/index.html`);
    }

    // Production server smoke check against the real built dist/ artifacts
    const server = createAppServer({ distDir });
    await new Promise((resolvePromise) => server.listen(0, '127.0.0.1', resolvePromise));
    const port = server.address().port;

    try {
      const home = await httpGet(port, '/');
      expect(home.status).toBe(200);
      expect(home.headers['content-type']).toBe('text/html; charset=utf-8');
      expect(home.headers['x-frame-options']).toBe('DENY');
      expect(home.headers['content-security-policy']).toContain("frame-ancestors 'none'");
      expect(home.body.toString('utf8')).toContain('manifest.webmanifest');

      const servedManifest = await httpGet(port, '/manifest.webmanifest');
      expect(servedManifest.status).toBe(200);
      expect(servedManifest.headers['content-type']).toBe(
        'application/manifest+json; charset=utf-8',
      );
      expect(JSON.parse(servedManifest.body.toString('utf8')).short_name).toBe('ConjuMastery');

      const servedIcon = await httpGet(port, '/icons/icon-192.png');
      expect(servedIcon.status).toBe(200);
      expect(servedIcon.headers['content-type']).toBe('image/png');
      expect(servedIcon.body.length).toBeGreaterThan(100);

      const servedSw = await httpGet(port, '/sw.js');
      expect(servedSw.status).toBe(200);
      expect(servedSw.headers['cache-control']).toBe('no-cache');
      expect(servedSw.body.toString('utf8')).toMatch(/conjumaster-v2\.0\.0-[0-9a-f]{8}/);

      const servedRobots = await httpGet(port, '/robots.txt');
      expect(servedRobots.status).toBe(200);
      expect(servedRobots.headers['content-type']).toBe('text/plain; charset=utf-8');
      expect(servedRobots.body.toString('utf8')).toContain('Allow: /');

      const servedSitemap = await httpGet(port, '/sitemap.xml');
      expect(servedSitemap.status).toBe(200);
      expect(servedSitemap.headers['content-type']).toBe('application/xml; charset=utf-8');
      const sitemapXml = servedSitemap.body.toString('utf8');
      for (const route of INDEXABLE_ROUTES) {
        expect(sitemapXml).toContain(`<loc>${getCanonicalUrl(route)}</loc>`);
      }
      for (const route of ROUTES.filter((r) => !r.indexable)) {
        expect(sitemapXml).not.toContain(getCanonicalUrl(route));
      }

      const servedOgImage = await httpGet(port, '/og-image.png');
      expect(servedOgImage.status).toBe(200);
      expect(servedOgImage.headers['content-type']).toBe('image/png');
      expect(servedOgImage.body.length).toBeGreaterThan(1000);

      for (const route of ROUTES) {
        const res = await httpGet(port, route.path);
        expect(res.status, `Route ${route.path} should return 200`).toBe(200);
        expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
        expect(res.headers['cache-control']).toBe('no-cache');
        expect(res.headers['content-security-policy']).toContain("script-src 'self'");
        const body = res.body.toString('utf8');
        expect(body).toContain(`<title>${route.title}</title>`);
        expect(body).toContain(`content="${route.description}"`);
        expect(body).toContain(
          `<meta name="robots" content="${route.indexable ? 'index, follow' : 'noindex, follow'}" />`,
        );
        expect(body).toContain(`<link rel="canonical" href="${getCanonicalUrl(route)}" />`);
        expect(body).toContain(`<meta property="og:url" content="${getCanonicalUrl(route)}" />`);
        expect(body).toContain(`<meta property="og:title" content="${route.title}" />`);
        expect(body).toContain('<meta property="og:site_name" content="ConjuMastery" />');
        expect(body).toContain(`<h1 class="header-title" id="pageTitle">${route.heading}</h1>`);
        expect(body).toContain(`<div class="page active" id="page-${route.page}">`);
        if (route.path !== '/') {
          expect(body).toContain('<div class="page" id="page-dashboard">');
          expect(body).toMatch(
            new RegExp(
              `<a[^>]*class="nav-item active"[^>]*data-page="${route.page}"[^>]*aria-current="page"`,
            ),
          );
          expect(body).toMatch(/<a[^>]*class="nav-item"[^>]*data-page="dashboard"/);
        }
        expect(body).toMatch(/\/assets\/main-[^"']+\.js/);
        expect(body).not.toContain('./assets/');
        if (route.path === '/') {
          expect(body).toContain('"@type": "FAQPage"');
        } else {
          expect(body).not.toContain('"@type": "FAQPage"');
        }
        expect(body).toContain('"@type": "WebApplication"');
      }

      const notFoundHtml = readFileSync(resolve(distDir, '404.html'), 'utf8');
      expect(notFoundHtml).toContain(`<title>${NOT_FOUND_META.title}</title>`);
      expect(notFoundHtml).toContain(`<meta name="robots" content="${NOT_FOUND_META.robots}" />`);
      expect(notFoundHtml).not.toContain('rel="canonical"');
      expect(notFoundHtml).not.toContain('property="og:url"');
      expect(notFoundHtml).not.toContain('"@type": "FAQPage"');

      const unknownRoute = await httpGet(port, '/route-inconnue');
      expect(unknownRoute.status).toBe(404);
      expect(unknownRoute.headers['content-type']).toBe('text/html; charset=utf-8');
      expect(unknownRoute.headers['cache-control']).toBe(home.headers['cache-control']);
      expect(unknownRoute.headers['x-content-type-options']).toBe(
        home.headers['x-content-type-options'],
      );
      expect(unknownRoute.headers['x-frame-options']).toBe(home.headers['x-frame-options']);
      expect(unknownRoute.headers['referrer-policy']).toBe(home.headers['referrer-policy']);
      expect(unknownRoute.headers['permissions-policy']).toBe(home.headers['permissions-policy']);
      expect(unknownRoute.headers['content-security-policy']).toBe(
        home.headers['content-security-policy'],
      );
      expect(unknownRoute.body.toString('utf8')).toBe(notFoundHtml);

      const servedNetlifySitemap = await httpGet(port, '/sitemap-netlify.xml');
      expect(servedNetlifySitemap.status).toBe(200);
      expect(servedNetlifySitemap.headers['content-type']).toBe('application/xml; charset=utf-8');
      expect(servedNetlifySitemap.body.toString('utf8')).toContain(
        'https://conjumastery.netlify.app/',
      );

      const missingAsset = await httpGet(port, '/assets/does-not-exist.js');
      expect(missingAsset.status).toBe(404);

      const forwardedApi = await httpGet(port, '/api/github/status', {
        'x-forwarded-for': '203.0.113.10',
      });
      expect(forwardedApi.status).toBe(403);
    } finally {
      await new Promise((resolvePromise) => server.close(resolvePromise));
    }
  }, 30_000);
});

describe('stripFaqJsonLd marker validation', () => {
  const validFaqBlock =
    '<!-- faq-jsonld:start --><script type="application/ld+json">{"@type":"FAQPage"}</script><!-- faq-jsonld:end -->';

  it('removes a dedicated multi-line FAQ JSON-LD block cleanly (LF and CRLF)', () => {
    const lf = `<head>\n    <!-- faq-jsonld:start -->\n    <script type="application/ld+json">{"@type":"FAQPage"}</script>\n    <!-- faq-jsonld:end -->\n    <link />\n</head>`;
    expect(stripFaqJsonLd(lf)).toBe('<head>\n    <link />\n</head>');

    const crlf = `<head>\r\n  ${validFaqBlock}\r\n  <link />\r\n</head>`;
    expect(stripFaqJsonLd(crlf)).toBe('<head>\r\n  <link />\r\n</head>');
  });

  it('preserves adjacent markup on the same line instead of deleting the whole line', () => {
    const inline = `<head>${validFaqBlock}<link rel="icon" /></head>`;
    expect(stripFaqJsonLd(inline)).toBe('<head><link rel="icon" /></head>');

    const trailingTag = `  ${validFaqBlock}<link />\n`;
    expect(stripFaqJsonLd(trailingTag)).toBe('  <link />\n');
  });

  it('throws explicitly on missing, misordered, duplicated, or unexpected marker content', () => {
    expect(() => stripFaqJsonLd(null)).toThrow(/Expected HTML string/);
    expect(() => stripFaqJsonLd('<head></head>')).toThrow(/Missing or misordered/);
    expect(() => stripFaqJsonLd('<!-- faq-jsonld:start -->')).toThrow(/Missing or misordered/);
    expect(() => stripFaqJsonLd('<!-- faq-jsonld:end --><!-- faq-jsonld:start -->')).toThrow(
      /Missing or misordered/,
    );
    expect(() => stripFaqJsonLd(`<!-- faq-jsonld:start -->${validFaqBlock}`)).toThrow(
      /Duplicate FAQ JSON-LD start marker/,
    );
    expect(() => stripFaqJsonLd(`${validFaqBlock}<!-- faq-jsonld:end -->`)).toThrow(
      /Duplicate FAQ JSON-LD end marker/,
    );
    expect(() =>
      stripFaqJsonLd('<!-- faq-jsonld:start --><div>nope</div><!-- faq-jsonld:end -->'),
    ).toThrow(/Unexpected content/);
    expect(() =>
      stripFaqJsonLd(
        '<!-- faq-jsonld:start --><script type="application/ld+json">{bad json}</script><!-- faq-jsonld:end -->',
      ),
    ).toThrow(/Invalid FAQ JSON-LD payload/);
    expect(() =>
      stripFaqJsonLd(
        '<!-- faq-jsonld:start --><script type="application/ld+json">{"@type":"WebApplication"}</script><!-- faq-jsonld:end -->',
      ),
    ).toThrow(/FAQPage/);
    expect(() =>
      stripFaqJsonLd(
        '<!-- faq-jsonld:start --><script type="application/ld+json">{"@type":"FAQPage","x":"</script>"}</script><!-- faq-jsonld:end -->',
      ),
    ).toThrow(/closing script tag/);
  });
});
