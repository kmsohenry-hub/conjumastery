/**
 * @module persistence/storage
 * @description Gestion de la persistance locale avec support de format versionné (migrations) et assainissement défensif.
 */

import {
  cloneState,
  defaultState,
  MAX_ACTIVITY_LOG_ENTRIES,
  MAX_ERROR_LOG_ENTRIES,
  MAX_SRS_EASE,
  MAX_SRS_INTERVAL_MINUTES,
} from '../state/store.js';

export const STORAGE_VERSION = 1;

/**
 * Migre un état stocké vers la version courante.
 * @param {any} raw
 * @returns {Object}
 */
export function migrateState(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return cloneState(defaultState);
  }

  // Si l'objet possède un champ version et un conteneur data
  let version = 0;
  let data = raw;

  if (typeof raw.version === 'number' && raw.data && typeof raw.data === 'object') {
    version = raw.version;
    data = raw.data;
  }

  // Version future inconnue : ne pas écraser ni risquer d'altérer avec un schéma ancien
  if (version > STORAGE_VERSION) {
    console.warn(`Future storage version detected (${version}), using as-is with fallback`);
    return sanitizeState(data);
  }

  // Pipeline de migration séquentielle :
  // Si version === 0 (format historique non versionné) -> rehausser vers version 1
  if (version === 0) {
    data = sanitizeState(data);
  }

  return sanitizeState(data);
}

/**
 * Assainit structurellement un objet d'état pour garantir l'absence de nullité sur les sous-arbres essentiels.
 * @param {any} candidate
 * @returns {Object}
 */
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function toSafeNonNegInt(value, fallback = 0, min = 0) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < min) return fallback;
  return Math.floor(num);
}

function sanitizePlainObject(defaultVal, candidateVal) {
  const clean = { ...defaultVal };
  for (const [k, v] of Object.entries(candidateVal)) {
    if (!FORBIDDEN_KEYS.has(k)) {
      clean[k] = v;
    }
  }
  return clean;
}

