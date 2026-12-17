import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { createGitHubMiddleware } from './server/githubMiddleware.js';
import {
  DEFAULT_PAGE,
  NOT_FOUND_META,
  ROUTES,
  generateSitemapXml,
  getCanonicalUrl,
} from './src/routes.js';

function escapeAttr(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escapeText(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function replaceRequired(html, pattern, replacement, label) {
  if (!pattern.test(html)) {
    throw new Error(`[seo-routes] Missing expected HTML marker for ${label}`);
  }
  return html.replace(pattern, () => replacement);
}

const FAQ_JSONLD_START = '<!-- faq-jsonld:start -->';
const FAQ_JSONLD_END = '<!-- faq-jsonld:end -->';
const JSONLD_SCRIPT_OPEN = '<script type="application/ld+json">';
const JSONLD_SCRIPT_CLOSE = '</script>';

export function stripFaqJsonLd(html) {
  if (typeof html !== 'string') {
    throw new TypeError('[seo-routes] Expected HTML string when stripping FAQ JSON-LD');
  }
  const startIdx = html.indexOf(FAQ_JSONLD_START);
  const endIdx = html.indexOf(FAQ_JSONLD_END);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error('[seo-routes] Missing or misordered FAQ JSON-LD markers');
  }
  const afterStart = startIdx + FAQ_JSONLD_START.length;
  const afterEnd = endIdx + FAQ_JSONLD_END.length;
  if (html.indexOf(FAQ_JSONLD_START, afterStart) !== -1) {
    throw new Error('[seo-routes] Duplicate FAQ JSON-LD start marker');
  }
  if (html.indexOf(FAQ_JSONLD_END, afterEnd) !== -1) {
    throw new Error('[seo-routes] Duplicate FAQ JSON-LD end marker');
  }

  const inner = html.slice(afterStart, endIdx).trim();
  if (!inner.startsWith(JSONLD_SCRIPT_OPEN) || !inner.endsWith(JSONLD_SCRIPT_CLOSE)) {
    throw new Error('[seo-routes] Unexpected content inside FAQ JSON-LD markers');
  }
  const jsonBody = inner.slice(JSONLD_SCRIPT_OPEN.length, -JSONLD_SCRIPT_CLOSE.length);
  if (jsonBody.toLowerCase().includes('</script')) {
    throw new Error('[seo-routes] Unexpected closing script tag inside FAQ JSON-LD payload');
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonBody);
  } catch (error) {
    throw new Error(`[seo-routes] Invalid FAQ JSON-LD payload: ${error.message}`, { cause: error });
  }
  if (parsed?.['@type'] !== 'FAQPage') {
    throw new Error('[seo-routes] FAQ JSON-LD markers must wrap an FAQPage script block');
  }

  const lineStart = html.lastIndexOf('\n', startIdx) + 1;
  const lineEnd = html.indexOf('\n', afterEnd);
  const leading = html.slice(lineStart, startIdx);
  const trailing = html.slice(afterEnd, lineEnd === -1 ? html.length : lineEnd);
  const ownsWholeLines = leading.trim() === '' && trailing.trim() === '';
  const cutStart = ownsWholeLines ? lineStart : startIdx;
  const cutEnd = ownsWholeLines ? (lineEnd === -1 ? html.length : lineEnd + 1) : afterEnd;
  return html.slice(0, cutStart) + html.slice(cutEnd);
}

