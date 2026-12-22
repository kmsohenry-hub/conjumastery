import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mocks } = vi.hoisted(() => {
  const names = [
    'cancelTest',
    'renderDashboard',
    'renderLessons',
    'openLesson',
    'showModule',
    'resetExerciseUI',
    'restartExercise',
    'startExercise',
    'startExerciseForLesson',
    'startExerciseForTense',
    'selectOption',
    'validateExercise',
    'nextExercise',
    'skipExercise',
    'exitExercise',
    'renderTestSetup',
    'startTest',
    'selectTestOption',
    'validateTestAnswer',
    'nextTestQuestion',
    'renderTenses',
    'renderComparison',
    'showTenseCategory',
    'showComparison',
    'openTenseModal',
    'renderVerbs',
    'filterVerbs',
    'toggleVerbCard',
    'renderRevision',
    'startRevisionSession',
    'renderWeakpoints',
    'performGlobalSearch',
    'renderFavorites',
    'toggleFav',
    'renderStats',
  ];
  return { mocks: Object.fromEntries(names.map((name) => [name, vi.fn()])) };
});

vi.mock('../../../src/ui/pages/dashboard.js', () => ({ renderDashboard: mocks.renderDashboard }));
vi.mock('../../../src/ui/pages/lessons.js', () => ({
  renderLessons: mocks.renderLessons,
  openLesson: mocks.openLesson,
  showModule: mocks.showModule,
}));
vi.mock('../../../src/ui/pages/exercises.js', () => ({
  resetExerciseUI: mocks.resetExerciseUI,
  restartExercise: mocks.restartExercise,
  startExercise: mocks.startExercise,
  startExerciseForLesson: mocks.startExerciseForLesson,
  startExerciseForTense: mocks.startExerciseForTense,
  selectOption: mocks.selectOption,
  validateExercise: mocks.validateExercise,
  nextExercise: mocks.nextExercise,
  skipExercise: mocks.skipExercise,
  exitExercise: mocks.exitExercise,
}));
vi.mock('../../../src/ui/pages/test.js', () => ({
  renderTestSetup: mocks.renderTestSetup,
  startTest: mocks.startTest,
  selectOption: mocks.selectTestOption,
  validateTestAnswer: mocks.validateTestAnswer,
  nextTestQuestion: mocks.nextTestQuestion,
  cancelTest: mocks.cancelTest,
}));
vi.mock('../../../src/ui/pages/tenses.js', () => ({
  renderTenses: mocks.renderTenses,
  renderComparison: mocks.renderComparison,
  showTenseCategory: mocks.showTenseCategory,
  showComparison: mocks.showComparison,
  openTenseModal: mocks.openTenseModal,
}));
vi.mock('../../../src/ui/pages/verbs.js', () => ({
  renderVerbs: mocks.renderVerbs,
  filterVerbs: mocks.filterVerbs,
  toggleVerbCard: mocks.toggleVerbCard,
}));
vi.mock('../../../src/ui/pages/reviews.js', () => ({
  renderRevision: mocks.renderRevision,
  startRevisionSession: mocks.startRevisionSession,
}));
vi.mock('../../../src/ui/pages/weakpoints.js', () => ({
  renderWeakpoints: mocks.renderWeakpoints,
}));
vi.mock('../../../src/ui/pages/search.js', () => ({
  performGlobalSearch: mocks.performGlobalSearch,
}));
vi.mock('../../../src/ui/pages/favorites.js', () => ({
  renderFavorites: mocks.renderFavorites,
  toggleFav: mocks.toggleFav,
}));
vi.mock('../../../src/ui/pages/stats.js', () => ({ renderStats: mocks.renderStats }));

import { State } from '../../../src/core/state/State.js';
import { defaultState } from '../../../src/core/state/store.js';
import {
  VALID_PAGES,
  closeModal,
  closeModalDirect,
  isKnownLocation,
  navigateTo,
  openModal,
  resolvePageFromHash,
  resolvePageFromLocation,
  setTheme,
  syncInitialLocation,
  toggleSidebar,
  toggleTheme,
} from '../../../src/ui/navigation.js';
import { NOT_FOUND_META, getCanonicalUrl, getRouteByPage } from '../../../src/routes.js';

beforeEach(() => {
  vi.useFakeTimers();
  document.head.innerHTML = '';
  document.title = '';
  document.body.innerHTML = `
    <aside id="sidebar"></aside><div id="sidebarOverlay"></div><button id="themeBtn"></button><div id="pageTitle"></div>
    <div id="modalOverlay" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><div id="modalContent">
      <div id="modalTitle">Titre</div><button id="modalBtnFirst">✕</button><button id="modalBtnSecond">OK</button>
    </div></div>
    ${['dashboard', 'lessons', 'exercises', 'test', 'tenses', 'verbs', 'comparison', 'revision', 'weakpoints', 'search', 'favorites', 'stats', 'settings'].map((p) => `<div class="page" id="page-${p}"></div>`).join('')}
    <button class="nav-item" data-page="dashboard"></button><button class="nav-item" data-page="lessons"></button>
  `;
  Object.values(mocks).forEach((fn) => fn.mockClear());
  document.documentElement.removeAttribute('data-theme');
  window.innerWidth = 1024;
  window.history.replaceState(null, '', '/');
});

