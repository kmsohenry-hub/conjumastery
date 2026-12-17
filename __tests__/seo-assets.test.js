import { describe, expect, test } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAppServer } from '../server.js';
import {
  DEFAULT_PAGE,
  INDEXABLE_ROUTES,
  OG_IMAGE_URL,
  ROUTES,
  SITE_NAME,
  generateSitemapXml,
  getCanonicalUrl,
  getRouteByPage,
} from '../src/routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function parseNetlifyBlocks(toml, sectionName) {
  const blocks = [];
  const regex = new RegExp(`\\[\\[${sectionName}\\]\\]([\\s\\S]*?)(?=\\n\\[\\[|$)`, 'g');
  let match;
  while ((match = regex.exec(toml)) !== null) {
    blocks.push(match[1]);
  }
  return blocks;
}

describe('SEO crawlability, metadata, and hosting configuration coherence', () => {
  test('robots.txt allows crawling and references the canonical sitemap', () => {
    const robots = fs.readFileSync(path.join(ROOT_DIR, 'public', 'robots.txt'), 'utf8');
    expect(robots).toContain('User-agent: *');
    expect(robots).toContain('Allow: /');
    expect(robots).toContain('Sitemap: https://conjumastery.vercel.app/sitemap.xml');
  });

  test('static public/sitemap.xml is removed in favour of build-time generation while sitemap-netlify.xml stays untouched', () => {
    expect(fs.existsSync(path.join(ROOT_DIR, 'public', 'sitemap.xml'))).toBe(false);
    expect(fs.existsSync(path.join(ROOT_DIR, 'public', 'og-image.png'))).toBe(true);

    const netlifySitemap = fs.readFileSync(
      path.join(ROOT_DIR, 'public', 'sitemap-netlify.xml'),
      'utf8',
    );
    expect(netlifySitemap).toContain(
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    );
    expect(netlifySitemap).toContain('<loc>https://conjumastery.netlify.app/</loc>');
  });

  test('index.html exposes aligned ConjuMastery metadata, OG/Twitter tags, JSON-LD, root asset paths, and verification tags', () => {
    const home = getRouteByPage(DEFAULT_PAGE);
    const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');

    expect(html).toContain(`<title>${home.title}</title>`);
    expect(html).toContain(`content="${home.description}"`);
    expect(html).toContain('<meta name="robots" content="index, follow" />');
    expect(html).toContain(`<link rel="canonical" href="${getCanonicalUrl(home)}" />`);
    expect(html).toContain(`<meta property="og:site_name" content="${SITE_NAME}" />`);
    expect(html).toContain(`<meta property="og:title" content="${home.title}" />`);
    expect(html).toContain(`<meta property="og:url" content="${getCanonicalUrl(home)}" />`);
    expect(html).toContain(`<meta property="og:image" content="${OG_IMAGE_URL}" />`);
    expect(html).toContain('<meta property="og:image:width" content="1200" />');
    expect(html).toContain('<meta property="og:image:height" content="630" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).toContain(`<meta name="twitter:image" content="${OG_IMAGE_URL}" />`);
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(html).toContain('<link rel="apple-touch-icon" href="/icons/icon-192.png" />');
    expect(html).toContain('<link rel="stylesheet" href="/style.css" />');
    expect(html).toContain('content="Ao0PW3Z1nU193rP3f1bMfoqTUAtOh81CKwCtv2AyCq4"');
    expect(html).toContain('content="a96gsFhr3t7HvbMZRkuJnywY8k_6W0ygjASKOQOMn6I"');
    expect(html).not.toContain('ConjuMaster UK');

    const jsonLdBlocks = [
      ...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    ].map((match) => JSON.parse(match[1]));
    expect(jsonLdBlocks.map((block) => block['@type'])).toEqual(['WebApplication', 'FAQPage']);
    expect(jsonLdBlocks[0].name).toBe('ConjuMastery');
    expect(jsonLdBlocks[0].inLanguage).toBe('fr');
    expect(jsonLdBlocks[1].mainEntity).toHaveLength(3);
  });

  test('vercel.json declares trailingSlash false, explicit per-route rewrites, global CSP, and no-cache on every HTML route', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
    expect(pkg.engines?.node).toBe('24.x');

    const vercel = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'vercel.json'), 'utf8'));
    const subRoutes = ROUTES.filter((route) => route.path !== '/');

    expect(vercel.buildCommand).toBe('npm run build');
    expect(vercel.outputDirectory).toBe('dist');
    expect(vercel.trailingSlash).toBe(false);
    expect(vercel.redirects).toBeUndefined();
    expect(vercel.rewrites).toEqual(
      subRoutes.map((route) => ({
        source: route.path,
        destination: `${route.path}/index.html`,
      })),
    );
    expect(vercel.rewrites.some((rule) => rule.source.includes('*'))).toBe(false);

    const globalRule = vercel.headers.find((rule) => rule.source === '/(.*)');
    const globalHeaderKeys = globalRule.headers.map((header) => header.key);
    expect(globalHeaderKeys).toContain('X-Frame-Options');
    expect(globalHeaderKeys).toContain('X-Content-Type-Options');
    expect(globalHeaderKeys).toContain('Content-Security-Policy');
    expect(
      globalRule.headers.find((header) => header.key === 'Content-Security-Policy').value,
    ).toContain("frame-ancestors 'none'");

    const noCacheSources = new Set(
      vercel.headers
        .filter((rule) =>
          rule.headers.some(
            (header) => header.key === 'Cache-Control' && header.value === 'no-cache',
          ),
        )
        .map((rule) => rule.source),
    );
    for (const expectedSource of [
      '/',
      '/index.html',
      '/404.html',
      '/:slug/index.html',
      ...subRoutes.map((route) => route.path),
    ]) {
      expect(
        noCacheSources.has(expectedSource),
        `Missing Vercel no-cache for ${expectedSource}`,
      ).toBe(true);
    }
  });

  test('netlify.toml declares explicit 200 force rewrites with zero Vercel redirects, global CSP, and no-cache on every HTML route', () => {
    const netlify = fs.readFileSync(path.join(ROOT_DIR, 'netlify.toml'), 'utf8');
    const subRoutes = ROUTES.filter((route) => route.path !== '/');

    expect(netlify).toContain('command = "npm run build"');
    expect(netlify).toContain('publish = "dist"');
    expect(netlify).toContain('NODE_VERSION = "24"');
    expect(netlify).not.toMatch(/vercel\.app/i);

    const redirectBlocks = parseNetlifyBlocks(netlify, 'redirects').map((block) => ({
      from: block.match(/from\s*=\s*"([^"]+)"/)?.[1],
      to: block.match(/to\s*=\s*"([^"]+)"/)?.[1],
      status: Number(block.match(/status\s*=\s*(\d+)/)?.[1]),
      force: /force\s*=\s*true/.test(block),
    }));
    expect(redirectBlocks).toEqual(
      subRoutes.map((route) => ({
        from: route.path,
        to: `${route.path}/index.html`,
        status: 200,
        force: true,
      })),
    );

    const headerBlocks = parseNetlifyBlocks(netlify, 'headers');
    const globalHeader = headerBlocks.find((block) => /for\s*=\s*"\/\*"/.test(block));
    expect(globalHeader).toContain('X-Frame-Options = "DENY"');
    expect(globalHeader).toContain('X-Content-Type-Options = "nosniff"');
    expect(globalHeader).toContain('Content-Security-Policy =');
    expect(globalHeader).toContain("frame-ancestors 'none'");

    const noCacheFors = new Set(
      headerBlocks
        .filter((block) => /Cache-Control\s*=\s*"no-cache"/.test(block))
        .map((block) => block.match(/for\s*=\s*"([^"]+)"/)?.[1]),
    );
    for (const expectedFor of [
      '/',
      '/index.html',
      '/404.html',
      '/*/index.html',
      ...subRoutes.map((route) => route.path),
    ]) {
      expect(noCacheFors.has(expectedFor), `Missing Netlify no-cache for ${expectedFor}`).toBe(
        true,
      );
    }
  });

  test('createAppServer serves robots.txt and generated sitemap.xml with accurate MIME types', async () => {
    const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'conjumaster-seo-'));
    fs.writeFileSync(path.join(tmpDist, 'index.html'), '<!doctype html><html></html>', 'utf8');
    fs.copyFileSync(path.join(ROOT_DIR, 'public', 'robots.txt'), path.join(tmpDist, 'robots.txt'));
    fs.writeFileSync(path.join(tmpDist, 'sitemap.xml'), generateSitemapXml(), 'utf8');

    const server = createAppServer({ distDir: tmpDist });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    try {
      const robotsRes = await fetch(`http://127.0.0.1:${port}/robots.txt`);
      expect(robotsRes.status).toBe(200);
      expect(robotsRes.headers.get('content-type')).toBe('text/plain; charset=utf-8');
      expect(await robotsRes.text()).toContain('Allow: /');

      const sitemapRes = await fetch(`http://127.0.0.1:${port}/sitemap.xml`);
      expect(sitemapRes.status).toBe(200);
      expect(sitemapRes.headers.get('content-type')).toBe('application/xml; charset=utf-8');
      const sitemapBody = await sitemapRes.text();
      for (const route of INDEXABLE_ROUTES) {
        expect(sitemapBody).toContain(`<loc>${getCanonicalUrl(route)}</loc>`);
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(tmpDist, { recursive: true, force: true });
    }
  });
});
