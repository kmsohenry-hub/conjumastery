import {
  isKnownLocation,
  navigateTo,
  resolvePageFromLocation,
  syncInitialLocation,
  toggleSidebar,
  toggleTheme,
  setTheme,
  openModal,
  closeModal,
  closeModalDirect,
} from './src/ui/navigation.js';
import { answerMatches, normalizeAnswer } from './src/core/exercises/validation.js';
import { APP_DATA } from './src/data/index.js';
import ExerciseEngineObj from './src/core/exercises/ExerciseEngine.js';
import { escapeHtml, sanitizeInput } from './src/core/security.js';

import { showToast } from './src/ui/utils/toast.js';
import { launchConfetti } from './src/ui/utils/confetti.js';
import { NotificationManager } from './src/ui/utils/notifications.js';
import { renderDashboard } from './src/ui/pages/dashboard.js';
import {
  renderLessons,
  showModule,
  openLesson,
  openTenseModal,
  openPassiveModal,
  openReportedModal,
  renderTimeline,
} from './src/ui/pages/lessons.js';
import {
  resetExerciseUI,
  startExercise,
  startExerciseForTense,
  selectOption,
  validateExercise,
  skipExercise,
  nextExercise,
  exitExercise,
  finishExercise,
} from './src/ui/pages/exercises.js';
import {
  renderTestSetup,
  startTest,
  validateTestAnswer,
  nextTestQuestion,
  finishTest,
  selectOption as selectTestOption,
} from './src/ui/pages/test.js';
import { renderTenses, showTenseCategory, showComparison } from './src/ui/pages/tenses.js';
import { renderVerbs, filterVerbs, toggleVerbCard } from './src/ui/pages/verbs.js';
import { renderRevision, startRevisionSession } from './src/ui/pages/reviews.js';
import { renderWeakpoints } from './src/ui/pages/weakpoints.js';
import { performGlobalSearch } from './src/ui/pages/search.js';
import { renderFavorites, toggleFav } from './src/ui/pages/favorites.js';
import { renderStats } from './src/ui/pages/stats.js';

// ============================================================
// 1. STATE MANAGEMENT
// ============================================================

import { State } from './src/core/state/State.js';
import { defaultState, MAX_SRS_EASE, MAX_SRS_INTERVAL_MINUTES } from './src/core/state/store.js';
import { getLessonProgress } from './src/core/progression.js';

// ============================================================
// 2. EXERCISE ENGINE & IMPORT VALIDATION
// ============================================================

const ExerciseEngine = ExerciseEngineObj;
const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function cleanNumber(value, fallback = 0, min = 0) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min ? value : fallback;
}

function cleanInt(value, fallback = 0, min = 0) {
  return Math.floor(cleanNumber(value, fallback, min));
}

function cleanCompletedLessons(value) {
  if (!Array.isArray(value)) return [];
  const validLessonIds = new Set(
    APP_DATA.modules.flatMap((mod) => mod.lessons.map((lesson) => lesson.id)),
  );
  return Array.from(
    new Set(value.filter((item) => typeof item === 'string' && validLessonIds.has(item))),
  );
}

function cleanFavorites(value) {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value.filter((item) => {
        if (typeof item !== 'string') return false;
        if (APP_DATA.tensesById[item]) return true;
        if (!item.startsWith('verb_')) return false;
        return Boolean(APP_DATA.verbsByBase[item.slice('verb_'.length)]);
      }),
    ),
  );
}

function cleanLastActiveDate(value) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value).toDateString();
}

function isRecognizedTopicId(topicId) {
  return Boolean(APP_DATA.tensesById[topicId] || APP_DATA.specialTopicsById?.[topicId]);
}