function applyHeadMeta(html, { title, description, robots, canonicalUrl }) {
  let out = html;
  out = replaceRequired(
    out,
    /<title>[\s\S]*?<\/title>/,
    `<title>${escapeText(title)}</title>`,
    'title',
  );
  out = replaceRequired(
    out,
    /<meta\b[^>]*\bname="description"[^>]*>/,
    `<meta name="description" content="${escapeAttr(description)}" />`,
    'meta[name="description"]',
  );
  out = replaceRequired(
    out,
    /<meta\b[^>]*\bname="robots"[^>]*>/,
    `<meta name="robots" content="${escapeAttr(robots)}" />`,
    'meta[name="robots"]',
  );
  if (canonicalUrl) {
    out = replaceRequired(
      out,
      /<link\b[^>]*\brel="canonical"[^>]*>/,
      `<link rel="canonical" href="${escapeAttr(canonicalUrl)}" />`,
      'link[rel="canonical"]',
    );
    out = replaceRequired(
      out,
      /<meta\b[^>]*\bproperty="og:url"[^>]*>/,
      `<meta property="og:url" content="${escapeAttr(canonicalUrl)}" />`,
      'meta[property="og:url"]',
    );
  } else {
    out = out.replace(/[ \t]*<link\b[^>]*\brel="canonical"[^>]*>\r?\n?/, '');
    out = out.replace(/[ \t]*<meta\b[^>]*\bproperty="og:url"[^>]*>\r?\n?/, '');
  }
  out = replaceRequired(
    out,
    /<meta\b[^>]*\bproperty="og:title"[^>]*>/,
    `<meta property="og:title" content="${escapeAttr(title)}" />`,
    'meta[property="og:title"]',
  );
  out = replaceRequired(
    out,
    /<meta\b[^>]*\bproperty="og:description"[^>]*>/,
    `<meta property="og:description" content="${escapeAttr(description)}" />`,
    'meta[property="og:description"]',
  );
  out = replaceRequired(
    out,
    /<meta\b[^>]*\bname="twitter:title"[^>]*>/,
    `<meta name="twitter:title" content="${escapeAttr(title)}" />`,
    'meta[name="twitter:title"]',
  );
  out = replaceRequired(
    out,
    /<meta\b[^>]*\bname="twitter:description"[^>]*>/,
    `<meta name="twitter:description" content="${escapeAttr(description)}" />`,
    'meta[name="twitter:description"]',
  );
  return out;
}

export function renderRouteHtml(baseHtml, route) {
  let out = applyHeadMeta(baseHtml, {
    title: route.title,
    description: route.description,
    robots: route.indexable ? 'index, follow' : 'noindex, follow',
    canonicalUrl: getCanonicalUrl(route),
  });

  if (route.page === DEFAULT_PAGE) {
    return out;
  }

  out = stripFaqJsonLd(out);

  const defaultNavPattern = new RegExp(
    `<a\\b[^>]*\\bclass="nav-item active"[^>]*\\bdata-page="${DEFAULT_PAGE}"[^>]*>`,
  );
  if (!defaultNavPattern.test(out)) {
    throw new Error(`[seo-routes] Missing active default nav item for ${DEFAULT_PAGE}`);
  }
  out = out.replace(defaultNavPattern, (tag) =>
    tag
      .replace('class="nav-item active"', 'class="nav-item"')
      .replace(/\s+aria-current="page"/, ''),
  );

  const targetNavPattern = new RegExp(
    `<a\\b[^>]*\\bclass="nav-item"[^>]*\\bdata-page="${route.page}"[^>]*>`,
  );
  if (!targetNavPattern.test(out)) {
    throw new Error(`[seo-routes] Missing nav item for ${route.page}`);
  }
  out = out.replace(targetNavPattern, (tag) =>
    tag
      .replace('class="nav-item"', 'class="nav-item active"')
      .replace(/\s*>$/, ' aria-current="page">'),
  );

  out = replaceRequired(
    out,
    /<h1\s+class="header-title"\s+id="pageTitle">[\s\S]*?<\/h1>/,
    `<h1 class="header-title" id="pageTitle">${escapeText(route.heading)}</h1>`,
    'h1#pageTitle',
  );
  out = replaceRequired(
    out,
    new RegExp(`<div\\s+class="page active"\\s+id="page-${DEFAULT_PAGE}">`),
    `<div class="page" id="page-${DEFAULT_PAGE}">`,
    `#page-${DEFAULT_PAGE}`,
  );
  out = replaceRequired(
    out,
    new RegExp(`<div\\s+class="page"\\s+id="page-${route.page}">`),
    `<div class="page active" id="page-${route.page}">`,
    `#page-${route.page}`,
  );

  return out;
}

export function renderNotFoundHtml(baseHtml) {
  const out = applyHeadMeta(baseHtml, {
    title: NOT_FOUND_META.title,
    description: NOT_FOUND_META.description,
    robots: NOT_FOUND_META.robots,
    canonicalUrl: null,
  });
  return stripFaqJsonLd(out);
}

