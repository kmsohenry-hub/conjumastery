import { navigateTo } from '../navigation.js';
import { answerMatches, checkAmericanEnglishUsage } from '../../core/exercises/validation.js';
import ExerciseEngine from '../../core/exercises/ExerciseEngine.js';
import { State } from '../../core/state/State.js';
import { APP_DATA } from '../../data/index.js';
import { escapeHtml, sanitizeInput } from '../../core/security.js';
import { launchConfetti } from '../utils/confetti.js';
import { showToast } from '../utils/toast.js';
import { UNLOCK_THRESHOLD, getOrderedLessons } from '../../core/progression.js';

let selectedOptionIndex = -1;
let currentOptionButtons = [];
let pendingExerciseTimer = null;
let pendingExerciseFocusTimer = null;

function clearPendingExerciseTimer() {
  if (pendingExerciseTimer) {
    clearTimeout(pendingExerciseTimer);
    pendingExerciseTimer = null;
  }
  if (pendingExerciseFocusTimer) {
    clearTimeout(pendingExerciseFocusTimer);
    pendingExerciseFocusTimer = null;
  }
}

function clearModeCardFocusState() {
  const selector = document.getElementById('exerciseModeSelector');
  if (!selector) {
    return;
  }
  if (typeof selector.querySelectorAll === 'function') {
    selector.querySelectorAll('.mode-card').forEach((card) => {
      card.classList?.remove('active', 'selected');
    });
  }
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  if (
    active &&
    typeof selector.contains === 'function' &&
    selector.contains(active) &&
    typeof active.blur === 'function'
  ) {
    active.blur();
  }
}

const DIFFICULTY_LABELS = {
  beginner: 'Débutant',
  intermediate: 'Intermédiaire',
  advanced: 'Avancé',
  expert: 'Expert',
};

export function resetExerciseUI() {
  clearPendingExerciseTimer();
  clearModeCardFocusState();
  selectedOptionIndex = -1;
  currentOptionButtons = [];
  document.getElementById('exerciseModeSelector').style.display = 'block';
  document.getElementById('exerciseArea').style.display = 'none';
}

export function restartExercise() {
  const cfg = ExerciseEngine.sessionConfig;
  if (cfg) {
    startExercise(
      cfg.mode,
      cfg.tenseFilter,
      cfg.difficulty,
      cfg.count,
      cfg.lessonId,
      cfg.isRevision,
    );
  } else {
    startExercise(
      ExerciseEngine.currentMode || 'mixed',
      ExerciseEngine.currentTenseFilter,
      ExerciseEngine.currentDifficulty || 'intermediate',
      ExerciseEngine.currentCount || 10,
      ExerciseEngine.currentLessonId || null,
      ExerciseEngine.isRevision || false,
    );
  }
}

