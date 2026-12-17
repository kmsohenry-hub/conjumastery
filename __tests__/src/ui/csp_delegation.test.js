import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { navigateTo } from '../../../src/ui/navigation.js';
import { ROUTES, getRouteByPage } from '../../../src/routes.js';

describe('CSP Strict Enforcement & Global Zero Inline Handlers (AUDIT-01, AUDIT-02)', () => {
  let indexHtmlContent;

  beforeAll(() => {
    indexHtmlContent = fs.readFileSync('index.html', 'utf8');
    document.body.innerHTML = indexHtmlContent.match(/<body[^>]*>([\s\S]*)<\/body>/i)[1];
  });

  beforeEach(() => {
    document.documentElement.setAttribute('data-theme', 'light');
    document.getElementById('sidebar')?.classList.remove('open');
    document.getElementById('sidebarOverlay')?.classList.remove('active');
  });

  it('enforces strict script and scoped style CSP directives', () => {
    const cspTag = indexHtmlContent.match(
      /<meta\b[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>/i,
    )?.[0];
    const csp = cspTag?.match(/content\s*=\s*"([^"]*)"/i)?.[1];

    expect(csp).toBeTruthy();
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp).toContain("style-src 'self'");
    expect(csp).not.toMatch(/style-src\s+[^;]*'unsafe-inline'/);
    expect(csp).toContain("style-src-elem 'self'");
    expect(csp).toContain("style-src-attr 'unsafe-inline'");
  });

  it('uses aria-current="page" on active nav item and removes it on inactive items (P-07)', () => {
    navigateTo('lessons');
    const activeItem = document.querySelector('.sidebar .nav-item.active');
    expect(activeItem).toBeTruthy();
    expect(activeItem.getAttribute('aria-current')).toBe('page');
    expect(activeItem.hasAttribute('aria-selected')).toBe(false);

    const inactiveItems = document.querySelectorAll('.sidebar .nav-item:not(.active)');
    inactiveItems.forEach((item) => {
      expect(item.hasAttribute('aria-current')).toBe(false);
      expect(item.hasAttribute('aria-selected')).toBe(false);
    });
  });

  it('verifies that index.html contains ZERO inline on... handlers', () => {
    const inlineHandlers = indexHtmlContent.match(/\bon[a-z]+\s*=\s*["'][^"']*["']/gi) || [];
    expect(inlineHandlers).toHaveLength(0);
  });

  it('verifies that all modules in src/ui/pages/ contain ZERO inline on... handlers', () => {
    const pagesDir = 'src/ui/pages';
    if (!fs.existsSync(pagesDir)) return;

    const files = fs.readdirSync(pagesDir).filter((f) => f.endsWith('.js'));
    const violatingFiles = [];

    files.forEach((file) => {
      const content = fs.readFileSync(path.join(pagesDir, file), 'utf8');
      const matches = content.match(/\bon[a-z]+\s*=\s*["'][^"']*["']/gi);
      const setAttrMatches = content.match(/setAttribute\s*\(\s*['"]on[a-z]+['"]/gi);
      if (matches || setAttrMatches) {
        violatingFiles.push({ file, matches, setAttrMatches });
      }
    });

    expect(violatingFiles).toEqual([]);
  });

  it('dispatches navigation when clicking a data-page sidebar item', () => {
    const lessonsNav = document.querySelector('.sidebar [data-page="lessons"]');
    expect(lessonsNav).toBeTruthy();

    lessonsNav.click();
    const lessonsPage = document.getElementById('page-lessons');
    expect(lessonsPage.classList.contains('active')).toBe(true);
  });

  it('delegates clicks on mode cards to the application exercise handler', () => {
    const qcmCard = document.querySelector('[data-mode="qcm"]');
    expect(qcmCard).toBeTruthy();

    qcmCard.click();
    expect(document.getElementById('exerciseModeSelector')?.style.display).toBe('none');
    expect(document.getElementById('exerciseArea')?.style.display).toBe('block');
  });

  it('delegates clicks on theme toggle button', () => {
    const themeBtn = document.getElementById('themeBtn');
    expect(themeBtn).toBeTruthy();

    themeBtn.click();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('delegates clicks on sidebar menu toggle', () => {
    const menuToggle = document.querySelector('.menu-toggle');
    expect(menuToggle).toBeTruthy();

    menuToggle.click();
    expect(document.getElementById('sidebar').classList.contains('open')).toBe(true);
  });

  it('uses native anchor links with real hrefs for sidebar navigation and keeps role="button" on mode-cards', () => {
    const brandLink = document.getElementById('sidebarBrand');
    expect(brandLink.tagName).toBe('A');
    expect(brandLink.getAttribute('href')).toBe('/');
    expect(brandLink.hasAttribute('role')).toBe(false);

    const navItems = document.querySelectorAll('.sidebar .nav-item');
    expect(navItems).toHaveLength(ROUTES.length);
    navItems.forEach((item) => {
      const route = getRouteByPage(item.dataset.page);
      expect(route).toBeDefined();
      expect(item.tagName).toBe('A');
      expect(item.getAttribute('href')).toBe(route.path);
      expect(item.hasAttribute('role')).toBe(false);
      expect(item.hasAttribute('tabindex')).toBe(false);
    });

    const modeCards = document.querySelectorAll('.mode-card');
    expect(modeCards.length).toBeGreaterThan(0);
    modeCards.forEach((card) => {
      expect(card.getAttribute('role')).toBe('button');
      expect(card.getAttribute('tabindex')).toBe('0');
    });
  });
});