function createSitemapMiddleware() {
  return (req, res, next) => {
    const pathname = (req.url || '/').split('?')[0];
    if (pathname !== '/sitemap.xml' || (req.method !== 'GET' && req.method !== 'HEAD')) {
      next();
      return;
    }
    const xml = generateSitemapXml();
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.end(req.method === 'HEAD' ? undefined : xml);
  };
}

export function createSeoRoutesPlugin() {
  const sitemapMiddleware = createSitemapMiddleware();
  return {
    name: 'seo-static-routes',
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use(sitemapMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(sitemapMiddleware);
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const indexAsset = bundle['index.html'];
        if (indexAsset?.type !== 'asset' || typeof indexAsset.source !== 'string') {
          throw new Error('[seo-routes] Expected emitted index.html asset in bundle');
        }
        const baseHtml = indexAsset.source;
        for (const route of ROUTES) {
          if (route.path === '/') {
            indexAsset.source = renderRouteHtml(baseHtml, route);
            continue;
          }
          const slug = route.path.slice(1);
          this.emitFile({
            type: 'asset',
            fileName: `${slug}/index.html`,
            source: renderRouteHtml(baseHtml, route),
          });
        }
        this.emitFile({
          type: 'asset',
          fileName: '404.html',
          source: renderNotFoundHtml(baseHtml),
        });
        this.emitFile({
          type: 'asset',
          fileName: 'sitemap.xml',
          source: generateSitemapXml(),
        });
      },
    },
  };
}

export function createGitHubApiPlugin() {
  const middleware = createGitHubMiddleware();
  return {
    name: 'github-server-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export function createServiceWorkerPlugin() {
  const template = readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
  const publicPwaAssets = ['manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
  return {
    name: 'service-worker-build',
    generateBundle(_options, bundle) {
      const emittedFiles = Object.keys(bundle)
        .filter(
          (fileName) =>
            fileName !== 'sw.js' &&
            fileName !== 'sitemap.xml' &&
            fileName !== '404.html' &&
            !fileName.endsWith('.map') &&
            !(fileName.endsWith('.html') && fileName !== 'index.html'),
        )
        .sort();
      const staticPublicFiles = publicPwaAssets.filter((relPath) =>
        existsSync(new URL(`./public/${relPath}`, import.meta.url)),
      );
      const precacheFiles = Array.from(
        new Set([
          './',
          './index.html',
          ...staticPublicFiles.map((fileName) => `./${fileName}`),
          ...emittedFiles.map((fileName) => `./${fileName}`),
        ]),
      );

      const hash = createHash('sha256');
      for (const fileName of emittedFiles) {
        hash.update(fileName);
        const item = bundle[fileName];
        if (item?.type === 'chunk' && typeof item.code === 'string') {
          hash.update(item.code);
        } else if (item?.type === 'asset' && item.source) {
          hash.update(item.source);
        }
      }
      for (const relPath of staticPublicFiles) {
        hash.update(relPath);
        hash.update(readFileSync(new URL(`./public/${relPath}`, import.meta.url)));
      }
      const cacheVersion = `conjumaster-v2.0.0-${hash.digest('hex').slice(0, 8)}`;

      const source = template
        .replace("/* __CACHE_NAME__ */ 'conjumaster-v2.0.0'", JSON.stringify(cacheVersion))
        .replace('/* __PRECACHE_MANIFEST__ */ []', JSON.stringify(precacheFiles));

      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  plugins: [createServiceWorkerPlugin(), createSeoRoutesPlugin(), createGitHubApiPlugin()],
  root: '.',
  base: '/',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: true,
    minify: 'terser', // Minification en production via terser
    rollupOptions: {
      input: {
        main: './index.html',
      },
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (normalized.includes('/src/data/exerciseTemplates.js')) {
            return 'exercise-templates';
          }
          if (normalized.includes('/src/data/')) {
            return 'curriculum-data';
          }
        },
      },
    },
  },
  server: {
    port: 3000,
    open: false,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.js'],
    include: ['__tests__/**/*.test.{js,mjs,cjs}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      thresholds: {
        statements: 95,
        branches: 90,
        functions: 95,
        lines: 95,
      },
      exclude: ['node_modules/', 'dist/', 'coverage/', '**/*.config.js', '**/*.setup.js'],
    },
  },
  optimizeDeps: {
    include: [],
  },
});
