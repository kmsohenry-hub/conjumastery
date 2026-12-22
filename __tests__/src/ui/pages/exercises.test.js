import { beforeEach, describe, expect, it, vi } from 'vitest';

const { engine, navigateTo, launchConfetti, answerMatches, checkAmericanEnglishUsage, state } =
  vi.hoisted(() => ({
    engine: {
      start: vi.fn(),
      getCurrent: vi.fn(),
      getProgress: vi.fn(() => ({ current: 1, total: 10, score: 0 })),
      next: vi.fn(() => false),
      questions: [],
      currentIndex: 0,
      score: 0,
      answered: false,
      currentMode: null,
      currentTenseFilter: null,
      currentDifficulty: null,
      currentCount: 10,
      currentLessonId: null,
      isRevision: false,
      sessionConfig: null,
    },
    navigateTo: vi.fn(),
    launchConfetti: vi.fn(),
    answerMatches: vi.fn(() => false),
    checkAmericanEnglishUsage: vi.fn(() => ({
      isAmerican: false,
      differences: [],
      expectedBritishAnswer: '',
      notice: '',
    })),
    state: { addXP: vi.fn(), recordAnswer: vi.fn(), completeLesson: vi.fn() },
  }));

vi.mock('../../../../src/core/exercises/ExerciseEngine.js', () => ({ default: engine }));
vi.mock('../../../../src/core/exercises/validation.js', () => ({
  answerMatches,
  checkAmericanEnglishUsage,
}));
vi.mock('../../../../src/core/state/State.js', () => ({ State: state }));
vi.mock('../../../../src/ui/navigation.js', () => ({ navigateTo }));
vi.mock('../../../../src/ui/utils/confetti.js', () => ({ launchConfetti }));

import {
  exitExercise,
  finishExercise,
  nextExercise,
  renderExerciseQuestion,
  resetExerciseUI,
  restartExercise,
  selectOption,
  skipExercise,
  startExercise,
  startExerciseForLesson,
  startExerciseForTense,
  updateExerciseProgress,
  validateExercise,
} from '../../../../src/ui/pages/exercises.js';

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = `
    <div id="exerciseModeSelector"></div><div id="exerciseArea">
      <span id="exCurrent"></span><span id="exTotal"></span><div id="exProgressBar"></div>
      <div id="exerciseQuestionContainer"></div><div id="exerciseFeedback"></div>
      <button id="exValidateBtn"></button><button id="exNextBtn"></button><button id="exSkipBtn"></button>
    </div>`;
  vi.clearAllMocks();
  Object.assign(engine, {
    questions: [],
    currentIndex: 0,
    score: 0,
    answered: false,
    currentMode: null,
    currentTenseFilter: null,
    currentDifficulty: null,
    currentCount: 10,
    currentLessonId: null,
    isRevision: false,
    sessionConfig: null,
  });
  engine.getProgress.mockReturnValue({ current: 1, total: 10, score: 0 });
  engine.next.mockReturnValue(false);
  answerMatches.mockReturnValue(false);
});