function sanitizeTenseStatsMap(rawMap) {
  const clean = {};
  for (const [k, v] of Object.entries(rawMap)) {
    if (FORBIDDEN_KEYS.has(k) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
    const correct = toSafeNonNegInt(v.correct, 0, 0);
    const total = Math.max(correct, toSafeNonNegInt(v.total, 0, 0));
    clean[k] = { correct, total };
  }
  return clean;
}

function sanitizeSpacedRepetitionMap(rawMap) {
  const clean = {};
  for (const [k, v] of Object.entries(rawMap)) {
    if (FORBIDDEN_KEYS.has(k) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
    const rawInterval = Number(v.interval);
    const interval = Number.isFinite(rawInterval)
      ? Math.min(MAX_SRS_INTERVAL_MINUTES, Math.max(1, Math.round(rawInterval)))
      : 1;
    const rawEase = Number(v.ease);
    const ease = Number.isFinite(rawEase)
      ? Number(Math.min(MAX_SRS_EASE, Math.max(1.3, rawEase)).toFixed(2))
      : 2.5;
    const rawNextReview = Number(v.nextReview);
    const nextReview = Number.isFinite(rawNextReview) && rawNextReview >= 0 ? rawNextReview : 0;
    const errors = toSafeNonNegInt(v.errors, 0, 0);
    clean[k] = { interval, nextReview, ease, errors };
  }
  return clean;
}

export function sanitizeState(candidate) {
  const base = cloneState(defaultState);
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return base;
  }

  const sanitized = { ...base };

  for (const [key, defaultVal] of Object.entries(base)) {
    const val = candidate[key];
    if (val === undefined || val === null) {
      sanitized[key] = defaultVal;
    } else if (Array.isArray(defaultVal)) {
      sanitized[key] = Array.isArray(val) ? val : defaultVal;
    } else if (typeof defaultVal === 'object') {
      sanitized[key] =
        typeof val === 'object' && !Array.isArray(val)
          ? sanitizePlainObject(defaultVal, val)
          : defaultVal;
    } else {
      sanitized[key] = val;
    }
  }

  // Invariants mathématiques et d'intégrité
  sanitized.xp = toSafeNonNegInt(sanitized.xp, 0, 0);
  sanitized.level = toSafeNonNegInt(sanitized.level, 1, 1);
  sanitized.daysStreak = toSafeNonNegInt(sanitized.daysStreak, 0, 0);
  sanitized.currentStreak = toSafeNonNegInt(sanitized.currentStreak, 0, 0);
  sanitized.bestStreak = Math.max(
    toSafeNonNegInt(sanitized.bestStreak, 0, 0),
    sanitized.currentStreak,
  );
  sanitized.tenseStats = sanitizeTenseStatsMap(sanitized.tenseStats);

  let sumTenseCorrect = 0;
  let sumTenseTotal = 0;
  for (const stats of Object.values(sanitized.tenseStats)) {
    sumTenseCorrect += stats.correct;
    sumTenseTotal += stats.total;
  }

  sanitized.correctAnswers = Math.max(
    toSafeNonNegInt(sanitized.correctAnswers, 0, 0),
    sumTenseCorrect,
  );
  sanitized.incorrectAnswers = Math.max(
    toSafeNonNegInt(sanitized.incorrectAnswers, 0, 0),
    Math.max(0, sumTenseTotal - sumTenseCorrect),
  );
  sanitized.totalExercises = Math.max(
    toSafeNonNegInt(sanitized.totalExercises, 0, 0),
    sumTenseTotal,
    sanitized.correctAnswers + sanitized.incorrectAnswers,
  );
  if (
    sanitized.lastActiveDate !== null &&
    (typeof sanitized.lastActiveDate !== 'string' ||
      !Number.isFinite(Date.parse(sanitized.lastActiveDate)))
  ) {
    sanitized.lastActiveDate = null;
  }
  sanitized.completedLessons = Array.from(
    new Set(sanitized.completedLessons.filter((item) => typeof item === 'string')),
  );
  sanitized.favorites = Array.from(
    new Set(sanitized.favorites.filter((item) => typeof item === 'string')),
  );
  sanitized.spacedRepetition = sanitizeSpacedRepetitionMap(sanitized.spacedRepetition);
  sanitized.errorLog = sanitized.errorLog
    .filter(
      (entry) =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        !Array.isArray(entry) &&
        typeof entry.tenseId === 'string' &&
        entry.tenseId.length > 0 &&
        !FORBIDDEN_KEYS.has(entry.tenseId),
    )
    .map((entry) => ({
      tenseId: entry.tenseId,
      date: typeof entry.date === 'string' ? entry.date : new Date().toISOString(),
    }))
    .slice(-MAX_ERROR_LOG_ENTRIES);
  sanitized.activityLog = sanitized.activityLog
    .filter(
      (entry) =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        !Array.isArray(entry) &&
        Number.isFinite(Number(entry.xp)),
    )
    .map((entry) => ({
      date: typeof entry.date === 'string' ? entry.date : new Date().toISOString(),
      xp: toSafeNonNegInt(entry.xp, 0, 0),
    }))
    .slice(-MAX_ACTIVITY_LOG_ENTRIES);
  sanitized.settings.theme = sanitized.settings.theme === 'dark' ? 'dark' : 'light';

  return sanitized;
}

/**
 * Charge l'état depuis le localStorage en appliquant assainissement et migrations.
 * @param {string} key
 * @returns {Object|null}
 */
export function loadState(key) {
  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      return migrateState(parsed);
    }
  } catch (e) {
    console.error(`Failed to load state for key: ${key}`, e);
  }
  return null;
}

/**
 * Sauvegarde l'état dans le localStorage sous format versionné.
 * @param {string} key
 * @param {Object} state
 * @param {number} [version=STORAGE_VERSION]
 * @returns {boolean} Indique si la sauvegarde locale a réussi
 */
export function saveState(key, state, version = STORAGE_VERSION) {
  try {
    const payload = {
      version,
      data: state,
    };
    localStorage.setItem(key, JSON.stringify(payload));
    return true;
  } catch (e) {
    console.error(`Failed to save state for key: ${key}`, e);
    return false;
  }
}
