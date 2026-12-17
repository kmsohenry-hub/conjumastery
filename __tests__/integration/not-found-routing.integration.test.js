import fs from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { init } from '../../app.js';
import { NOT_FOUND_META } from '../../src/routes.js';

const indexHtml = fs.readFileSync('index.html', 'utf8');
const bodyHtml = indexHtml.match(/<body>([\s\S]*)<\/body>/i)[1];

function mountDom(headHtml) {
  document.title = '';
  document.head.innerHTML = headHtml;
  document.body.innerHTML = bodyHtml;
}

describe('not-found routing bootstrap integration', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('keeps the requested unknown URL and applies noindex metadata without canonical on a 404 shell', () => {
    mountDom(`
      <title>${NOT_FOUND_META.title}</title>
      <meta name="description" content="${NOT_FOUND_META.description}" />
      <meta name="robots" content="${NOT_FOUND_META.robots}" />
    `);
    window.history.replaceState(null, '', '/route-inconnue?ref=1#section');
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    const pushSpy = vi.spyOn(window.history, 'pushState');

    init();

    expect(replaceSpy).not.toHaveBeenCalled();
    expect(pushSpy).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/route-inconnue');
    expect(window.location.search).toBe('?ref=1');
    expect(window.location.hash).toBe('#section');
    expect(document.getElementById('page-dashboard').classList.contains('active')).toBe(true);
    expect(document.title).toBe(NOT_FOUND_META.title);
    expect(document.querySelector('meta[name="robots"]').getAttribute('content')).toBe(
      'noindex, follow',
    );
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.querySelector('meta[property="og:url"]')).toBeNull();
  });

  it('drops indexable home metadata and canonical when init() boots on an unknown path from the fallback shell', () => {
    mountDom(`
      <title>ConjuMastery | Conjugaison anglaise, 18 temps et exercices</title>
      <meta name="description" content="Accueil" />
      <meta name="robots" content="index, follow" />
      <link rel="canonical" href="https://conjumastery.vercel.app/" />
      <meta property="og:url" content="https://conjumastery.vercel.app/" />
    `);
    window.history.replaceState(null, '', '/introuvable');

    init();

    expect(window.location.pathname).toBe('/introuvable');
    expect(document.title).toBe(NOT_FOUND_META.title);
    expect(document.querySelector('meta[name="robots"]').getAttribute('content')).toBe(
      'noindex, follow',
    );
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.querySelector('meta[property="og:url"]')).toBeNull();
  });

  it('still converts legacy root #page links while preserving query parameters', () => {
    mountDom(`
      <meta name="description" content="Accueil" />
      <meta name="robots" content="index, follow" />
      <link rel="canonical" href="https://conjumastery.vercel.app/" />
    `);
    window.history.replaceState(null, '', '/?utm_source=legacy#verbs');

    init();

    expect(window.location.pathname).toBe('/verbes-irreguliers');
    expect(window.location.search).toBe('?utm_source=legacy');
    expect(window.location.hash).toBe('');
    expect(document.getElementById('page-verbs').classList.contains('active')).toBe(true);
    expect(document.querySelector('meta[name="robots"]').getAttribute('content')).toBe(
      'index, follow',
    );
    expect(document.querySelector('link[rel="canonical"]').getAttribute('href')).toBe(
      'https://conjumastery.vercel.app/verbes-irreguliers',
    );
  });
});
