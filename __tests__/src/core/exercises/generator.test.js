import { describe, expect, test, vi } from 'vitest';
import { APP_DATA } from '../../../../src/data/index.js';
import {
  buildFillAcceptedAnswers,
  formatAtTenseFR,
  formatUsingTenseFR,
  generateCorrection,
  generateQuestions,
  generateQCM,
  generateSingleQuestion,
  generateTransform,
  generateFill,
  generatePassiveQuestion,
  generateReportedQuestion,
  toMidSentenceSubject,
} from '../../../../src/core/exercises/generator.js';
import { answerMatches } from '../../../../src/core/exercises/validation.js';

describe('generator core distribution', () => {
  test('revision mode cycles deterministically across the requested review queue (Issue #107)', () => {
    const queueTenses = ['past_simple', 'present_perfect', 'future_will'];
    const count = 6;

    const questions = generateQuestions('qcm', queueTenses, 'intermediate', count, true);

    expect(questions).toHaveLength(6);
    expect(questions[0].tenseId).toBe('past_simple');
    expect(questions[1].tenseId).toBe('present_perfect');
    expect(questions[2].tenseId).toBe('future_will');
    expect(questions[3].tenseId).toBe('past_simple');
    expect(questions[4].tenseId).toBe('present_perfect');
    expect(questions[5].tenseId).toBe('future_will');
  });

  test('revision mode with queue count = 1 repeats that single tense for all questions', () => {
    const queueTenses = ['past_continuous'];
    const count = 3;

    const questions = generateQuestions('fill', queueTenses, 'beginner', count, true);

    expect(questions).toHaveLength(3);
    expect(questions.every((q) => q.tenseId === 'past_continuous')).toBe(true);
  });

  test('generateFill handles future_going_to with subject I correctly in dynamic fallback', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const tense = APP_DATA.tensesById.future_going_to;
    const q = generateFill(tense, 'I', 'work', false);
    expect(q.answer).toBe('am going to work');
    Math.random.mockRestore();
  });

  test('generateTransform handles fallback tenses gracefully', () => {
    const customTense = { id: 'unknown_tense', nameFR: 'Temps Custom' };
    const q = generateTransform(customTense, 'They', 'play', false);
    expect(q.type).toBe('transform');
    expect(q.answer).toMatch(/didn't play|Did they play/);
  });

  test('generatePassiveQuestion returns passive transform question and fallback', () => {
    const q = generatePassiveQuestion();
    expect(q.type).toBe('transform');
    expect(q.tenseId).toBe('passive_voice');
    expect(q.sentence).toContain('Transformez à la voix passive :');
    expect(typeof q.answer).toBe('string');
    expect(q.answer.length).toBeGreaterThan(0);
    expect(q.explanation).toContain(q.answer);

    const originalPassiveInfo = APP_DATA.passiveInfo;
    APP_DATA.passiveInfo = null;
    try {
      const fallbackQ = generatePassiveQuestion();
      expect(fallbackQ.answer).toBe('Houses are built.');
      expect(fallbackQ.explanation).toContain('Present Simple');
    } finally {
      APP_DATA.passiveInfo = originalPassiveInfo;
    }
  });

  test('generateReportedQuestion returns reported transform question and fallback', () => {
    const q = generateReportedQuestion();
    expect(q.type).toBe('transform');
    expect(q.tenseId).toBe('reported_speech');
    expect(q.sentence).toContain('Transformez au discours indirect :');
    expect(typeof q.answer).toBe('string');
    expect(q.answer.length).toBeGreaterThan(0);
    expect(q.explanation).toContain(q.answer);

    const originalReported = APP_DATA.reportedSpeech;
    APP_DATA.reportedSpeech = null;
    try {
      const fallbackQ = generateReportedQuestion();
      expect(fallbackQ.answer).toBe('He said he was happy');
      expect(fallbackQ.explanation).toContain('Present -> Past');
    } finally {
      APP_DATA.reportedSpeech = originalReported;
    }
  });

  test('generateQCM dynamic fallback builds auxiliary continuous forms and single-blank conditionals', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    try {
      const presCont = generateQCM(
        APP_DATA.tensesById.present_continuous,
        'He',
        'work',
        true,
        'intermediate',
      );
      expect(presCont.sentence).toBe('He ___ right now.');
      expect(presCont.options[presCont.correct]).toBe('is working');

      const pastCont = generateQCM(
        APP_DATA.tensesById.past_continuous,
        'He',
        'work',
        true,
        'intermediate',
      );
      expect(pastCont.sentence).toBe('He ___ when I arrived.');
      expect(pastCont.options[pastCont.correct]).toBe('was working');

      const cond0 = generateQCM(
        APP_DATA.tensesById.conditional_0,
        'He',
        'work',
        true,
        'intermediate',
      );
      expect(cond0.sentence).toBe('If he ___ hard, he arrives on time.');

      const cond3 = generateQCM(
        APP_DATA.tensesById.conditional_3,
        'He',
        'work',
        true,
        'intermediate',
      );
      expect(cond3.sentence).toBe('If he had ___ hard, he would have arrived on time.');

      const myParentsBe = generateQCM(
        APP_DATA.tensesById.present_simple,
        'My parents',
        'be',
        false,
        'intermediate',
      );
      expect(myParentsBe.sentence).toBe('My parents ___ every day.');
      expect(myParentsBe.options[myParentsBe.correct]).toBe('are');
    } finally {
      Math.random.mockRestore();
    }
  });

  test('generateReportedQuestion never accepts grammatical tense rule names as answers', () => {
    const ruleCount = APP_DATA.reportedSpeech.rules.length;
    for (let i = 0; i < ruleCount; i++) {
      const q = generateReportedQuestion(i);
      const ruleName = APP_DATA.reportedSpeech.rules[i].reported;
      expect(q.acceptedAnswers).not.toContain(ruleName);
    }
  });

  test('curated stative-verb correction template does not accept ungrammatical continuous form', () => {
    const knowCorrection = APP_DATA.exerciseTemplates.present_perfect_continuous.correction.find(
      (item) => item.wrong.includes('She has been know'),
    );
    expect(knowCorrection).toBeDefined();
    expect(knowCorrection.answer).toBe('She has known him for years.');
    expect(knowCorrection.acceptedAnswers).not.toContain('has been knowing');
  });

  test('generateQCM never emits valid BrE/AmE or dual irregular verb variants as wrong distractors', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    try {
      const checks = [
        ['past_simple', 'learn', 'learnt', 'learned'],
        ['past_simple', 'burn', 'burnt', 'burned'],
        ['past_simple', 'dream', 'dreamt', 'dreamed'],
        ['past_simple', 'kneel', 'knelt', 'kneeled'],
        ['conditional_2', 'spell', 'spelt', 'spelled'],
        ['conditional_3', 'get', 'got', 'gotten'],
        ['conditional_3', 'sew', 'sewn', 'sewed'],
        ['conditional_3', 'bear', 'borne', 'born'],
        ['mixed_conditional', 'learn', 'learnt', 'learned'],
      ];
      for (const [tenseId, verb, expectedCorrect, forbiddenDistractor] of checks) {
        const q = generateQCM(APP_DATA.tensesById[tenseId], 'She', verb, true, 'intermediate');
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options).size).toBe(4);
        expect(q.options[q.correct]).toBe(expectedCorrect);
        expect(
          q.options,
          `${tenseId}/${verb} emitted valid variant "${forbiddenDistractor}" as distractor`,
        ).not.toContain(forbiddenDistractor);
      }
    } finally {
      Math.random.mockRestore();
    }
  });

  test('generateFill accepts secondary valid irregular participles (sew/bear) and hints the verb in dynamic conditionals', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    try {
      const sewPerf = generateFill(APP_DATA.tensesById.present_perfect, 'She', 'sew', true);
      expect(
        [sewPerf.answer, ...sewPerf.acceptedAnswers].some((a) => answerMatches('has sewed', a)),
      ).toBe(true);

      const bearCond3 = generateFill(APP_DATA.tensesById.conditional_3, 'She', 'bear', true);
      expect(
        [bearCond3.answer, ...bearCond3.acceptedAnswers].some((a) => answerMatches('born', a)),
      ).toBe(true);

      for (const condId of [
        'conditional_0',
        'conditional_1',
        'conditional_2',
        'conditional_3',
        'mixed_conditional',
      ]) {
        const q = generateFill(APP_DATA.tensesById[condId], 'John', 'work', true);
        expect(q.sentence).toContain('(work)');
      }
    } finally {
      Math.random.mockRestore();
    }
  });

  test('buildFillAcceptedAnswers handles slash-separated multi-blank answers without leaking partial matches', () => {
    const accepted = buildFillAcceptedAnswers('___ you ___ (see) this film?', 'Have / seen');
    expect(accepted).toContain('Have you seen this film?');
    expect(accepted.some((a) => a.includes('/'))).toBe(false);
    expect(accepted.some((a) => answerMatches('Have you', a))).toBe(false);
  });

  test('correction and translation deduplication tracks wrapped prompts and falls back cleanly after templates are exhausted', () => {
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0.1);
    try {
      const corrQuestions = generateQuestions('correction', ['present_simple'], 'intermediate', 6);
      expect(new Set(corrQuestions.map((q) => q.sentence)).size).toBe(6);

      const trQuestions = generateQuestions('translation', ['conditional_0'], 'intermediate', 4);
      // Only 1 curated template exists for conditional_0 translation; it must not repeat across all 4 slots
      const curatedCount = trQuestions.filter((q) => q.sentence.includes('glace')).length;
      expect(curatedCount).toBe(1);
    } finally {
      spy.mockRestore();
    }
  });

  test('dynamic correction generates unmistakably ungrammatical prompts for future_perfect with invariant participles and future_will', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    try {
      const fpCome = generateCorrection(APP_DATA.tensesById.future_perfect, 'She', 'come', true);
      expect(fpCome.sentence).not.toContain('"She will come by tomorrow."');

      const fwWork = generateCorrection(APP_DATA.tensesById.future_will, 'They', 'work', false);
      expect(fwWork.sentence).not.toContain('"They work tomorrow."');
    } finally {
      Math.random.mockRestore();
    }
  });

  test('transform, correction, and translation accept secondary irregular participles (sew/bear)', () => {
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0.99);
    try {
      const trSewQ = generateTransform(APP_DATA.tensesById.present_perfect, 'She', 'sew', true);
      expect(
        [trSewQ.answer, ...trSewQ.acceptedAnswers].some((a) => answerMatches('Has she sewed?', a)),
      ).toBe(true);

      const corrBear = generateCorrection(APP_DATA.tensesById.conditional_3, 'She', 'bear', true);
      expect(
        [corrBear.answer, ...corrBear.acceptedAnswers].some((a) =>
          answerMatches('If she had born the cost', a),
        ),
      ).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  test('dynamic conditionals lowercase non-proper subjects, avoid tautological verb repetition, and use grammatical French prepositions', () => {
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0);
    try {
      vi.spyOn(Math, 'random').mockReturnValue(0.99);
      const lent = generateCorrection(APP_DATA.tensesById.conditional_2, 'I', 'lend', false);
      expect(lent.answer).not.toContain('would lend');
      expect(lent.answer).toMatch(/^If I lent a hand, I would /);

      const teacherNeg = (() => {
        Math.random.mockReturnValue(0);
        return generateTransform(APP_DATA.tensesById.conditional_2, 'The teacher', 'catch', true);
      })();
      expect(teacherNeg.answer).toMatch(/^If the teacher didn't catch the train, they wouldn't /);
      expect(teacherNeg.answer).not.toContain('The teacher');
      expect(teacherNeg.answer).not.toContain("wouldn't catch");

      Math.random.mockReturnValue(0.99);
      const mixedRing = generateCorrection(
        APP_DATA.tensesById.mixed_conditional,
        'She',
        'ring',
        true,
      );
      expect(mixedRing.sentence).not.toContain('If She');
      expect(mixedRing.explanation).toContain('aux Conditionnels mixtes');
      expect(mixedRing.explanation).not.toContain('au Conditionnels mixtes');

      const parentsCond3 = generateCorrection(
        APP_DATA.tensesById.conditional_3,
        'My parents',
        'ring',
        false,
      );
      expect(parentsCond3.answer).toMatch(/^If my parents had rung ahead, they would have /);
      expect(parentsCond3.answer).not.toContain('would have rung');

      const johnLeap = generateQCM(
        APP_DATA.tensesById.conditional_1,
        'John',
        'leap',
        true,
        'advanced',
      );
      expect(johnLeap.sentence).toMatch(/^If John ___ forward, he will /);
      expect(johnLeap.sentence).not.toContain('will leap');

      // Edge branches: empty/I/It/Sarah/custom proper name, mishap verbs, unknown verb fallback
      expect(toMidSentenceSubject('')).toBe('');
      expect(toMidSentenceSubject(null)).toBe('');
      expect(toMidSentenceSubject('I')).toBe('I');
      expect(toMidSentenceSubject('The children')).toBe('the children');
      expect(toMidSentenceSubject('Alice')).toBe('Alice');

      expect(formatAtTenseFR('Conditionnels mixtes')).toBe('aux Conditionnels mixtes');
      expect(formatAtTenseFR('Voix Passive')).toBe('à la Voix Passive');
      expect(formatAtTenseFR('Présent simple')).toBe('au Présent simple');
      expect(formatAtTenseFR(null)).toBe('au ');
      expect(formatUsingTenseFR('Conditionnels mixtes')).toBe('les Conditionnels mixtes');
      expect(formatUsingTenseFR('Voix Passive')).toBe('la Voix Passive');
      expect(formatUsingTenseFR('Présent simple')).toBe('le temps Présent simple');
      expect(formatUsingTenseFR(null)).toBe('le temps ');

      const itFreeze = generateCorrection(APP_DATA.tensesById.conditional_0, 'It', 'freeze', true);
      expect(itFreeze.answer).toMatch(/^If it freezes solid, it (?:faces a delay|regrets it)\.$/);

      const aliceCustomVerb = generateFill(
        APP_DATA.tensesById.conditional_1,
        'Alice',
        'collaborate',
        true,
      );
      expect(aliceCustomVerb.sentence).toMatch(
        /^If Alice ___ \(collaborate\) on time, Alice will /,
      );

      const sarahForget = generateCorrection(
        APP_DATA.tensesById.conditional_2,
        'Sarah',
        'forget',
        true,
      );
      expect(sarahForget.answer).toMatch(
        /^If Sarah forgot the key, she would (?:face a delay|regret it)\.$/,
      );

      // Impersonal-only verbs are filtered for human subjects when action verbs exist
      const humanFiltered = generateSingleQuestion(
        'fill',
        APP_DATA.tensesById.past_simple,
        ['She'],
        ['cost', 'stink', 'work'],
        'intermediate',
      );
      expect(humanFiltered.sentence).toContain('(work)');

      const itAllowed = generateSingleQuestion(
        'fill',
        APP_DATA.tensesById.past_simple,
        ['It'],
        ['cost'],
        'intermediate',
      );
      expect(itAllowed.sentence).toContain('(cost)');

      const fallbackPool = generateSingleQuestion(
        'fill',
        APP_DATA.tensesById.past_simple,
        ['She'],
        ['cost'],
        'intermediate',
      );
      expect(fallbackPool.sentence).toContain('(cost)');
    } finally {
      spy.mockRestore();
    }
  });
});