export function startExercise(
  mode,
  tenseFilter,
  difficulty,
  count,
  lessonId = null,
  isRevision = false,
) {
  clearPendingExerciseTimer();
  clearModeCardFocusState();
  const cfg = ExerciseEngine.sessionConfig;
  const inheritPreviousConfig = mode === undefined;
  const resolvedMode = mode ?? cfg?.mode ?? ExerciseEngine.currentMode ?? 'mixed';
  const resolvedLessonId = lessonId ?? (inheritPreviousConfig ? cfg?.lessonId : null);
  const resolvedIsRevision =
    isRevision || (inheritPreviousConfig ? Boolean(cfg?.isRevision) : false);

  let resolvedTenseFilter = tenseFilter;
  if (resolvedTenseFilter === undefined || resolvedTenseFilter === null) {
    if (inheritPreviousConfig && cfg && cfg.tenseFilter !== undefined) {
      resolvedTenseFilter = cfg.tenseFilter;
    } else if (inheritPreviousConfig && ExerciseEngine.currentTenseFilter !== undefined) {
      resolvedTenseFilter = ExerciseEngine.currentTenseFilter;
    } else {
      resolvedTenseFilter = resolvedMode === 'mixed' ? [] : null;
    }
  }

  const resolvedDifficulty =
    difficulty || (inheritPreviousConfig && cfg ? cfg.difficulty : 'intermediate');

  const resolvedCount = count || (inheritPreviousConfig && cfg ? cfg.count : 10);

  selectedOptionIndex = -1;
  ExerciseEngine.currentTenseFilter = resolvedTenseFilter;
  ExerciseEngine.currentLessonId = resolvedLessonId;
  ExerciseEngine.isRevision = resolvedIsRevision;
  ExerciseEngine.start(
    resolvedMode,
    resolvedTenseFilter,
    resolvedDifficulty,
    resolvedCount,
    resolvedLessonId,
    resolvedIsRevision,
  );

  const diffEl = document.getElementById('exDifficulty');
  if (diffEl) {
    diffEl.textContent = DIFFICULTY_LABELS[resolvedDifficulty] || DIFFICULTY_LABELS.intermediate;
    diffEl.className = `level-badge level-${DIFFICULTY_LABELS[resolvedDifficulty] ? resolvedDifficulty : 'intermediate'}`;
  }

  document.getElementById('exerciseModeSelector').style.display = 'none';
  document.getElementById('exerciseArea').style.display = 'block';
  document.getElementById('exerciseFeedback').style.display = 'none';
  document.getElementById('exValidateBtn').style.display = 'inline-flex';
  document.getElementById('exNextBtn').style.display = 'none';
  document.getElementById('exSkipBtn').style.display = 'inline-flex';

  const q = ExerciseEngine.getCurrent();
  renderExerciseQuestion(q);
  updateExerciseProgress();
}

export function startExerciseForLesson(lessonId) {
  let targetLesson = null;
  let targetModule = null;
  for (const mod of APP_DATA.modules) {
    const l = mod.lessons.find((item) => item.id === lessonId);
    if (l) {
      targetLesson = l;
      targetModule = mod;
      break;
    }
  }

  if (!targetLesson) {
    console.error(`Lesson not found: ${lessonId}`);
    return;
  }

  const tenseFilter = targetLesson.tenseId ? [targetLesson.tenseId] : [];
  const count = targetLesson.exercises || 10;
  const lessonDifficulty =
    targetLesson.level ||
    targetModule?.level ||
    APP_DATA.tensesById?.[targetLesson.tenseId]?.level ||
    'intermediate';

  clearPendingExerciseTimer();
  navigateTo('exercises');
  pendingExerciseTimer = setTimeout(() => {
    pendingExerciseTimer = null;
    const exercisesPage = document.getElementById('page-exercises');
    if (exercisesPage && !exercisesPage.classList.contains('active')) {
      return;
    }
    startExercise('mixed', tenseFilter, lessonDifficulty, count, lessonId, false);
  }, 100);
}

export function startExerciseForTense(tenseId) {
  const tenseDifficulty =
    APP_DATA.tensesById?.[tenseId]?.level ||
    APP_DATA.specialTopicsById?.[tenseId]?.level ||
    'intermediate';
  clearPendingExerciseTimer();
  navigateTo('exercises');
  pendingExerciseTimer = setTimeout(() => {
    pendingExerciseTimer = null;
    const exercisesPage = document.getElementById('page-exercises');
    if (exercisesPage && !exercisesPage.classList.contains('active')) {
      return;
    }
    startExercise('mixed', [tenseId], tenseDifficulty, 10, null, false);
  }, 100);
}

