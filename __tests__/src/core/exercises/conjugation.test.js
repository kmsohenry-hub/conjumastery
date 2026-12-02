import { describe, test, expect } from 'vitest';
import {
  getAllIrregularForms,
  getIngForm,
  getRegularPast,
  getPresentSimpleForm,
  getConjugation,
  shouldDoubleFinalConsonant,
} from '../../../../src/core/exercises/conjugation.js';
import { APP_DATA } from '../../../../src/data/index.js';

describe('getIngForm', () => {
  test('handles verbs ending in "ie"', () => {
    expect(getIngForm('lie')).toBe('lying');
    expect(getIngForm('die')).toBe('dying');
    expect(getIngForm('tie')).toBe('tying');
  });

  test('handles verbs ending in "e"', () => {
    expect(getIngForm('make')).toBe('making');
    expect(getIngForm('write')).toBe('writing');
    expect(getIngForm('drive')).toBe('driving');
  });

  test('preserves "e" for verb "be" and verbs ending in -ee/-ye/-oe', () => {
    expect(getIngForm('be')).toBe('being');
    expect(getIngForm('see')).toBe('seeing');
    expect(getIngForm('flee')).toBe('fleeing');
    expect(getIngForm('agree')).toBe('agreeing');
  });

  test('handles general verbs with -ing suffix', () => {
    expect(getIngForm('work')).toBe('working');
    expect(getIngForm('play')).toBe('playing');
    expect(getIngForm('go')).toBe('going');
    expect(getIngForm('do')).toBe('doing');
  });

  test('handles consonant doubling for CVC verbs', () => {
    expect(getIngForm('run')).toBe('running');
    expect(getIngForm('sit')).toBe('sitting');
    expect(getIngForm('stop')).toBe('stopping');
  });

  test('does NOT double consonant for polysyllabic verbs with initial stress', () => {
    expect(getIngForm('visit')).toBe('visiting');
    expect(getIngForm('open')).toBe('opening');
    expect(getIngForm('listen')).toBe('listening');
    expect(getIngForm('happen')).toBe('happening');
  });

  test('doubles consonant for polysyllabic verbs with final-syllable stress and qu-clusters', () => {
    expect(getIngForm('begin')).toBe('beginning');
    expect(getIngForm('prefer')).toBe('preferring');
    expect(getIngForm('forget')).toBe('forgetting');
    expect(getIngForm('forbid')).toBe('forbidding');
    expect(getIngForm('upset')).toBe('upsetting');
    expect(getIngForm('outwit')).toBe('outwitting');
    expect(getIngForm('quit')).toBe('quitting');
    expect(getIngForm('equip')).toBe('equipping');
  });

  test('doubles final l in BrE regardless of stress (travel → travelling)', () => {
    expect(getIngForm('travel')).toBe('travelling');
    expect(getIngForm('cancel')).toBe('cancelling');
    expect(getIngForm('control')).toBe('controlling');
  });
});

describe('getRegularPast', () => {
  test('handles consonant doubling for regular past forms', () => {
    expect(getRegularPast('stop')).toBe('stopped');
    expect(getRegularPast('plan')).toBe('planned');
    expect(getRegularPast('equip')).toBe('equipped');
    expect(getRegularPast('outwit')).toBe('outwitted');
  });

  test('does NOT double consonant for polysyllabic verbs with initial stress (past)', () => {
    expect(getRegularPast('visit')).toBe('visited');
    expect(getRegularPast('open')).toBe('opened');
    expect(getRegularPast('listen')).toBe('listened');
    expect(getRegularPast('happen')).toBe('happened');
  });

  test('doubles consonant for polysyllabic verbs with final-syllable stress (past)', () => {
    expect(getRegularPast('prefer')).toBe('preferred');
    expect(getRegularPast('refer')).toBe('referred');
  });

  test('doubles final l in BrE for regular past (travel → travelled)', () => {
    expect(getRegularPast('travel')).toBe('travelled');
    expect(getRegularPast('cancel')).toBe('cancelled');
  });

  test('keeps existing regular past rules', () => {
    expect(getRegularPast('work')).toBe('worked');
    expect(getRegularPast('live')).toBe('lived');
    expect(getRegularPast('study')).toBe('studied');
  });
});