describe('navigation', () => {
  it('activates a page and its navigation state', () => {
    navigateTo('lessons');
    expect(document.getElementById('page-lessons').classList.contains('active')).toBe(true);
    expect(document.getElementById('page-dashboard').classList.contains('active')).toBe(false);
    expect(document.getElementById('pageTitle').textContent).toBe('Leçons');
    expect(document.querySelector('[data-page="lessons"]').classList.contains('active')).toBe(true);
    expect(document.querySelector('[data-page="lessons"]').getAttribute('aria-current')).toBe(
      'page',
    );
    expect(document.querySelector('[data-page="dashboard"]').hasAttribute('aria-current')).toBe(
      false,
    );
  });

  it('routes every supported page to the matching renderer', () => {
    const routes = {
      dashboard: 'renderDashboard',
      lessons: 'renderLessons',
      exercises: 'resetExerciseUI',
      test: 'renderTestSetup',
      tenses: 'renderTenses',
      verbs: 'renderVerbs',
      comparison: 'renderComparison',
      revision: 'renderRevision',
      weakpoints: 'renderWeakpoints',
      search: 'performGlobalSearch',
      favorites: 'renderFavorites',
      stats: 'renderStats',
    };
    for (const page of Object.keys(routes)) navigateTo(page);
    for (const mockName of Object.values(routes)) expect(mocks[mockName]).toHaveBeenCalled();
  });

  it('handles settings and unknown destinations without throwing', () => {
    expect(() => navigateTo('settings')).not.toThrow();
    expect(document.getElementById('pageTitle').textContent).toBe('Paramètres');
    expect(() => navigateTo('future-page')).not.toThrow();
    expect(document.getElementById('pageTitle').textContent).toBe('future-page');
  });

  it('cancels an active test only when leaving test navigation', () => {
    navigateTo('test');
    mocks.cancelTest.mockClear();
    navigateTo('dashboard');
    expect(mocks.cancelTest).toHaveBeenCalledOnce();
    mocks.cancelTest.mockClear();
    navigateTo('test');
    expect(mocks.cancelTest).not.toHaveBeenCalled();
  });

  it('closes the mobile sidebar after navigation and unlocks body scroll', () => {
    window.innerWidth = 600;
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebarOverlay').classList.add('active');
    document.body.classList.add('sidebar-open');
    navigateTo('dashboard');
    expect(document.getElementById('sidebar').classList.contains('open')).toBe(false);
    expect(document.getElementById('sidebarOverlay').classList.contains('active')).toBe(false);
    expect(document.body.classList.contains('sidebar-open')).toBe(false);
  });

  it('navigates to dashboard when clicking the sidebar brand logo/title', () => {
    navigateTo('lessons');
    mocks.renderDashboard.mockClear();
    const brand = document.createElement('div');
    brand.className = 'sidebar-brand';
    brand.dataset.page = 'dashboard';
    brand.innerHTML = '<div class="logo-icon">🇬🇧</div><div>ConjuMastery</div>';
    document.getElementById('sidebar').appendChild(brand);

    brand.querySelector('.logo-icon').click();
    expect(mocks.renderDashboard).toHaveBeenCalledOnce();
    expect(document.getElementById('page-dashboard').classList.contains('active')).toBe(true);
  });

  it('toggles sidebar, body scroll lock, and theme deterministically', () => {
    const main = document.createElement('div');
    main.className = 'main-content';
    document.body.appendChild(main);

    toggleSidebar();
    expect(document.getElementById('sidebar').classList.contains('open')).toBe(true);
    expect(document.body.classList.contains('sidebar-open')).toBe(true);
    expect(document.documentElement.classList.contains('sidebar-open')).toBe(true);
    expect(main.hasAttribute('inert')).toBe(true);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.getElementById('sidebar').classList.contains('open')).toBe(false);
    expect(main.hasAttribute('inert')).toBe(false);

    toggleSidebar();
    expect(document.getElementById('sidebar').classList.contains('open')).toBe(true);
    setTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.getElementById('themeBtn').textContent).toBe('☀️');
    toggleTheme();
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.getElementById('themeBtn').textContent).toBe('🌙');
  });

  it('prevents background scroll chaining via touchmove/wheel and blocks background clicks while sidebar is open', () => {
    const sidebar = document.getElementById('sidebar');
    const navEl = document.createElement('nav');
    navEl.className = 'sidebar-nav';
    Object.defineProperty(navEl, 'scrollHeight', { value: 500, configurable: true });
    Object.defineProperty(navEl, 'clientHeight', { value: 200, configurable: true });
    Object.defineProperty(navEl, 'scrollTop', { value: 0, writable: true, configurable: true });
    sidebar.appendChild(navEl);

    const main = document.createElement('div');
    main.className = 'main-content';
    const bgAction = document.createElement('button');
    bgAction.dataset.action = 'start-revision';
    main.appendChild(bgAction);
    document.body.appendChild(main);

    toggleSidebar(); // open sidebar

    // Background click inside .main-content should be blocked
    bgAction.click();
    expect(mocks.startRevisionSession).not.toHaveBeenCalled();

    // Touch outside .sidebar-nav should be prevented
    const outsideMove = new Event('touchmove', { bubbles: true, cancelable: true });
    outsideMove.touches = [{ clientY: 100 }];
    main.dispatchEvent(outsideMove);
    expect(outsideMove.defaultPrevented).toBe(true);

    // Touch at top boundary pulling down (deltaY > 0) should be prevented
    const startEv = new Event('touchstart', { bubbles: true });
    startEv.touches = [{ clientY: 100 }];
    navEl.dispatchEvent(startEv);

    const topMove = new Event('touchmove', { bubbles: true, cancelable: true });
    topMove.touches = [{ clientY: 140 }];
    navEl.dispatchEvent(topMove);
    expect(topMove.defaultPrevented).toBe(true);

    // Touch scrolling down within scrollable range (scrollTop = 50, deltaY < 0) should be allowed
    navEl.scrollTop = 50;
    const midMove = new Event('touchmove', { bubbles: true, cancelable: true });
    midMove.touches = [{ clientY: 110 }];
    navEl.dispatchEvent(midMove);
    expect(midMove.defaultPrevented).toBe(false);

    // Touch at bottom boundary pushing up (scrollTop = 300, deltaY < 0) should be prevented
    navEl.scrollTop = 300;
    const bottomMove = new Event('touchmove', { bubbles: true, cancelable: true });
    bottomMove.touches = [{ clientY: 80 }];
    navEl.dispatchEvent(bottomMove);
    expect(bottomMove.defaultPrevented).toBe(true);

    // Wheel outside .sidebar-nav should be prevented
    const outsideWheel = Object.assign(new Event('wheel', { bubbles: true, cancelable: true }), {
      deltaY: 50,
    });
    main.dispatchEvent(outsideWheel);
    expect(outsideWheel.defaultPrevented).toBe(true);

    // Wheel at bottom boundary should be prevented, middle allowed
    const bottomWheel = Object.assign(new Event('wheel', { bubbles: true, cancelable: true }), {
      deltaY: 50,
    });
    navEl.dispatchEvent(bottomWheel);
    expect(bottomWheel.defaultPrevented).toBe(true);

    navEl.scrollTop = 100;
    const midWheel = Object.assign(new Event('wheel', { bubbles: true, cancelable: true }), {
      deltaY: 50,
    });
    navEl.dispatchEvent(midWheel);
    expect(midWheel.defaultPrevented).toBe(false);
  });

  it('prevents background scroll chaining and background clicks when modal is open', () => {
    const modalContent = document.getElementById('modalContent');
    modalContent.classList.add('modal');
    Object.defineProperty(modalContent, 'scrollHeight', { value: 600, configurable: true });
    Object.defineProperty(modalContent, 'clientHeight', { value: 250, configurable: true });
    Object.defineProperty(modalContent, 'scrollTop', {
      value: 120,
      writable: true,
      configurable: true,
    });

    const main = document.createElement('div');
    main.className = 'main-content';
    const bgAction = document.createElement('button');
    bgAction.dataset.action = 'start-revision';
    main.appendChild(bgAction);
    document.body.appendChild(main);

    openModal();
    expect(document.body.classList.contains('modal-open')).toBe(true);
    expect(document.documentElement.classList.contains('modal-open')).toBe(true);
    expect(main.hasAttribute('inert')).toBe(true);
    expect(modalContent.scrollTop).toBe(0);

    // Background click inside .main-content should be blocked while modal is active
    bgAction.click();
    expect(mocks.startRevisionSession).not.toHaveBeenCalled();

    // Touch on modalOverlay backdrop (outside #modalContent) should be prevented
    const overlay = document.getElementById('modalOverlay');
    const backdropMove = new Event('touchmove', { bubbles: true, cancelable: true });
    backdropMove.touches = [{ clientY: 100 }];
    overlay.dispatchEvent(backdropMove);
    expect(backdropMove.defaultPrevented).toBe(true);

    // Touch at top boundary of modalContent pulling down (deltaY > 0) should be prevented
    const startEv = new Event('touchstart', { bubbles: true });
    startEv.touches = [{ clientY: 100 }];
    modalContent.dispatchEvent(startEv);

    const topMove = new Event('touchmove', { bubbles: true, cancelable: true });
    topMove.touches = [{ clientY: 140 }];
    modalContent.dispatchEvent(topMove);
    expect(topMove.defaultPrevented).toBe(true);

    // Touch scrolling inside modalContent range (scrollTop = 100, deltaY < 0) should be allowed
    modalContent.scrollTop = 100;
    const midMove = new Event('touchmove', { bubbles: true, cancelable: true });
    midMove.touches = [{ clientY: 90 }];
    modalContent.dispatchEvent(midMove);
    expect(midMove.defaultPrevented).toBe(false);

    // Touch at bottom boundary of modalContent pushing up (scrollTop = 350, deltaY < 0) should be prevented
    modalContent.scrollTop = 350;
    const bottomMove = new Event('touchmove', { bubbles: true, cancelable: true });
    bottomMove.touches = [{ clientY: 60 }];
    modalContent.dispatchEvent(bottomMove);
    expect(bottomMove.defaultPrevented).toBe(true);

    // Wheel at bottom boundary of modalContent should be prevented
    const bottomWheel = Object.assign(new Event('wheel', { bubbles: true, cancelable: true }), {
      deltaY: 60,
    });
    modalContent.dispatchEvent(bottomWheel);
    expect(bottomWheel.defaultPrevented).toBe(true);

    // Closing modal unlocks body and main-content
    closeModalDirect();
    expect(document.body.classList.contains('modal-open')).toBe(false);
    expect(main.hasAttribute('inert')).toBe(false);
  });

  it('guards locked lessons and locked tenses with a warning toast instead of opening them', () => {
    const lockedCard = document.createElement('div');
    lockedCard.dataset.action = 'open-lesson';
    lockedCard.dataset.lessonId = 'l_present_continuous';
    lockedCard.dataset.tenseId = 'present_continuous';
    lockedCard.dataset.locked = 'true';
    document.body.appendChild(lockedCard);

    lockedCard.click();
    expect(mocks.openLesson).not.toHaveBeenCalled();
    expect(document.getElementById('toastContainer')?.textContent).toContain('75%');

    const lockedTenseCard = document.createElement('div');
    lockedTenseCard.dataset.action = 'open-tense-modal';
    lockedTenseCard.dataset.tenseId = 'present_continuous';
    lockedTenseCard.dataset.locked = 'true';
    document.body.appendChild(lockedTenseCard);

    lockedTenseCard.click();
    expect(mocks.openTenseModal).not.toHaveBeenCalled();
    expect(document.getElementById('toastContainer')?.textContent).toContain('Present Simple');
  });

  it('supports keyboard activation without interfering with native buttons', () => {
    const card = document.createElement('div');
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    const clickSpy = vi.fn();
    card.addEventListener('click', clickSpy);
    document.body.appendChild(card);
    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    card.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    expect(clickSpy).toHaveBeenCalledTimes(2);

    const button = document.createElement('button');
    const nativeSpy = vi.fn();
    button.addEventListener('click', nativeSpy);
    document.body.appendChild(button);
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(nativeSpy).not.toHaveBeenCalled();
  });

  it('closes a modal from the overlay and restores the trigger focus', () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    openModal();
    const overlay = document.getElementById('modalOverlay');
    overlay.classList.add('active');
    const child = document.createElement('span');
    overlay.appendChild(child);
    closeModal({ target: child });
    expect(overlay.classList.contains('active')).toBe(true);
    closeModal({ target: overlay });
    expect(overlay.classList.contains('active')).toBe(false);
    closeModalDirect();
    expect(document.activeElement).toBe(trigger);
  });

  it('traps modal focus and handles Escape', () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    openModal();
    const first = document.getElementById('modalBtnFirst');
    const last = document.getElementById('modalBtnSecond');
    vi.advanceTimersByTime(50);
    expect(document.activeElement).toBe(first);
    last.focus();
    let event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    window.dispatchEvent(event);
    expect(document.activeElement).toBe(first);
    expect(event.defaultPrevented).toBe(true);
    first.focus();
    event = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(event);
    expect(document.activeElement).toBe(last);
    expect(event.defaultPrevented).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.getElementById('modalOverlay').classList.contains('active')).toBe(false);
    expect(document.activeElement).toBe(trigger);

    // Empty focusable elements branch
    openModal();
    document.getElementById('modalContent').innerHTML = '<div>No buttons</div>';
    const emptyEvent = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(emptyEvent);
    expect(emptyEvent.defaultPrevented).toBe(true);
    closeModalDirect();
  });

  it('delegates action and keyboard events through data contracts', () => {
    const cases = [
      ['toggle-verb', { index: '2' }, 'toggleVerbCard'],
      ['open-tense-modal', { tenseId: 'present_simple' }, 'openTenseModal'],
      ['show-tense-category', { catId: 'past' }, 'showTenseCategory'],
      ['show-comparison', { compId: 'past' }, 'showComparison'],
      ['select-option', { index: '1' }, 'selectOption'],
      ['select-test-option', { index: '2' }, 'selectTestOption'],
      ['show-module', { index: '3' }, 'showModule'],
      ['open-lesson', { lessonId: 'lesson-1', tenseId: 'past_simple' }, 'openLesson'],
      ['start-lesson', { lessonId: 'lesson-1' }, 'startExerciseForLesson'],
      ['start-tense', { tenseId: 'past_simple' }, 'startExerciseForTense'],
      ['start-revision', {}, 'startRevisionSession'],
      ['exit-exercise', {}, 'exitExercise'],
      ['skip-exercise', {}, 'skipExercise'],
      ['validate-exercise', {}, 'validateExercise'],
      ['next-exercise', {}, 'nextExercise'],
      ['restart-exercise', {}, 'restartExercise'],
      ['reset-exercise-ui', {}, 'resetExerciseUI'],
      ['start-test', {}, 'startTest'],
      ['validate-test', {}, 'validateTestAnswer'],
      ['next-test', {}, 'nextTestQuestion'],
    ];
    for (const [action, data, mockName] of cases) {
      const el = document.createElement('button');
      el.dataset.action = action;
      Object.entries(data).forEach(([key, value]) => {
        el.dataset[key] = value;
      });
      document.body.appendChild(el);
      el.click();
      expect(mocks[mockName]).toHaveBeenCalled();
    }

    // new-test action
    const setupEl = document.createElement('div');
    setupEl.id = 'testSetup';
    setupEl.style.display = 'none';
    const resultsEl = document.createElement('div');
    resultsEl.id = 'testResults';
    resultsEl.style.display = 'block';
    document.body.appendChild(setupEl);
    document.body.appendChild(resultsEl);

    const newTestBtn = document.createElement('button');
    newTestBtn.dataset.action = 'new-test';
    document.body.appendChild(newTestBtn);
    newTestBtn.click();
    expect(mocks.renderTestSetup).toHaveBeenCalled();
    expect(setupEl.style.display).toBe('block');
    expect(resultsEl.style.display).toBe('none');

    // set-theme and toggle-theme actions
    const setThemeBtn = document.createElement('button');
    setThemeBtn.dataset.action = 'set-theme';
    setThemeBtn.dataset.theme = 'dark';
    document.body.appendChild(setThemeBtn);
    setThemeBtn.click();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    const toggleThemeBtn = document.createElement('button');
    toggleThemeBtn.dataset.action = 'toggle-theme';
    document.body.appendChild(toggleThemeBtn);
    toggleThemeBtn.click();
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    // toggle-sidebar action
    const toggleSidebarBtn = document.createElement('button');
    toggleSidebarBtn.dataset.action = 'toggle-sidebar';
    document.body.appendChild(toggleSidebarBtn);
    toggleSidebarBtn.click();
    expect(document.getElementById('sidebar').classList.contains('open')).toBe(true);

    // close-modal action
    const modalOverlay = document.getElementById('modalOverlay');
    modalOverlay.classList.add('active');
    const closeModalBtn = document.createElement('button');
    closeModalBtn.dataset.action = 'close-modal';
    document.body.appendChild(closeModalBtn);
    closeModalBtn.click();
    expect(modalOverlay.classList.contains('active')).toBe(false);

    // NotificationManager toggle action
    window.NotificationManager = { toggle: vi.fn() };
    const notifBtn = document.createElement('button');
    notifBtn.dataset.action = 'toggle-notifications';
    document.body.appendChild(notifBtn);
    notifBtn.click();
    expect(window.NotificationManager.toggle).toHaveBeenCalled();

    // export-data action
    window.exportData = vi.fn();
    const exportBtn = document.createElement('button');
    exportBtn.dataset.action = 'export-data';
    document.body.appendChild(exportBtn);
    exportBtn.click();
    expect(window.exportData).toHaveBeenCalled();

    // import-data-click action
    const importInput = document.createElement('input');
    importInput.type = 'file';
    importInput.id = 'importFile';
    const inputClickSpy = vi.fn();
    importInput.addEventListener('click', inputClickSpy);
    document.body.appendChild(importInput);
    const importBtn = document.createElement('button');
    importBtn.dataset.action = 'import-data-click';
    document.body.appendChild(importBtn);
    importBtn.click();
    expect(inputClickSpy).toHaveBeenCalled();

    // reset-progress action with window.confirmReset and fallback window.resetProgress
    window.confirmReset = vi.fn();
    const resetBtn = document.createElement('button');
    resetBtn.dataset.action = 'reset-progress';
    document.body.appendChild(resetBtn);
    resetBtn.click();
    expect(window.confirmReset).toHaveBeenCalled();

    delete window.confirmReset;
    window.resetProgress = vi.fn();
    resetBtn.click();
    expect(window.resetProgress).toHaveBeenCalled();

    // Mode cards delegation
    const modeCard = document.createElement('div');
    modeCard.dataset.mode = 'qcm';
    document.body.appendChild(modeCard);
    modeCard.click();
    expect(mocks.startExercise).toHaveBeenCalledWith('qcm');

    // Toggle favorite delegation
    const favBtn = document.createElement('button');
    favBtn.dataset.action = 'toggle-fav';
    favBtn.dataset.favId = 'verb_go';
    document.body.appendChild(favBtn);
    favBtn.click();
    expect(mocks.toggleFav).toHaveBeenCalledWith('verb_go', favBtn);

    // Direct modal overlay click
    modalOverlay.classList.add('active');
    modalOverlay.dispatchEvent(new Event('click', { bubbles: true }));
    expect(modalOverlay.classList.contains('active')).toBe(false);

    // Static button IDs
    const staticButtons = [
      [
        'menuToggleBtn',
        () => expect(document.getElementById('sidebar').classList.contains('open')).toBe(false),
      ],
      ['themeBtn', () => expect(document.documentElement.getAttribute('data-theme')).toBe('dark')],
      ['exSkipBtn', () => expect(mocks.skipExercise).toHaveBeenCalled()],
      ['exValidateBtn', () => expect(mocks.validateExercise).toHaveBeenCalled()],
      ['exNextBtn', () => expect(mocks.nextExercise).toHaveBeenCalled()],
      ['testValidateBtn', () => expect(mocks.validateTestAnswer).toHaveBeenCalled()],
      ['testNextBtn', () => expect(mocks.nextTestQuestion).toHaveBeenCalled()],
    ];
    for (const [id, assertFn] of staticButtons) {
      const b = document.createElement('button');
      b.id = id;
      document.body.appendChild(b);
      b.click();
      assertFn();
    }

    // Modal close class
    modalOverlay.classList.add('active');
    const modalCloseBtn = document.createElement('button');
    modalCloseBtn.className = 'modal-close';
    document.body.appendChild(modalCloseBtn);
    modalCloseBtn.click();
    expect(modalOverlay.classList.contains('active')).toBe(false);

    // Input delegation
    const verbSearch = document.createElement('input');
    verbSearch.id = 'verbSearch';
    document.body.appendChild(verbSearch);
    verbSearch.dispatchEvent(new Event('input', { bubbles: true }));
    expect(mocks.filterVerbs).toHaveBeenCalled();

    const globalSearchInput = document.createElement('input');
    globalSearchInput.id = 'globalSearchInput';
    document.body.appendChild(globalSearchInput);
    globalSearchInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(mocks.performGlobalSearch).toHaveBeenCalled();

    const input = document.createElement('input');
    input.id = 'exerciseInput';
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    const testInput = document.createElement('input');
    testInput.id = 'testInput';
    document.body.appendChild(testInput);
    testInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(mocks.validateExercise).toHaveBeenCalled();
    expect(mocks.validateTestAnswer).toHaveBeenCalled();

    // confirm-reset-execute action
    window.executeResetProgress = vi.fn();
    const confirmExecuteBtn = document.createElement('button');
    confirmExecuteBtn.dataset.action = 'confirm-reset-execute';
    document.body.appendChild(confirmExecuteBtn);
    confirmExecuteBtn.click();
    expect(window.executeResetProgress).toHaveBeenCalled();
  });

  it('resolves paths and legacy hashes, syncs History API, and updates document metadata', () => {
    expect(VALID_PAGES.has('verbs')).toBe(true);
    expect(resolvePageFromHash('#verbs')).toBe('verbs');
    expect(resolvePageFromHash('')).toBe('dashboard');
    expect(resolvePageFromHash('#unknown-route')).toBe('dashboard');

    expect(resolvePageFromLocation({ pathname: '/lecons', hash: '' })).toBe('lessons');
    expect(resolvePageFromLocation({ pathname: '/lecons/', hash: '' })).toBe('lessons');
    expect(resolvePageFromLocation({ pathname: '/verbes-irreguliers/index.html', hash: '' })).toBe(
      'verbs',
    );
    expect(resolvePageFromLocation({ pathname: '/', hash: '#verbs' })).toBe('verbs');
    expect(resolvePageFromLocation({ pathname: '/', hash: '#unknown' })).toBe('dashboard');
    expect(resolvePageFromLocation({ pathname: '/route-inconnue', hash: '' })).toBe('dashboard');
    expect(resolvePageFromLocation({ pathname: '/route-inconnue', hash: '#verbs' })).toBe(
      'dashboard',
    );
    expect(resolvePageFromLocation(null)).toBe('dashboard');

    expect(isKnownLocation({ pathname: '/' })).toBe(true);
    expect(isKnownLocation({ pathname: '/index.html' })).toBe(true);
    expect(isKnownLocation({ pathname: '/lecons/' })).toBe(true);
    expect(isKnownLocation({ pathname: '/verbes-irreguliers/index.html' })).toBe(true);
    expect(isKnownLocation(null)).toBe(true);
    expect(isKnownLocation({ pathname: '/route-inconnue' })).toBe(false);
    expect(isKnownLocation({ pathname: '/404.html' })).toBe(false);
    expect(isKnownLocation({ pathname: '/lecons/inconnu' })).toBe(false);

    // Legacy hash URL preserves search query via replaceState
    window.history.replaceState(null, '', '/?utm_source=test#verbs');
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    syncInitialLocation(resolvePageFromLocation(window.location));
    expect(replaceSpy).toHaveBeenCalledWith(
      { page: 'verbs' },
      '',
      '/verbes-irreguliers?utm_source=test',
    );
    expect(window.location.pathname).toBe('/verbes-irreguliers');
    expect(window.location.search).toBe('?utm_source=test');
    expect(window.location.hash).toBe('');

    // Already-canonical path does not trigger replaceState
    replaceSpy.mockClear();
    syncInitialLocation('verbs');
    expect(replaceSpy).not.toHaveBeenCalled();

    // Known non-canonical path normalizes to canonical path preserving search query and non-route hash
    window.history.replaceState(null, '', '/lecons/?ref=1#section');
    replaceSpy.mockClear();
    syncInitialLocation(resolvePageFromLocation(window.location));
    expect(replaceSpy).toHaveBeenCalledWith({ page: 'lessons' }, '', '/lecons?ref=1#section');
    expect(window.location.pathname).toBe('/lecons');
    expect(window.location.search).toBe('?ref=1');
    expect(window.location.hash).toBe('#section');

    // Unknown path keeps the requested URL unchanged without rewriting to /
    window.history.replaceState(null, '', '/inconnue?ref=1#section');
    replaceSpy.mockClear();
    syncInitialLocation(resolvePageFromLocation(window.location));
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/inconnue');
    expect(window.location.search).toBe('?ref=1');
    expect(window.location.hash).toBe('#section');
    replaceSpy.mockRestore();

    // Pre-existing head tags are updated via setAttribute (never duplicated)
    document.head.innerHTML = `
      <meta name="description" content="old" />
      <meta name="robots" content="index, follow" />
      <link rel="canonical" href="https://conjumastery.vercel.app/" />
    `;
    window.history.replaceState(null, '', '/');
    const pushSpy = vi.spyOn(window.history, 'pushState');
    navigateTo('verbs');
    const verbsRoute = getRouteByPage('verbs');
    expect(pushSpy).toHaveBeenCalledWith({ page: 'verbs' }, '', '/verbes-irreguliers');
    expect(window.location.pathname).toBe('/verbes-irreguliers');
    expect(document.title).toBe(verbsRoute.title);
    expect(document.querySelectorAll('meta[name="description"]')).toHaveLength(1);
    expect(document.querySelector('meta[name="description"]').getAttribute('content')).toBe(
      verbsRoute.description,
    );
    expect(document.querySelector('meta[name="robots"]').getAttribute('content')).toBe(
      'index, follow',
    );
    expect(document.querySelector('link[rel="canonical"]').getAttribute('href')).toBe(
      getCanonicalUrl(verbsRoute),
    );
    expect(document.querySelector('meta[property="og:title"]').getAttribute('content')).toBe(
      verbsRoute.title,
    );
    expect(document.querySelector('meta[property="og:url"]').getAttribute('content')).toBe(
      getCanonicalUrl(verbsRoute),
    );
    expect(document.querySelector('meta[name="twitter:description"]').getAttribute('content')).toBe(
      verbsRoute.description,
    );

    // Navigating to the same path does not push a duplicate history entry
    pushSpy.mockClear();
    navigateTo('verbs');
    expect(pushSpy).not.toHaveBeenCalled();

    // updateHistory: false updates view and metadata without pushing history
    navigateTo('settings', { updateHistory: false });
    expect(pushSpy).not.toHaveBeenCalled();
    expect(document.querySelector('meta[name="robots"]').getAttribute('content')).toBe(
      'noindex, follow',
    );

    // Unknown page does not push history
    navigateTo('future-page');
    expect(pushSpy).not.toHaveBeenCalled();

    // popstate (browser back/forward) syncs view and title without pushing
    window.history.replaceState({ page: 'lessons' }, '', '/lecons');
    window.dispatchEvent(new Event('popstate'));
    expect(document.getElementById('page-lessons').classList.contains('active')).toBe(true);
    expect(document.getElementById('pageTitle').textContent).toBe('Leçons');
    expect(document.title).toBe(getRouteByPage('lessons').title);
    expect(pushSpy).not.toHaveBeenCalled();
    pushSpy.mockRestore();

    // Legacy hashchange converts to clean path via replaceState; unknown hash is ignored
    window.history.replaceState(null, '', '/lecons#not-a-page');
    window.dispatchEvent(new Event('hashchange'));
    expect(window.location.pathname).toBe('/lecons');

    window.history.replaceState(null, '', '/?utm=2#settings');
    window.dispatchEvent(new Event('hashchange'));
    expect(window.location.pathname).toBe('/parametres');
    expect(window.location.search).toBe('?utm=2');
    expect(window.location.hash).toBe('');
    expect(document.getElementById('page-settings').classList.contains('active')).toBe(true);
    expect(document.getElementById('pageTitle').textContent).toBe('Paramètres');
  });

  it('preserves 404 URL and noindex metadata without canonical for unknown paths, and restores route metadata on navigation', () => {
    document.head.innerHTML = `
      <meta name="description" content="Accueil" />
      <meta name="robots" content="index, follow" />
      <link rel="canonical" href="https://conjumastery.vercel.app/" />
      <meta property="og:url" content="https://conjumastery.vercel.app/" />
    `;
    window.history.replaceState(null, '', '/inconnue?ref=404#details');
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    const pushSpy = vi.spyOn(window.history, 'pushState');

    const initialPage = resolvePageFromLocation(window.location);
    const notFound = !isKnownLocation(window.location);
    syncInitialLocation(initialPage);
    navigateTo(initialPage, { updateHistory: false, notFound });

    expect(replaceSpy).not.toHaveBeenCalled();
    expect(pushSpy).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/inconnue');
    expect(window.location.search).toBe('?ref=404');
    expect(window.location.hash).toBe('#details');
    expect(document.getElementById('page-dashboard').classList.contains('active')).toBe(true);
    expect(document.title).toBe(NOT_FOUND_META.title);
    expect(document.querySelector('meta[name="description"]').getAttribute('content')).toBe(
      NOT_FOUND_META.description,
    );
    expect(document.querySelector('meta[name="robots"]').getAttribute('content')).toBe(
      NOT_FOUND_META.robots,
    );
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.querySelector('meta[property="og:url"]')).toBeNull();
    expect(document.querySelector('meta[property="og:title"]').getAttribute('content')).toBe(
      NOT_FOUND_META.title,
    );
    expect(document.querySelector('meta[name="twitter:description"]').getAttribute('content')).toBe(
      NOT_FOUND_META.description,
    );

    // hashchange on an unknown path does not rewrite the 404 URL into a known route
    replaceSpy.mockRestore();
    window.history.replaceState(null, '', '/inconnue#settings');
    const hashReplaceSpy = vi.spyOn(window.history, 'replaceState');
    window.dispatchEvent(new Event('hashchange'));
    expect(hashReplaceSpy).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/inconnue');
    expect(document.querySelector('meta[name="robots"]').getAttribute('content')).toBe(
      NOT_FOUND_META.robots,
    );
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();

    // Navigating explicitly to dashboard leaves the 404 URL and restores canonical metadata
    navigateTo('dashboard');
    const homeRoute = getRouteByPage('dashboard');
    expect(pushSpy).toHaveBeenCalledWith({ page: 'dashboard' }, '', '/');
    expect(window.location.pathname).toBe('/');
    expect(document.title).toBe(homeRoute.title);
    expect(document.querySelector('meta[name="robots"]').getAttribute('content')).toBe(
      'index, follow',
    );
    expect(document.querySelector('link[rel="canonical"]').getAttribute('href')).toBe(
      getCanonicalUrl(homeRoute),
    );
    expect(document.querySelector('meta[property="og:url"]').getAttribute('content')).toBe(
      getCanonicalUrl(homeRoute),
    );

    // Browser back to an unknown path restores 404 metadata and drops canonical/og:url
    hashReplaceSpy.mockRestore();
    pushSpy.mockClear();
    window.history.replaceState(null, '', '/inconnue');
    window.dispatchEvent(new Event('popstate'));
    expect(pushSpy).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/inconnue');
    expect(document.title).toBe(NOT_FOUND_META.title);
    expect(document.querySelector('meta[name="robots"]').getAttribute('content')).toBe(
      NOT_FOUND_META.robots,
    );
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.querySelector('meta[property="og:url"]')).toBeNull();

    // Explicit notFound option never pushes history even when updateHistory is left at default true
    navigateTo('dashboard', { notFound: true });
    expect(pushSpy).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/inconnue');
    pushSpy.mockRestore();
  });

  it('intercepts plain left clicks on anchor links, ignores modified clicks, and skips Space on links', () => {
    const link = document.createElement('a');
    link.className = 'nav-item';
    link.href = '/lecons';
    link.dataset.page = 'lessons';
    document.getElementById('sidebar').appendChild(link);

    const MouseEventCtor = window.MouseEvent;
    for (const init of [
      { button: 1 },
      { button: 0, ctrlKey: true },
      { button: 0, metaKey: true },
      { button: 0, shiftKey: true },
      { button: 0, altKey: true },
    ]) {
      const ev = new MouseEventCtor('click', { bubbles: true, cancelable: true, ...init });
      link.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(false);
    }
    expect(mocks.renderLessons).not.toHaveBeenCalled();

    // Plain left click intercepts navigation and calls preventDefault
    const plain = new MouseEventCtor('click', { bubbles: true, cancelable: true, button: 0 });
    link.dispatchEvent(plain);
    expect(plain.defaultPrevented).toBe(true);
    expect(mocks.renderLessons).toHaveBeenCalledOnce();
    expect(window.location.pathname).toBe('/lecons');

    // Space and Enter on native <a href> do not trigger synthetic click
    const clickSpy = vi.fn();
    link.addEventListener('click', clickSpy);
    const spaceEv = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    link.dispatchEvent(spaceEv);
    expect(spaceEv.defaultPrevented).toBe(false);
    expect(clickSpy).not.toHaveBeenCalled();

    const enterEv = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    link.dispatchEvent(enterEv);
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it('marks sidebar inert while modal is open, cancels focus timer on immediate close, and closes mobile drawer on desktop resize', () => {
    vi.useFakeTimers();
    try {
      const sidebar = document.getElementById('sidebar');
      const modalContent = document.getElementById('modalContent');
      const modalBtn = document.createElement('button');
      modalBtn.textContent = 'Close';
      const focusSpy = vi.spyOn(modalBtn, 'focus');
      modalContent.appendChild(modalBtn);

      openModal();
      expect(sidebar.hasAttribute('inert')).toBe(true);
      expect(sidebar.getAttribute('aria-hidden')).toBe('true');

      closeModalDirect();
      expect(sidebar.hasAttribute('inert')).toBe(false);
      expect(sidebar.hasAttribute('aria-hidden')).toBe(false);

      vi.advanceTimersByTime(100);
      expect(focusSpy).not.toHaveBeenCalled();

      // Open mobile drawer and resize back to desktop width
      window.innerWidth = 600;
      sidebar.classList.add('open');
      window.innerWidth = 1024;
      window.dispatchEvent(new Event('resize'));
      expect(sidebar.classList.contains('open')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('forwards data-module-index to renderLessons and prevents newline on Enter in exerciseInput textarea', () => {
    const nextCard = document.createElement('div');
    nextCard.dataset.page = 'lessons';
    nextCard.dataset.moduleIndex = '2';
    document.body.appendChild(nextCard);

    nextCard.click();
    expect(mocks.renderLessons).toHaveBeenCalledWith(2);

    const textarea = document.createElement('textarea');
    textarea.id = 'exerciseInput';
    document.body.appendChild(textarea);
    const enterEvent = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    textarea.dispatchEvent(enterEvent);
    expect(enterEvent.defaultPrevented).toBe(true);
    expect(mocks.validateExercise).toHaveBeenCalled();
  });

  it('does not throw when Enter or Space keydown is dispatched on window or document', () => {
    const errors = [];
    const onError = (ev) => {
      errors.push(ev.error || ev.message);
      ev.preventDefault();
    };
    window.addEventListener('error', onError);
    try {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: false }));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    } finally {
      window.removeEventListener('error', onError);
    }
    expect(errors).toEqual([]);
  });

  it('setTheme normalizes unknown theme names and does not throw when State.data.settings is frozen', () => {
    State.data = { ...defaultState };
    expect(Object.isFrozen(State.data.settings)).toBe(true);
    expect(() => setTheme('dark')).not.toThrow();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(State.data.settings.theme).toBe('dark');

    setTheme('invalid-theme');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(State.data.settings.theme).toBe('light');
  });

  it('synchronizes #revisionBadge count with due spaced repetition items on navigateTo', () => {
    const badge = document.createElement('span');
    badge.id = 'revisionBadge';
    badge.textContent = '0';
    document.body.appendChild(badge);

    State.data = {
      ...defaultState,
      spacedRepetition: {
        due_1: { nextReview: Date.now() - 10_000, tense: 'present_simple' },
        due_2: { nextReview: Date.now() - 5_000, tense: 'past_simple' },
        future_1: { nextReview: Date.now() + 86_400_000, tense: 'future_will' },
      },
    };

    navigateTo('lessons');
    expect(badge.textContent).toBe('2');
  });
});