export function renderExerciseQuestion(q) {
  if (!q) return;
  selectedOptionIndex = -1;
  const container = document.getElementById('exerciseQuestionContainer');
  document.getElementById('exCurrent').textContent = ExerciseEngine.currentIndex + 1;
  document.getElementById('exTotal').textContent = ExerciseEngine.questions.length;

  const typeLabel =
    q.type === 'qcm'
      ? 'QCM'
      : q.type === 'fill'
        ? 'Compléter'
        : q.type === 'transform'
          ? 'Transformer'
          : q.type === 'correction'
            ? 'Corriger'
            : 'Traduire';

  const topicLabel =
    APP_DATA.tensesById?.[q.tenseId]?.nameFR ||
    APP_DATA.specialTopicsById?.[q.tenseId]?.nameFR ||
    q.tenseId;

  let html = `<div class="exercise-card">`;
  html += `<div class="exercise-card-header">
    <span class="tag tag-blue">${escapeHtml(topicLabel)}</span>
    <span class="exercise-type-pill">Type : ${escapeHtml(typeLabel)}</span>
  </div>`;

  html += `<div class="exercise-question">${escapeHtml(q.sentence).replace(/\n/g, '<br>')}</div>`;

  if (q.type === 'qcm') {
    const letters = ['A', 'B', 'C', 'D'];
    html += `<div class="options-grid">`;
    q.options.forEach((opt, i) => {
      html += `<button type="button" class="option-btn" data-action="select-option" data-index="${i}">
        <span class="option-letter">${letters[i]}</span>
        <span>${escapeHtml(opt)}</span>
      </button>`;
    });
    html += `</div>`;
  } else if (q.type === 'fill' || q.type === 'translation') {
    const hintText =
      q.type === 'fill'
        ? '💡 Formes contractées ou complètes acceptées (mot(s) manquant(s) ou phrase entière).'
        : '💡 Formes contractées ou complètes acceptées.';
    html += `<div class="input-group" style="margin-top:16px">
      <input class="input" type="text" id="exerciseInput" data-action="submit-exercise" aria-label="Votre réponse" placeholder="Votre réponse...">
      <small class="exercise-input-hint" style="display:block;margin-top:6px;color:var(--text-light);font-size:0.8rem">${hintText}</small>
    </div>`;
  } else if (q.type === 'transform') {
    html += `<div class="input-group" style="margin-top:16px">
      <textarea class="textarea" id="exerciseInput" aria-label="Votre réponse" placeholder="Écrivez la phrase transformée..." rows="2"></textarea>
      <small class="exercise-input-hint" style="display:block;margin-top:6px;color:var(--text-light);font-size:0.8rem">💡 Formes contractées (doesn't, won't...) et formes complètes (does not, will not...) acceptées.</small>
    </div>`;
  } else if (q.type === 'correction') {
    html += `<div class="input-group" style="margin-top:16px">
      <textarea class="textarea" id="exerciseInput" aria-label="Votre réponse" placeholder="Écrivez la phrase corrigée (ou le verbe corrigé)..." rows="2"></textarea>
      <small class="exercise-input-hint" style="display:block;margin-top:6px;color:var(--text-light);font-size:0.8rem">💡 Écrivez toute la phrase corrigée ou uniquement le verbe corrigé (formes contractées ou complètes acceptées).</small>
    </div>`;
  }

  html += `</div>`;
  container.innerHTML = html;
  currentOptionButtons = Array.from(container.querySelectorAll('.option-btn'));

  if (q.type !== 'qcm') {
    if (pendingExerciseFocusTimer) {
      clearTimeout(pendingExerciseFocusTimer);
    }
    pendingExerciseFocusTimer = setTimeout(() => {
      pendingExerciseFocusTimer = null;
      const exercisesPage = document.getElementById('page-exercises');
      if (exercisesPage && !exercisesPage.classList.contains('active')) return;
      document.getElementById('exerciseInput')?.focus();
    }, 100);
  }
}

export function selectOption(btn, index) {
  if (ExerciseEngine.answered) return;
  currentOptionButtons.forEach((b) => b.classList.remove('selected'));
  btn.classList.add('selected');
  selectedOptionIndex = index;
}