describe('exercises page', () => {
  it('resets the exercise UI', () => {
    document.getElementById('exerciseModeSelector').style.display = 'none';
    document.getElementById('exerciseArea').style.display = 'block';
    resetExerciseUI();
    expect(document.getElementById('exerciseModeSelector').style.display).toBe('block');
    expect(document.getElementById('exerciseArea').style.display).toBe('none');
  });

  it('starts an exercise with explicit parameters and renders the initial question', () => {
    const q = {
      type: 'qcm',
      tenseId: 'present_simple',
      sentence: 'She ___.',
      options: ['works', 'work'],
      correct: 0,
    };
    engine.getCurrent.mockReturnValue(q);
    startExercise('qcm', ['present_simple'], 'beginner', 5);
    expect(engine.start).toHaveBeenCalledWith(
      'qcm',
      ['present_simple'],
      'beginner',
      5,
      null,
      false,
    );
    expect(document.getElementById('exerciseArea').style.display).toBe('block');
    expect(document.querySelectorAll('.option-btn')).toHaveLength(2);
  });

  it('resolves missing configuration values without mutating source code contracts', () => {
    engine.sessionConfig = {
      mode: 'fill',
      tenseFilter: ['past_simple'],
      difficulty: 'advanced',
      count: 7,
      lessonId: 'lesson-1',
      isRevision: true,
    };
    engine.getCurrent.mockReturnValue({
      type: 'fill',
      tenseId: 'past_simple',
      sentence: 'I ___.',
      answer: 'went',
    });
    startExercise(undefined, undefined, undefined, undefined, undefined, true);
    expect(engine.start).toHaveBeenCalledWith(
      'fill',
      ['past_simple'],
      'advanced',
      7,
      'lesson-1',
      true,
    );
  });

  it('uses mixed mode defaults when no prior session exists', () => {
    engine.getCurrent.mockReturnValue(null);
    startExercise();
    expect(engine.start).toHaveBeenCalledWith('mixed', null, 'intermediate', 10, undefined, false);
  });

  it.each([
    ['fill', 'input'],
    ['translation', 'input'],
    ['transform', 'textarea'],
    ['correction', 'textarea'],
    ['other', null],
  ])('renders %s using the expected control contract', (type, control) => {
    const q = {
      type,
      tenseId: 'past_simple',
      sentence: 'A sentence\nwith two lines',
      answer: 'answer',
    };
    renderExerciseQuestion(q);
    if (control) {
      expect(document.querySelector(control)).not.toBeNull();
      expect(document.getElementById('exerciseInput')).not.toBeNull();
    } else {
      expect(document.getElementById('exerciseInput')).toBeNull();
    }
    expect(document.getElementById('exerciseQuestionContainer').querySelector('script')).toBeNull();
  });

  it('renders escaped text as inert text and preserves line breaks', () => {
    const q = {
      type: 'fill',
      tenseId: 'past_simple',
      sentence: '<script>alert(1)</script>\nNext',
      answer: 'went',
    };
    renderExerciseQuestion(q);
    const container = document.getElementById('exerciseQuestionContainer');
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('.exercise-question').innerHTML).toContain('<br>');
    expect(container.textContent).toContain('<script>alert(1)</script>');
  });

  it('renders QCM options and changes selection deterministically', () => {
    const q = {
      type: 'qcm',
      tenseId: 'present_simple',
      sentence: 'They ___.',
      options: ['live', 'lives'],
      correct: 0,
    };
    renderExerciseQuestion(q);
    const buttons = [...document.querySelectorAll('.option-btn')];
    selectOption(buttons[0], 0);
    selectOption(buttons[1], 1);
    expect(buttons[0].classList.contains('selected')).toBe(false);
    expect(buttons[1].classList.contains('selected')).toBe(true);
    expect(buttons.map((b) => b.querySelector('.option-letter').textContent)).toEqual(['A', 'B']);
  });

  it('ignores option changes after answering', () => {
    const q = {
      type: 'qcm',
      tenseId: 'present_simple',
      sentence: 'They ___.',
      options: ['live', 'lives'],
      correct: 0,
    };
    renderExerciseQuestion(q);
    const buttons = [...document.querySelectorAll('.option-btn')];
    engine.answered = true;
    selectOption(buttons[0], 0);
    expect(buttons[0].classList.contains('selected')).toBe(false);
  });

  it('does not validate a QCM without a selected option', () => {
    const q = {
      type: 'qcm',
      tenseId: 'present_simple',
      sentence: 'He ___.',
      options: ['runs', 'run'],
      correct: 0,
    };
    engine.questions = [q];
    engine.getCurrent.mockReturnValue(q);
    renderExerciseQuestion(q);
    engine.next.mockReturnValue(true);
    nextExercise();
    engine.answered = false;
    renderExerciseQuestion(q);
    validateExercise();
    expect(engine.answered).toBe(false);
    expect(state.recordAnswer).not.toHaveBeenCalled();
  });

  it('records correct and wrong QCM answers with mutually exclusive XP behavior', () => {
    const q = {
      type: 'qcm',
      tenseId: 'present_simple',
      sentence: 'He ___.',
      options: ['play', 'plays'],
      correct: 1,
      explanation: 'Rule',
    };
    engine.getCurrent.mockReturnValue(q);
    renderExerciseQuestion(q);
    selectOption(document.querySelectorAll('.option-btn')[1], 1);
    validateExercise();
    expect(engine.score).toBe(1);
    expect(state.addXP).toHaveBeenCalledWith(10);
    expect(state.recordAnswer).toHaveBeenCalledWith('present_simple', true);
    vi.clearAllMocks();
    engine.answered = false;
    engine.score = 0;
    renderExerciseQuestion(q);
    selectOption(document.querySelectorAll('.option-btn')[0], 0);
    validateExercise();
    expect(engine.score).toBe(0);
    expect(state.addXP).not.toHaveBeenCalled();
    expect(state.recordAnswer).toHaveBeenCalledWith('present_simple', false);
  });

  it('validates text through answerMatches and ignores blank or duplicate submissions', () => {
    const q = { type: 'fill', tenseId: 'past_simple', sentence: 'She ___.', answer: 'saw' };
    engine.getCurrent.mockReturnValue(q);
    answerMatches.mockReturnValue(true);
    renderExerciseQuestion(q);
    const input = document.getElementById('exerciseInput');
    input.value = '   ';
    validateExercise();
    expect(engine.answered).toBe(false);
    input.value = '  SaW  ';
    validateExercise();
    validateExercise();
    expect(answerMatches).toHaveBeenCalledWith('SaW', 'saw');
    expect(state.recordAnswer).toHaveBeenCalledTimes(1);
  });

  it('accepts alternative grammatically valid answers from q.acceptedAnswers', () => {
    const q = {
      type: 'correction',
      tenseId: 'present_simple',
      sentence: 'Trouvez l’erreur : "She don’t like coffee."',
      answer: "She doesn't like coffee.",
      acceptedAnswers: ["doesn't like", 'does not like'],
      explanation: '3rd person singular negative',
    };
    engine.getCurrent.mockReturnValue(q);
    answerMatches.mockImplementation((user, expected) => user === expected);
    renderExerciseQuestion(q);
    const input = document.getElementById('exerciseInput');
    input.value = "doesn't like";
    validateExercise();
    expect(engine.score).toBe(1);
    expect(state.recordAnswer).toHaveBeenCalledWith('present_simple', true);
  });

  it('accepts American English while explicitly stating it was not the expected British English result', () => {
    const q = {
      type: 'fill',
      tenseId: 'present_perfect',
      sentence: 'She ___ (learn) English.',
      answer: 'has learnt',
      explanation: 'Present Perfect (UK: learnt)',
    };
    engine.getCurrent.mockReturnValue(q);
    answerMatches.mockReturnValue(true);
    checkAmericanEnglishUsage.mockReturnValueOnce({
      isAmerican: true,
      differences: [{ us: 'learned', uk: 'learnt' }],
      expectedBritishAnswer: 'has learnt',
      notice:
        "Attention : vous avez utilisé l'anglais américain (« learned » → « learnt »). La réponse est acceptée, mais ce n'était pas le résultat attendu en anglais britannique : « has learnt ».",
    });

    renderExerciseQuestion(q);
    const input = document.getElementById('exerciseInput');
    input.value = 'has learned';
    validateExercise();

    expect(engine.score).toBe(1);
    expect(state.recordAnswer).toHaveBeenCalledWith('present_perfect', true);
    const feedbackHtml = document.getElementById('exerciseFeedback').innerHTML;
    expect(feedbackHtml).toContain('anglais américain accepté');
    expect(feedbackHtml).toContain("ce n'était pas le résultat attendu");
    expect(feedbackHtml).toContain('has learnt');
    expect(feedbackHtml).toContain('learned → learnt');
  });

  it('skips once and exposes the expected answer', () => {
    const q = {
      type: 'fill',
      tenseId: 'future_will',
      sentence: 'They ___.',
      answer: 'will',
      explanation: 'Use will',
    };
    engine.getCurrent.mockReturnValue(q);
    renderExerciseQuestion(q);
    skipExercise();
    expect(engine.answered).toBe(true);
    expect(state.recordAnswer).toHaveBeenCalledWith('future_will', false);
    expect(document.getElementById('exNextBtn').style.display).toBe('inline-flex');
    const calls = state.recordAnswer.mock.calls.length;
    skipExercise();
    expect(state.recordAnswer).toHaveBeenCalledTimes(calls);
  });

  it('updates progress exactly as reported by the engine', () => {
    engine.getProgress.mockReturnValue({ current: 3, total: 8, score: 1 });
    updateExerciseProgress();
    expect(document.getElementById('exProgressBar').style.width).toBe('37.5%');
  });

  it('advances to the next question and resets transient answer state', () => {
    const q = {
      type: 'qcm',
      tenseId: 'past_simple',
      sentence: 'He ___.',
      options: ['ran', 'run'],
      correct: 0,
    };
    engine.questions = [q, q];
    engine.currentIndex = 1;
    engine.getCurrent.mockReturnValue(q);
    engine.next.mockReturnValue(true);
    engine.answered = true;
    nextExercise();
    expect(engine.next).toHaveBeenCalledOnce();
    expect(document.getElementById('exerciseFeedback').style.display).toBe('none');
    expect(document.getElementById('exValidateBtn').style.display).toBe('inline-flex');
  });

  it.each([
    [90, '🎉', 1],
    [75, '🎉', 1],
    [74, '👍', 0],
    [60, '👍', 0],
    [40, '💪', 0],
  ])('renders finish state at %s%% with 75%% mastery threshold', (pct, emoji, expectedCalls) => {
    engine.getProgress.mockReturnValue({ current: 100, total: 100, score: pct });
    engine.currentLessonId = expectedCalls === 1 ? 'lesson-1' : null;
    finishExercise();
    expect(document.getElementById('exerciseQuestionContainer').textContent).toContain(emoji);
    expect(launchConfetti).toHaveBeenCalledTimes(expectedCalls);
    expect(state.completeLesson).toHaveBeenCalledTimes(expectedCalls);
  });

  it('starts a valid lesson asynchronously with its real module difficulty and guards an invalid id', () => {
    document.body.innerHTML += '<span id="exDifficulty"></span>';
    startExerciseForLesson('nonexistent');
    expect(engine.start).not.toHaveBeenCalled();
    startExerciseForLesson('l_past_simple');
    vi.advanceTimersByTime(100);
    expect(navigateTo).toHaveBeenCalledWith('exercises');
    expect(engine.start).toHaveBeenCalledWith(
      'mixed',
      ['past_simple'],
      'beginner',
      20,
      'l_past_simple',
      false,
    );
    expect(document.getElementById('exDifficulty').textContent).toBe('Débutant');

    startExerciseForLesson('l_reported');
    vi.advanceTimersByTime(100);
    expect(engine.start).toHaveBeenLastCalledWith('mixed', [], 'expert', 15, 'l_reported', false);
    expect(document.getElementById('exDifficulty').textContent).toBe('Expert');
  });

  it('starts a tense-focused session asynchronously using tense or special-topic level', () => {
    startExerciseForTense('future_will');
    vi.advanceTimersByTime(100);
    expect(navigateTo).toHaveBeenCalledWith('exercises');
    expect(engine.start).toHaveBeenCalledWith(
      'mixed',
      ['future_will'],
      'beginner',
      10,
      null,
      false,
    );

    startExerciseForTense('passive_voice');
    vi.advanceTimersByTime(100);
    expect(engine.start).toHaveBeenLastCalledWith(
      'mixed',
      ['passive_voice'],
      'expert',
      10,
      null,
      false,
    );

    startExerciseForTense('unknown_topic');
    vi.advanceTimersByTime(100);
    expect(engine.start).toHaveBeenLastCalledWith(
      'mixed',
      ['unknown_topic'],
      'intermediate',
      10,
      null,
      false,
    );
  });

  it('shows warning feedback on empty QCM/text validation, blurs mode-card focus, and tailors finish threshold notes to all contexts', () => {
    const modeCard = document.createElement('div');
    modeCard.className = 'mode-card active';
    modeCard.tabIndex = 0;
    document.getElementById('exerciseModeSelector').appendChild(modeCard);
    modeCard.focus();

    const q = {
      type: 'qcm',
      tenseId: 'present_simple',
      sentence: 'He ___.',
      options: ['runs', 'run'],
      correct: 0,
    };
    engine.getCurrent.mockReturnValue(q);
    startExercise('qcm');
    expect(modeCard.classList.contains('active')).toBe(false);
    expect(document.activeElement).not.toBe(modeCard);

    validateExercise();
    expect(document.getElementById('toastContainer')?.textContent).toContain(
      'Sélectionnez une réponse',
    );

    const fillQ = { type: 'fill', tenseId: 'present_simple', sentence: 'He ___.', answer: 'runs' };
    engine.getCurrent.mockReturnValue(fillQ);
    renderExerciseQuestion(fillQ);
    document.getElementById('exerciseInput').value = '   ';
    validateExercise();
    expect(document.getElementById('toastContainer')?.textContent).toContain(
      'Saisissez une réponse',
    );

    // 1. Free practice (failed & passed)
    engine.getProgress.mockReturnValue({ current: 10, total: 10, score: 5 });
    engine.currentLessonId = null;
    engine.isRevision = false;
    finishExercise();
    expect(document.getElementById('exerciseQuestionContainer').textContent).toContain(
      'Entraînement libre terminé',
    );
    expect(document.getElementById('exerciseQuestionContainer').textContent).not.toContain(
      'débloquer le cours suivant',
    );

    engine.getProgress.mockReturnValue({ current: 10, total: 10, score: 8 });
    finishExercise();
    expect(document.getElementById('exerciseQuestionContainer').textContent).toContain(
      'Entraînement libre réussi',
    );

    // 2. Revision session (failed & passed)
    engine.isRevision = true;
    engine.getProgress.mockReturnValue({ current: 4, total: 4, score: 1 });
    finishExercise();
    expect(document.getElementById('exerciseQuestionContainer').textContent).toContain(
      'Poursuivez vos révisions',
    );
    engine.getProgress.mockReturnValue({ current: 4, total: 4, score: 4 });
    finishExercise();
    expect(document.getElementById('exerciseQuestionContainer').textContent).toContain(
      'Session de révision maîtrisée',
    );

    // 3. Unlockable lesson (failed), already-completed lesson (failed & passed), and final lesson (failed & passed)
    engine.isRevision = false;
    engine.currentLessonId = 'l_present_simple';
    engine.getProgress.mockReturnValue({ current: 10, total: 10, score: 5 });
    finishExercise();
    expect(document.getElementById('exerciseQuestionContainer').textContent).toContain(
      'pour débloquer le cours suivant',
    );

    state.data = { completedLessons: ['l_present_simple'] };
    finishExercise();
    expect(document.getElementById('exerciseQuestionContainer').textContent).toContain(
      'Objectif recommandé',
    );
    engine.getProgress.mockReturnValue({ current: 10, total: 10, score: 9 });
    finishExercise();
    expect(document.getElementById('exerciseQuestionContainer').textContent).toContain(
      'Objectif de maîtrise atteint',
    );
    delete state.data;

    engine.currentLessonId = 'l_reported';
    engine.getProgress.mockReturnValue({ current: 10, total: 10, score: 5 });
    finishExercise();
    expect(document.getElementById('exerciseQuestionContainer').textContent).toContain(
      'pour valider cette leçon',
    );
    engine.getProgress.mockReturnValue({ current: 10, total: 10, score: 9 });
    finishExercise();
    expect(document.getElementById('exerciseQuestionContainer').textContent).toContain(
      'Leçon finale validée',
    );
  });

  it('restarts from immutable session configuration and fallback engine properties', () => {
    engine.sessionConfig = {
      mode: 'qcm',
      tenseFilter: ['past_continuous'],
      difficulty: 'advanced',
      count: 15,
      lessonId: 'lesson',
      isRevision: true,
    };
    restartExercise();
    expect(engine.start).toHaveBeenCalledWith(
      'qcm',
      ['past_continuous'],
      'advanced',
      15,
      'lesson',
      true,
    );
    vi.clearAllMocks();
    engine.sessionConfig = null;
    engine.currentMode = 'fill';
    engine.currentTenseFilter = ['future_will'];
    engine.currentDifficulty = 'beginner';
    engine.currentCount = 8;
    engine.currentLessonId = null;
    engine.isRevision = false;
    restartExercise();
    expect(engine.start).toHaveBeenCalledWith('fill', ['future_will'], 'beginner', 8, null, false);
  });

  it('returns to the selector on exit', () => {
    exitExercise();
    expect(document.getElementById('exerciseModeSelector').style.display).toBe('block');
    expect(document.getElementById('exerciseArea').style.display).toBe('none');
  });

  it('does not leak prior lesson or test config when explicitly starting Mode mixte', () => {
    engine.sessionConfig = {
      mode: 'mixed',
      tenseFilter: ['past_simple'],
      difficulty: 'advanced',
      count: 20,
      lessonId: 'l_passive',
      isRevision: true,
    };
    engine.currentMode = 'mixed';
    engine.currentTenseFilter = ['past_simple'];
    engine.getCurrent.mockReturnValue({
      type: 'qcm',
      tenseId: 'present_simple',
      sentence: 'She ___.',
      options: ['works', 'work'],
      correct: 0,
    });

    startExercise('mixed');

    expect(engine.start).toHaveBeenCalledWith('mixed', [], 'intermediate', 10, null, false);
    expect(engine.currentLessonId).toBeNull();
    expect(engine.isRevision).toBe(false);
  });

  it('handles empty question sets safely without throwing or producing Infinity% / NaN%', () => {
    engine.questions = [];
    engine.getCurrent.mockReturnValue(null);
    engine.getProgress.mockReturnValue({ current: 1, total: 0, score: 0 });

    expect(() => validateExercise()).not.toThrow();
    expect(() => skipExercise()).not.toThrow();
    expect(() => updateExerciseProgress()).not.toThrow();
    expect(document.getElementById('exProgressBar').style.width).toBe('0%');
    expect(() => finishExercise()).not.toThrow();
    expect(document.getElementById('exerciseQuestionContainer').textContent).toContain(
      '0 / 0 bonnes réponses (0%)',
    );
    expect(state.recordAnswer).not.toHaveBeenCalled();
  });

  it('renders readable French labels for passive_voice and reported_speech questions', () => {
    renderExerciseQuestion({
      type: 'transform',
      tenseId: 'passive_voice',
      sentence: 'Transformez à la voix passive',
      answer: 'The meal was prepared.',
    });
    expect(document.getElementById('exerciseQuestionContainer').textContent).toContain(
      'Voix Passive',
    );
    expect(document.getElementById('exerciseQuestionContainer').textContent).not.toContain(
      'passive_voice',
    );

    renderExerciseQuestion({
      type: 'transform',
      tenseId: 'reported_speech',
      sentence: 'Transformez au discours indirect',
      answer: 'She said she liked tea.',
    });
    expect(document.getElementById('exerciseQuestionContainer').textContent).toContain(
      'Discours Indirect',
    );
  });

  it('aborts async lesson/tense launch if the user navigated away from exercises', () => {
    document.body.innerHTML += '<div id="page-exercises" class="page"></div>';
    startExerciseForLesson('l_past_simple');
    vi.advanceTimersByTime(100);
    expect(engine.start).not.toHaveBeenCalled();

    startExerciseForTense('present_simple');
    vi.advanceTimersByTime(100);
    expect(engine.start).not.toHaveBeenCalled();
  });
});