function cleanTenseStats(value) {
  if (!isPlainObject(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      // Imported backups are untrusted; only data IDs that the UI recognizes may be rendered.
      .filter(([tenseId, stats]) => isRecognizedTopicId(tenseId) && isPlainObject(stats))
      .map(([tenseId, stats]) => [
        tenseId,
        {
          correct: cleanInt(stats.correct),
          total: cleanInt(stats.total),
        },
      ])
      .filter(([, stats]) => stats.total >= stats.correct),
  );
}

function cleanSpacedRepetition(value) {
  if (!isPlainObject(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .filter(([tenseId, data]) => isRecognizedTopicId(tenseId) && isPlainObject(data))
      .map(([tenseId, data]) => [
        tenseId,
        {
          interval: Math.min(
            MAX_SRS_INTERVAL_MINUTES,
            Math.round(cleanNumber(data.interval, 1, 1)),
          ),
          nextReview: cleanNumber(data.nextReview, Date.now(), 0),
          ease: Number(Math.min(MAX_SRS_EASE, cleanNumber(data.ease, 2.5, 1.3)).toFixed(2)),
          errors: Math.floor(cleanNumber(data.errors)),
        },
      ]),
  );
}

function cleanErrorLog(value) {
  return Array.isArray(value)
    ? value
        .filter((entry) => isPlainObject(entry) && isRecognizedTopicId(entry.tenseId))
        .map((entry) => ({
          tenseId: entry.tenseId,
          date:
            typeof entry.date === 'string' && Number.isFinite(Date.parse(entry.date))
              ? entry.date
              : new Date().toISOString(),
        }))
        .slice(-100)
    : [];
}

function cleanActivityLog(value) {
  return Array.isArray(value)
    ? value
        .filter(
          (entry) =>
            isPlainObject(entry) &&
            typeof entry.date === 'string' &&
            Number.isFinite(entry.xp) &&
            entry.xp >= 0 &&
            Number.isFinite(Date.parse(entry.date)),
        )
        .map((entry) => ({
          date: entry.date,
          xp: Math.floor(entry.xp),
        }))
        .slice(-100)
    : [];
}

export function validateImportedState(raw) {
  if (!isPlainObject(raw)) throw new Error('Invalid backup format');
  const data = isPlainObject(raw.data) ? raw.data : raw;
  const settings = isPlainObject(data.settings) ? data.settings : {};
  const tenseStats = cleanTenseStats(data.tenseStats);

  let tenseCorrectSum = 0;
  let tenseTotalSum = 0;
  for (const s of Object.values(tenseStats)) {
    tenseCorrectSum += s.correct;
    tenseTotalSum += s.total;
  }

  const rawCorrect = cleanInt(data.correctAnswers);
  const rawIncorrect = cleanInt(data.incorrectAnswers);
  const rawTotal = cleanInt(data.totalExercises);
  const currentStreak = cleanInt(data.currentStreak);
  const bestStreak = Math.max(cleanInt(data.bestStreak), currentStreak);

  const correctAnswers = Math.max(rawCorrect, tenseCorrectSum);
  const incorrectAnswers = Math.max(rawIncorrect, Math.max(0, tenseTotalSum - tenseCorrectSum));
  const totalExercises = Math.max(rawTotal, tenseTotalSum, correctAnswers + incorrectAnswers);

  return {
    ...defaultState,
    xp: cleanInt(data.xp),
    level: cleanInt(data.level, defaultState.level, 1),
    totalExercises,
    correctAnswers,
    incorrectAnswers,
    bestStreak,
    currentStreak,
    daysStreak: cleanInt(data.daysStreak),
    lastActiveDate: cleanLastActiveDate(data.lastActiveDate),
    completedLessons: cleanCompletedLessons(data.completedLessons),
    tenseStats,
    errorLog: cleanErrorLog(data.errorLog),
    activityLog: cleanActivityLog(data.activityLog),
    favorites: cleanFavorites(data.favorites),
    spacedRepetition: cleanSpacedRepetition(data.spacedRepetition),
    settings: { theme: settings.theme === 'dark' ? 'dark' : 'light' },
  };
}

// ============================================================
// 19. SETTINGS FUNCTIONS
// ============================================================

function exportData() {
  const payload = {
    version: 1,
    data: State.data,
  };
  const data = JSON.stringify(payload, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `conjumaster_backup_${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('📤 Données exportées avec succès', 'success');
}

export function handleImportFile(file) {
  if (!file) return;
  if (typeof file.size === 'number' && file.size > MAX_IMPORT_FILE_BYTES) {
    showToast('❌ Fichier trop volumineux (max 2 Mo)', 'error');
    return;
  }
  const reader = new FileReader();
  reader.onerror = () => {
    showToast('❌ Impossible de lire le fichier', 'error');
  };
  reader.onload = (ev) => {
    try {
      const data = validateImportedState(JSON.parse(ev.target.result));
      State.resetSessionPromotions();
      State.data = data;
      setTheme(data.settings.theme);
      updateUI();
      showToast('📥 Données importées avec succès', 'success');
    } catch {
      showToast('❌ Fichier invalide', 'error');
    }
  };
  reader.readAsText(file);
}

function importData() {
  const fileInput = document.getElementById('importFile');
  if (fileInput) {
    fileInput.click();
    return;
  }
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.onchange = (e) => handleImportFile(e.target.files?.[0]);
  input.click();
}

function confirmReset() {
  const modal = document.getElementById('modalContent');
  if (!modal) {
    resetProgress();
    return;
  }
  modal.innerHTML = `
    <div class="modal-header">
      <div>
        <div class="modal-title" id="modalTitle">⚠️ Réinitialiser la progression ?</div>
      </div>
      <button type="button" class="modal-close" data-action="close-modal" aria-label="Fermer">✕</button>
    </div>
    <div class="explain-block">
      <p>Cette action effacera définitivement vos XP, niveaux, leçons validées, statistiques, favoris et historiques de révision.</p>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn btn-outline" id="cancelResetBtn" data-action="close-modal">Annuler</button>
      <button type="button" class="btn btn-accent" id="confirmResetBtn" data-action="confirm-reset-execute">Confirmer la réinitialisation</button>
    </div>`;
  openModal();
}

function executeResetProgress() {
  State.reset();
  setTheme(State.data.settings?.theme === 'dark' ? 'dark' : 'light');
  closeModalDirect();
  navigateTo('dashboard');
  showToast('🔄 Progression réinitialisée', 'info');
}

function resetProgress() {
  if (
    confirm(
      '⚠️ Êtes-vous sûr de vouloir réinitialiser toute votre progression ? Cette action est irréversible.',
    )
  ) {
    State.reset();
    setTheme(State.data.settings?.theme === 'dark' ? 'dark' : 'light');
    navigateTo('dashboard');
  }
}

// ============================================================
// 20. UI UPDATE
// ============================================================

function updateUI() {
  const d = State.data;
  const headerXP = document.getElementById('headerXP');
  if (headerXP) headerXP.textContent = d.xp;
  const headerLevel = document.getElementById('headerLevel');
  if (headerLevel) headerLevel.textContent = d.level;
  const sidebarLevel = document.getElementById('sidebarLevel');
  if (sidebarLevel) sidebarLevel.textContent = d.level;
  const displayXP = Math.max(0, Math.min(100, d.xp - (d.level - 1) * 100));
  const sidebarXP = document.getElementById('sidebarXP');
  if (sidebarXP) sidebarXP.textContent = `${displayXP} / 100 XP`;
  const sidebarXPBar = document.getElementById('sidebarXPBar');
  if (sidebarXPBar) sidebarXPBar.style.width = `${displayXP}%`;
  const streakCount = document.getElementById('streakCount');
  if (streakCount) streakCount.textContent = d.daysStreak;
  const streakPlural = document.getElementById('streakPlural');
  if (streakPlural) streakPlural.textContent = d.daysStreak > 1 ? 's' : '';

  // Update revision badge
  const queue = State.getReviewQueue();
  const badge = document.getElementById('revisionBadge');
  if (badge) badge.textContent = queue.length;
  const lessonsBadge = document.getElementById('lessonsBadge');
  if (lessonsBadge) {
    let incomplete = 0;
    APP_DATA.modules.forEach((mod) =>
      mod.lessons.forEach((l) => {
        if (!getLessonProgress(d, l).isMastered) incomplete++;
      }),
    );
    lessonsBadge.textContent = incomplete;
  }
}

// ============================================================
// 4. INITIALIZATION
// ============================================================

let saveErrorListenerBound = false;

export function init() {
  State.init();
  const irregularVerbCount = document.getElementById('irregularVerbCount');
  if (irregularVerbCount) {
    irregularVerbCount.textContent = String(APP_DATA.irregularVerbs.length);
  }
  const importFileInput = document.getElementById('importFile');
  if (importFileInput && !importFileInput.dataset.bound) {
    importFileInput.dataset.bound = 'true';
    importFileInput.addEventListener('change', (e) => {
      handleImportFile(e.target.files?.[0]);
      e.target.value = '';
    });
  }
  NotificationManager.init();
  if (!saveErrorListenerBound) {
    saveErrorListenerBound = true;
    window.addEventListener('conjumaster:save-error', () => {
      showToast('⚠️ Espace de stockage saturé : échec de sauvegarde locale', 'warning');
    });
  }
  updateUI();
  const initialPage = resolvePageFromLocation(window.location);
  const notFound = !isKnownLocation(window.location);
  syncInitialLocation(initialPage);
  navigateTo(initialPage, { updateHistory: false, notFound });

  // Apply saved theme
  setTheme(State.data.settings.theme === 'dark' ? 'dark' : 'light');
}

window.APP_DATA = APP_DATA;
window.State = State;
window.ExerciseEngine = ExerciseEngine;
window.escapeHtml = escapeHtml;
window.sanitizeInput = sanitizeInput;
window.updateUI = updateUI;
window.NotificationManager = NotificationManager;
window.showModule = showModule;
window.openLesson = openLesson;
window.openTenseModal = openTenseModal;
window.openPassiveModal = openPassiveModal;
window.openReportedModal = openReportedModal;
window.startExercise = startExercise;
window.startExerciseForTense = startExerciseForTense;
window.selectOption = selectOption;
window.validateExercise = validateExercise;
window.skipExercise = skipExercise;
window.nextExercise = nextExercise;
window.exitExercise = exitExercise;
window.startTest = startTest;
window.selectTestOption = selectTestOption;
window.validateTestAnswer = validateTestAnswer;
window.nextTestQuestion = nextTestQuestion;
window.showTenseCategory = showTenseCategory;
window.filterVerbs = filterVerbs;
window.toggleVerbCard = toggleVerbCard;
window.showComparison = showComparison;
window.startRevisionSession = startRevisionSession;
window.performGlobalSearch = performGlobalSearch;
window.toggleFav = toggleFav;
window.showToast = showToast;
window.launchConfetti = launchConfetti;
window.navigateTo = navigateTo;
window.openModal = openModal;
window.closeModal = closeModal;
window.renderTimeline = renderTimeline;
window.answerMatches = answerMatches;
window.normalizeAnswer = normalizeAnswer;
window.renderDashboard = renderDashboard;
window.renderLessons = renderLessons;
window.resetExerciseUI = resetExerciseUI;
window.renderTestSetup = renderTestSetup;
window.renderTenses = renderTenses;
window.renderVerbs = renderVerbs;
window.renderRevision = renderRevision;
window.renderWeakpoints = renderWeakpoints;
window.renderFavorites = renderFavorites;
window.renderStats = renderStats;
window.finishTest = finishTest;
window.finishExercise = finishExercise;
window.toggleTheme = toggleTheme;
window.toggleSidebar = toggleSidebar;
window.setTheme = setTheme;
window.confirmReset = confirmReset;
window.executeResetProgress = executeResetProgress;
window.resetProgress = resetProgress;
window.importData = importData;
window.exportData = exportData;
window.handleImportFile = handleImportFile;
window.closeModalDirect = closeModalDirect;

// Start the app
document.addEventListener('DOMContentLoaded', init);

export {
  APP_DATA,
  State,
  ExerciseEngine,
  NotificationManager,
  showModule,
  openLesson,
  openTenseModal,
  openPassiveModal,
  openReportedModal,
  startExercise,
  startExerciseForTense,
  selectOption,
  validateExercise,
  skipExercise,
  nextExercise,
  exitExercise,
  startTest,
  validateTestAnswer,
  nextTestQuestion,
  showTenseCategory,
  filterVerbs,
  toggleVerbCard,
  showComparison,
  startRevisionSession,
  performGlobalSearch,
  toggleFav,
  showToast,
  launchConfetti,
  navigateTo,
  closeModal,
  confirmReset,
  executeResetProgress,
  answerMatches,
  normalizeAnswer,
};
