import { describe, expect, it } from 'vitest';
import {
  CANONICAL_ORIGIN,
  DEFAULT_PAGE,
  INDEXABLE_ROUTES,
  NOT_FOUND_META,
  OG_IMAGE_URL,
  ROUTES,
  SITE_NAME,
  VALID_PAGES,
  generateSitemapXml,
  getCanonicalUrl,
  getRouteByPage,
  getRouteByPath,
  normalizePathname,
} from '../../src/routes.js';

describe('src/routes.js single source of truth', () => {
  it('defines 13 unique routes with clean single-segment French paths and ConjuMastery brand', () => {
    expect(CANONICAL_ORIGIN).toBe('https://conjumastery.vercel.app');
    expect(SITE_NAME).toBe('ConjuMastery');
    expect(OG_IMAGE_URL).toBe('https://conjumastery.vercel.app/og-image.png');
    expect(DEFAULT_PAGE).toBe('dashboard');
    expect(ROUTES).toHaveLength(13);
    expect(VALID_PAGES.size).toBe(13);

    const pages = new Set();
    const paths = new Set();
    const titles = new Set();
    const descriptions = new Set();

    for (const route of ROUTES) {
      expect(pages.has(route.page)).toBe(false);
      expect(paths.has(route.path)).toBe(false);
      expect(titles.has(route.title)).toBe(false);
      expect(descriptions.has(route.description)).toBe(false);
      pages.add(route.page);
      paths.add(route.path);
      titles.add(route.title);
      descriptions.add(route.description);

      expect(route.path === '/' || /^\/[a-z0-9-]+$/.test(route.path)).toBe(true);
      expect(route.title).toContain('ConjuMastery');
      expect(route.title).not.toContain('ConjuMaster UK');
      expect(route.heading.length).toBeGreaterThan(0);
      expect(route.description.length).toBeGreaterThan(60);
      expect(typeof route.indexable).toBe('boolean');
      expect(Object.isFrozen(route)).toBe(true);
    }

    expect(Object.isFrozen(ROUTES)).toBe(true);
    expect(NOT_FOUND_META.robots).toContain('noindex');
    expect(NOT_FOUND_META.title).toContain('ConjuMastery');
  });

  it('keeps the exact owner-approved titles and descriptions for the primary views', () => {
    expect(getRouteByPage('dashboard')).toMatchObject({
      path: '/',
      title: 'ConjuMastery | Conjugaison anglaise, 18 temps et exercices',
      description:
        'Apprends la conjugaison anglaise britannique : les 18 temps verbaux, 143 verbes irréguliers, exercices interactifs et répétition espacée. Gratuit, sans inscription.',
      indexable: true,
    });
    expect(getRouteByPage('tenses')?.title).toBe(
      'Les 18 temps verbaux anglais, guide complet | ConjuMastery',
    );
    expect(getRouteByPage('verbs')?.title).toBe(
      '143 verbes irréguliers anglais, les 3 formes | ConjuMastery',
    );
    expect(getRouteByPage('exercises')?.title).toBe(
      'Exercices de conjugaison anglaise | ConjuMastery',
    );
    expect(getRouteByPage('lessons')?.title).toBe(
      'Leçons de conjugaison anglaise, parcours complet | ConjuMastery',
    );
    expect(getRouteByPage('test')?.title).toBe(
      'Test de conjugaison anglaise, évalue ton niveau | ConjuMastery',
    );
    expect(getRouteByPage('revision')).toMatchObject({
      path: '/revisions',
      title: 'Révisions par répétition espacée | ConjuMastery',
      indexable: false,
    });
  });

  it('normalizes pathnames and resolves routes by page and path', () => {
    expect(normalizePathname('/')).toBe('/');
    expect(normalizePathname('')).toBe('/');
    expect(normalizePathname(null)).toBe('/');
    expect(normalizePathname('/index.html')).toBe('/');
    expect(normalizePathname('/lecons/')).toBe('/lecons');
    expect(normalizePathname('/lecons///')).toBe('/lecons');
    expect(normalizePathname('/lecons/index.html')).toBe('/lecons');
    expect(normalizePathname('lecons')).toBe('/lecons');

    expect(getRouteByPath('/verbes-irreguliers/')?.page).toBe('verbs');
    expect(getRouteByPath('/comparatif')?.page).toBe('comparison');
    expect(getRouteByPath('/inconnu')).toBeUndefined();
    expect(getRouteByPage('inconnu')).toBeUndefined();

    expect(getCanonicalUrl(getRouteByPage('dashboard'))).toBe('https://conjumastery.vercel.app/');
    expect(getCanonicalUrl(getRouteByPage('lessons'))).toBe(
      'https://conjumastery.vercel.app/lecons',
    );
  });

  it('generates sitemap XML containing strictly the 7 indexable canonical URLs', () => {
    expect(INDEXABLE_ROUTES.map((r) => r.path)).toEqual([
      '/',
      '/lecons',
      '/exercices',
      '/test',
      '/temps-verbaux',
      '/verbes-irreguliers',
      '/comparatif',
    ]);

    const xml = generateSitemapXml();
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).not.toContain('<changefreq>');
    expect(xml).not.toContain('<priority>');

    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    expect(locs).toEqual(INDEXABLE_ROUTES.map((route) => getCanonicalUrl(route)));

    for (const route of ROUTES.filter((r) => !r.indexable)) {
      expect(xml).not.toContain(getCanonicalUrl(route));
    }

    // Passing the full ROUTES array still filters out non-indexable views
    expect(generateSitemapXml(ROUTES)).toBe(xml);
  });
});