describe('shouldDoubleFinalConsonant', () => {
  test('returns true for monosyllabic CVC verbs', () => {
    expect(shouldDoubleFinalConsonant('stop')).toBe(true);
    expect(shouldDoubleFinalConsonant('run')).toBe(true);
    expect(shouldDoubleFinalConsonant('sit')).toBe(true);
    expect(shouldDoubleFinalConsonant('plan')).toBe(true);
    expect(shouldDoubleFinalConsonant('quit')).toBe(true);
  });

  test('returns false for polysyllabic verbs with initial stress', () => {
    expect(shouldDoubleFinalConsonant('visit')).toBe(false);
    expect(shouldDoubleFinalConsonant('open')).toBe(false);
    expect(shouldDoubleFinalConsonant('listen')).toBe(false);
    expect(shouldDoubleFinalConsonant('happen')).toBe(false);
    expect(shouldDoubleFinalConsonant('offer')).toBe(false);
  });

  test('returns true for polysyllabic verbs with final-syllable stress', () => {
    expect(shouldDoubleFinalConsonant('begin')).toBe(true);
    expect(shouldDoubleFinalConsonant('prefer')).toBe(true);
    expect(shouldDoubleFinalConsonant('forget')).toBe(true);
    expect(shouldDoubleFinalConsonant('occur')).toBe(true);
    expect(shouldDoubleFinalConsonant('forbid')).toBe(true);
    expect(shouldDoubleFinalConsonant('upset')).toBe(true);
    expect(shouldDoubleFinalConsonant('equip')).toBe(true);
  });

  test('doubles final l in BrE regardless of stress', () => {
    expect(shouldDoubleFinalConsonant('travel')).toBe(true);
    expect(shouldDoubleFinalConsonant('cancel')).toBe(true);
  });

  test('returns false for verbs ending in w/x/y', () => {
    expect(shouldDoubleFinalConsonant('play')).toBe(false);
    expect(shouldDoubleFinalConsonant('fix')).toBe(false);
    expect(shouldDoubleFinalConsonant('snow')).toBe(false);
  });

  test('returns false for verbs shorter than 3 chars or without vowels', () => {
    expect(shouldDoubleFinalConsonant('do')).toBe(false);
    expect(shouldDoubleFinalConsonant('go')).toBe(false);
    expect(shouldDoubleFinalConsonant('brr')).toBe(false);
  });
});

describe('getPresentSimpleForm and getConjugation robustness', () => {
  test('correctly conjugates be without ever generating bes', () => {
    expect(getPresentSimpleForm('be', true)).toBe('is');
    expect(getPresentSimpleForm('be', false, 'I')).toBe('am');
    expect(getPresentSimpleForm('be', false, 'They')).toBe('are');
    expect(getPresentSimpleForm('be', true, 'She')).toBe('is');
    expect(getPresentSimpleForm('be', true)).not.toBe('bes');
  });

  test('correctly conjugates have without ever generating haves', () => {
    expect(getPresentSimpleForm('have', true)).toBe('has');
    expect(getPresentSimpleForm('have', false)).toBe('have');
    expect(getPresentSimpleForm('have', true, 'He')).toBe('has');
    expect(getPresentSimpleForm('have', true)).not.toBe('haves');
  });

  test('adds -es for 3rd person singular verbs ending in -z', () => {
    expect(getPresentSimpleForm('buzz', true)).toBe('buzzes');
    expect(getPresentSimpleForm('fizz', true)).toBe('fizzes');
  });

  test('getConjugation accurately conjugates be and have in context', () => {
    expect(getConjugation(APP_DATA.verbsByBase, 'be', 'present_simple', 'I', false)).toBe('am');
    expect(getConjugation(APP_DATA.verbsByBase, 'be', 'present_simple', 'She', true)).toBe('is');
    expect(getConjugation(APP_DATA.verbsByBase, 'be', 'present_simple', 'We', false)).toBe('are');
    expect(getConjugation(APP_DATA.verbsByBase, 'be', 'past_simple', 'I', false)).toBe('was');
    expect(getConjugation(APP_DATA.verbsByBase, 'be', 'past_simple', 'She', true)).toBe('was');
    expect(getConjugation(APP_DATA.verbsByBase, 'be', 'past_simple', 'They', false)).toBe('were');
    expect(getConjugation(APP_DATA.verbsByBase, 'be', 'conditional_2', 'I', false)).toBe('were');
    expect(getConjugation(APP_DATA.verbsByBase, 'be', 'conditional_2', 'She', true)).toBe('were');
    expect(getConjugation(APP_DATA.verbsByBase, 'have', 'present_simple', 'She', true)).toBe('has');
    expect(getConjugation(APP_DATA.verbsByBase, 'have', 'present_simple', 'They', false)).toBe(
      'have',
    );
  });

  test('getAllIrregularForms ignores Object.prototype keys like toString and constructor', () => {
    expect(() => getAllIrregularForms({}, 'toString')).not.toThrow();
    expect(getAllIrregularForms({}, 'toString')).toEqual({
      past: ['toStringed'],
      pp: ['toStringed'],
    });
    expect(() => getAllIrregularForms(APP_DATA.verbsByBase, 'constructor')).not.toThrow();
    expect(APP_DATA.verbsByBase.toString).toBeUndefined();
    expect(APP_DATA.tensesById.constructor).toBeUndefined();
    expect(APP_DATA.specialTopicsById.valueOf).toBeUndefined();
  });
});