export function validateExercise() {
  if (ExerciseEngine.answered) return;

  const q = ExerciseEngine.getCurrent();
  if (!q) return;
  let correct = false;
  let userAnswer;

  if (q.type === 'qcm') {
    if (selectedOptionIndex === -1) {
      showToast('Sélectionnez une réponse avant de valider.', 'warning');
      return;
    }
    correct = selectedOptionIndex === q.correct;
    userAnswer = q.options[selectedOptionIndex];

    currentOptionButtons.forEach((btn, i) => {
      if (i === q.correct) btn.classList.add('correct');
      else if (i === selectedOptionIndex && !correct) btn.classList.add('incorrect');
    });
  } else {
    const input = document.getElementById('exerciseInput');
    const sanitized = sanitizeInput(input?.value);
    if (!input || !sanitized) {
      showToast('Saisissez une réponse avant de valider.', 'warning');
      input?.focus?.();
      return;
    }
    userAnswer = sanitized;
    correct =
      answerMatches(userAnswer, q.answer) ||
      (Array.isArray(q.acceptedAnswers) &&
        q.acceptedAnswers.some((alt) => answerMatches(userAnswer, alt)));
  }

  ExerciseEngine.answered = true;
  if (correct) {
    ExerciseEngine.score++;
    State.addXP(10);
    State.recordAnswer(q.tenseId, true);
  } else {
    State.recordAnswer(q.tenseId, false);
  }

  // Show feedback
  const feedbackEl = document.getElementById('exerciseFeedback');
  feedbackEl.style.display = 'block';
  const amCheck =
    correct && q.type !== 'qcm'
      ? checkAmericanEnglishUsage(userAnswer, q.answer)
      : { isAmerican: false };
  const safeAnswer = escapeHtml(q.answer || q.options[q.correct]);
  const safeUserAnswer = escapeHtml(userAnswer);
  const safeExplanation = escapeHtml(q.explanation);
  const safeExpectedUk = escapeHtml(amCheck.expectedBritishAnswer || q.answer || '');
  const safeAmPairs = amCheck.isAmerican
    ? amCheck.differences.map((d) => `${escapeHtml(d.us)} → ${escapeHtml(d.uk)}`).join(', ')
    : '';
  feedbackEl.innerHTML = `<div class="feedback-box ${correct ? 'correct' : 'incorrect'}">
    <strong>${correct ? (amCheck.isAmerican ? '✅ Correct (anglais américain accepté) !' : '✅ Correct !') : '❌ Incorrect'}</strong>
    ${
      amCheck.isAmerican
        ? `<br>🇬🇧 <strong>Note (Anglais Britannique) :</strong> Votre réponse en anglais américain (« ${safeUserAnswer} ») est acceptée, mais <strong>ce n'était pas le résultat attendu</strong>.<br>Résultat attendu en anglais britannique : <strong>${safeExpectedUk}</strong> (${safeAmPairs})`
        : ''
    }
    ${!correct ? `<br>Réponse attendue : <strong>${safeAnswer}</strong><br>Votre réponse : ${safeUserAnswer}` : ''}
    <br><br><em>${safeExplanation}</em>
  </div>`;

  document.getElementById('exValidateBtn').style.display = 'none';
  document.getElementById('exNextBtn').style.display = 'inline-flex';
  document.getElementById('exSkipBtn').style.display = 'none';

  updateExerciseProgress();
}

export function skipExercise() {
  if (ExerciseEngine.answered) return;
  const q = ExerciseEngine.getCurrent();
  if (!q) return;
  ExerciseEngine.answered = true;
  State.recordAnswer(q.tenseId, false);

  const feedbackEl = document.getElementById('exerciseFeedback');
  feedbackEl.style.display = 'block';
  const safeAnswer = escapeHtml(q.answer || q.options[q.correct]);
  const safeExplanation = escapeHtml(q.explanation);
  feedbackEl.innerHTML = `<div class="feedback-box info">
    <strong>⏭️ Question passée</strong><br>
    Réponse : <strong>${safeAnswer}</strong><br>
    <em>${safeExplanation}</em>
  </div>`;

  document.getElementById('exValidateBtn').style.display = 'none';
  document.getElementById('exNextBtn').style.display = 'inline-flex';
  document.getElementById('exSkipBtn').style.display = 'none';
}

export function nextExercise() {
  const hasMore = ExerciseEngine.next();
  selectedOptionIndex = -1;

  if (hasMore) {
    const q = ExerciseEngine.getCurrent();
    renderExerciseQuestion(q);
    document.getElementById('exerciseFeedback').style.display = 'none';
    document.getElementById('exValidateBtn').style.display = 'inline-flex';
    document.getElementById('exNextBtn').style.display = 'none';
    document.getElementById('exSkipBtn').style.display = 'inline-flex';
    updateExerciseProgress();
  } else {
    finishExercise();
  }
}

export function updateExerciseProgress() {
  const p = ExerciseEngine.getProgress();
  const pct = p.total > 0 ? Math.min(100, (p.current / p.total) * 100) : 0;
  document.getElementById('exProgressBar').style.width = `${pct}%`;
}

function buildFinishThresholdNote(pct, passed) {
  if (ExerciseEngine.isRevision) {
    return passed
      ? `✅ Session de révision maîtrisée (${pct}% ≥ ${UNLOCK_THRESHOLD}%) !`
      : '🔁 Poursuivez vos révisions pour renforcer vos points fragiles.';
  }
  const activeLessonId = ExerciseEngine.currentLessonId;
  if (!activeLessonId) {
    return passed
      ? `✅ Entraînement libre réussi (${pct}% ≥ ${UNLOCK_THRESHOLD}%) !`
      : `💡 Entraînement libre terminé — visez ${UNLOCK_THRESHOLD}% de réussite pour consolider vos acquis.`;
  }
  const ordered = getOrderedLessons(APP_DATA.modules);
  const idx = ordered.findIndex((l) => l.id === activeLessonId);
  const completedLessons = Array.isArray(State?.data?.completedLessons)
    ? State.data.completedLessons
    : [];
  if (completedLessons.includes(activeLessonId)) {
    return passed
      ? `✅ Objectif de maîtrise atteint (${pct}% ≥ ${UNLOCK_THRESHOLD}%) !`
      : `🎯 Objectif recommandé : ${UNLOCK_THRESHOLD}% de réussite sur cette leçon.`;
  }
  if (idx === ordered.length - 1 && ordered.length > 0) {
    return passed
      ? `🏆 Leçon finale validée (${pct}% ≥ ${UNLOCK_THRESHOLD}%) — Parcours complet maîtrisé !`
      : `🎯 Atteignez au moins ${UNLOCK_THRESHOLD}% de réussite pour valider cette leçon.`;
  }
  return passed
    ? `🔓 Objectif de maîtrise atteint (${pct}% ≥ ${UNLOCK_THRESHOLD}%) — Cours suivant débloqué !`
    : `🎯 Atteignez au moins ${UNLOCK_THRESHOLD}% de réussite pour débloquer le cours suivant.`;
}

export function finishExercise() {
  const p = ExerciseEngine.getProgress();
  const pct = p.total > 0 ? Math.round((p.score / p.total) * 100) : 0;
  const passed = pct >= UNLOCK_THRESHOLD;
  const thresholdNote = buildFinishThresholdNote(pct, passed);

  const container = document.getElementById('exerciseQuestionContainer');
  container.innerHTML = `
    <div class="card exercise-results-card" style="text-align:center;padding:40px 32px">
      <div style="font-size:4rem;margin-bottom:16px">${passed ? '🎉' : pct >= 50 ? '👍' : '💪'}</div>
      <h2 style="margin-bottom:8px">${passed ? 'Excellent !' : pct >= 50 ? 'Bien joué !' : 'Continuez vos efforts !'}</h2>
      <p style="font-size:1.2rem;color:var(--text-light);margin-bottom:12px">${p.score} / ${p.total} bonnes réponses (${pct}%)</p>
      <p class="exercise-threshold-note ${passed ? 'passed' : 'pending'}">
        ${thresholdNote}
      </p>
      <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:20px">
        <button type="button" class="btn btn-primary" data-action="reset-exercise-ui">🏠 Retour</button>
        <button type="button" class="btn btn-secondary" data-action="restart-exercise">🔄 Recommencer</button>
      </div>
    </div>`;

  document.getElementById('exerciseFeedback').style.display = 'none';
  document.getElementById('exValidateBtn').style.display = 'none';
  document.getElementById('exNextBtn').style.display = 'none';
  document.getElementById('exSkipBtn').style.display = 'none';

  if (passed) {
    launchConfetti();
    if (ExerciseEngine.currentLessonId) {
      State.completeLesson(ExerciseEngine.currentLessonId);
    }
  }
}

export function exitExercise() {
  resetExerciseUI();
}

if (typeof window !== 'undefined') {
  window.restartExercise = restartExercise;
  window.startExerciseForLesson = startExerciseForLesson;
}
