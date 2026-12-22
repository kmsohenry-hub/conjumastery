import { APP_DATA } from '../../data/index.js';
import {
  getAllIrregularForms,
  getIrregularForms,
  getRegularPast,
  getPresentSimpleForm,
  getIngForm,
  getConjugation,
  getAuxiliary,
} from './conjugation.js';
import { shuffle } from './shuffle.js';
import { answerMatches } from './validation.js';

const NON_3RD_SING_SUBJECTS = new Set([
  'I',
  'You',
  'We',
  'They',
  'The students',
  'The children',
  'My parents',
]);

const GENERATOR_SUBJECTS = [
  'I',
  'You',
  'He',
  'She',
  'We',
  'They',
  'My friend',
  'The teacher',
  'The students',
  'John',
  'Sarah',
  'The children',
  'Emma',
  'My parents',
];

const GENERATOR_REGULAR_VERBS = [
  'work',
  'play',
  'study',
  'cook',
  'read',
  'write',
  'walk',
  'talk',
  'clean',
  'watch',
  'listen',
  'help',
  'ask',
  'call',
  'wait',
  'start',
  'finish',
  'open',
  'close',
  'use',
];

const GENERATOR_ALL_MODES = ['qcm', 'fill', 'transform', 'correction', 'translation'];
const STATIVE_VERBS = new Set(APP_DATA.stativeVerbs || []);

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const PARTICIPLE_TENSES = new Set([
  'present_perfect',
  'past_perfect',
  'future_perfect',
  'conditional_3',
  'mixed_conditional',
]);

function expandDualParticipleAnswers(answers, tenseId, verb) {
  const result = new Set(answers.filter(Boolean));
  if (!PARTICIPLE_TENSES.has(tenseId)) {
    return Array.from(result);
  }
  const allPP = getAllIrregularForms(APP_DATA.verbsByBase, verb).pp;
  if (allPP.length <= 1) {
    return Array.from(result);
  }
  const primary = allPP[0];
  const primaryRegex = new RegExp(`\\b${escapeRegex(primary)}\\b`, 'g');
  for (const base of Array.from(result)) {
    for (const alt of allPP.slice(1)) {
      const variant = base.replace(primaryRegex, alt);
      if (variant !== base) {
        result.add(variant);
      }
    }
  }
  return Array.from(result);
}

function pickTemplate(templates, usedSentences, formatSentence = null) {
  if (!Array.isArray(templates) || templates.length === 0) return null;
  if (usedSentences && usedSentences.size > 0) {
    const unused = templates.filter((tpl) => {
      const key = formatSentence ? formatSentence(tpl) : tpl.sentence || tpl.wrong || tpl.fr || '';
      return !usedSentences.has(key);
    });
    if (unused.length > 0) {
      return unused[Math.floor(Math.random() * unused.length)];
    }
    return null;
  }
  return templates[Math.floor(Math.random() * templates.length)];
}

export function buildFillAcceptedAnswers(sentence, answer) {
  if (!sentence || !answer) return [];
  const accepted = new Set();
  const cleanSentence = String(sentence).replace(/\s*\([^)]*\)/g, '');
  const blanks = (cleanSentence.match(/___/g) || []).length;
  const rawAnswer = String(answer).trim();
  const slashParts = rawAnswer.includes('/')
    ? rawAnswer
        .split('/')
        .map((p) => p.trim())
        .filter(Boolean)
    : null;
  const answerParts =
    blanks > 1 && slashParts && slashParts.length >= blanks ? slashParts : rawAnswer.split(/\s+/);

  if (blanks === 1) {
    const full = cleanSentence.replace('___', answer).replace(/\s+/g, ' ').trim();
    accepted.add(full);
    const prefixBeforeBlank = cleanSentence.split('___')[0].trim();
    if (prefixBeforeBlank) {
      accepted.add(`${prefixBeforeBlank} ${answer}`.replace(/\s+/g, ' ').trim());
    }
  } else if (blanks > 1 && answerParts.length >= blanks) {
    let idx = 0;
    const filled = cleanSentence
      .replace(/___/g, () => {
        idx += 1;
        if (idx < blanks) return answerParts[idx - 1];
        return answerParts.slice(idx - 1).join(' ');
      })
      .replace(/\s+/g, ' ')
      .trim();
    accepted.add(filled);
    // Also accept the span from first blank to last blank (e.g. "Did they win")
    const escapedFirst = escapeRegex(answerParts[0]);
    const escapedRest = answerParts.slice(1).map(escapeRegex).join('\\s+');
    const spanRegex = new RegExp(`${escapedFirst}\\s+(.+?)\\s+${escapedRest}`, 'i');
    const spanMatch = filled.match(spanRegex);
    if (spanMatch) {
      accepted.add(`${answerParts[0]} ${spanMatch[1]} ${answerParts.slice(1).join(' ')}`);
    }
  }

  return Array.from(accepted);
}

export function generatePassiveQuestion(indexHint) {
  const examples = APP_DATA.passiveInfo?.examples || [
    { tense: 'Present Simple', active: 'They build houses.', passive: 'Houses are built.' },
  ];
  const item =
    typeof indexHint === 'number'
      ? examples[indexHint % examples.length]
      : examples[Math.floor(Math.random() * examples.length)];
  const acceptedAnswers = [item.passive, item.altPassive].filter(Boolean);
  return {
    type: 'transform',
    sentence: `Transformez à la voix passive :\n"${item.active}"`,
    answer: item.passive,
    acceptedAnswers,
    tenseId: 'passive_voice',
    explanation: `À la voix passive : "${item.passive}" (${item.tense})`,
  };
}

export function generateReportedQuestion(indexHint) {
  const rules = APP_DATA.reportedSpeech?.rules || [
    { direct: 'I am happy', reported: 'He said he was happy', example: 'Present -> Past' },
  ];
  const item =
    typeof indexHint === 'number'
      ? rules[indexHint % rules.length]
      : rules[Math.floor(Math.random() * rules.length)];

  if (item.example && item.example.includes('→')) {
    const [rawDirect, rawReported] = item.example.split('→').map((s) => s.trim());
    const directClean = rawDirect.replace(/^["«]|["»]$/g, '').trim();
    const reportedClean = rawReported.trim();
    const prefixMatch = reportedClean.match(/^((?:He|She|They|I|We)\s+said)/i);
    const promptHint = prefixMatch ? ` (${prefixMatch[1]}...)` : '';
    const ruleSummary = `${item.direct.replace('→', '').trim()} → ${item.reported}`;

    return {
      type: 'transform',
      sentence: `Transformez au discours indirect :\n"${directClean}"${promptHint}`,
      answer: reportedClean,
      acceptedAnswers: [reportedClean],
      tenseId: 'reported_speech',
      explanation: `Au discours indirect : "${reportedClean}" (${ruleSummary})`,
    };
  }

  return {
    type: 'transform',
    sentence: `Transformez au discours indirect :\n"${item.direct}"`,
    answer: item.reported,
    acceptedAnswers: [item.reported],
    tenseId: 'reported_speech',
    explanation: `Au discours indirect : "${item.reported}" (${item.example})`,
  };
}

const IMPERSONAL_ONLY_VERBS = new Set([
  'arise',
  'bleed',
  'burst',
  'cost',
  'freeze',
  'shine',
  'shrink',
  'sink',
  'sting',
  'stink',
  'swell',
]);

const LOWERCASE_MID_SENTENCE_RE =
  /^(?:you|he|she|it|we|they|(?:the|my|our|your|his|her|their|a|an|this|that|these|those|some|many|all)\b)/i;
const MASC_PROPER_SUBJECTS = new Set(['John']);
const FEM_PROPER_SUBJECTS = new Set(['Sarah', 'Emma']);

const CONDITIONAL_VERB_COMPLEMENTS = {
  arise: 'early',
  ask: 'for help',
  awake: 'early',
  be: 'ready',
  bear: 'the cost',
  beat: 'the record',
  become: 'ready',
  begin: 'on time',
  bend: 'the rules',
  bet: 'wisely',
  bind: 'the pages',
  bite: 'hard',
  bleed: 'heavily',
  blow: 'hard',
  break: 'the rules',
  breed: 'horses',
  bring: 'the map',
  build: 'a plan',
  burn: 'the toast',
  burst: 'suddenly',
  buy: 'a ticket',
  call: 'ahead',
  catch: 'the train',
  choose: 'carefully',
  clean: 'the room',
  cling: 'tightly',
  close: 'the door',
  come: 'early',
  cook: 'well',
  cost: 'too much',
  creep: 'quietly',
  cut: 'costs',
  deal: 'fairly',
  dig: 'deep',
  do: 'the work',
  draw: 'a plan',
  dream: 'big',
  drink: 'enough water',
  drive: 'carefully',
  eat: 'well',
  fall: 'behind',
  feed: 'the cat',
  feel: 'better',
  fight: 'bravely',
  find: 'the key',
  finish: 'on time',
  flee: 'quickly',
  fling: 'the ball',
  fly: 'direct',
  forbid: 'it',
  forget: 'the key',
  forgive: 'quickly',
  freeze: 'solid',
  get: 'help',
  give: 'a hand',
  go: 'early',
  grind: 'the coffee',
  grow: 'quickly',
  hang: 'the coat',
  have: 'enough time',
  hear: 'the news',
  help: 'others',
  hide: 'the truth',
  hit: 'the target',
  hold: 'steady',
  hurt: 'someone',
  keep: 'the promise',
  kneel: 'down',
  know: 'the rule',
  lay: 'the table',
  lead: 'the team',
  lean: 'forward',
  leap: 'forward',
  learn: 'quickly',
  leave: 'early',
  lend: 'a hand',
  let: 'them know',
  lie: 'still',
  light: 'the lamp',
  listen: 'carefully',
  lose: 'the key',
  make: 'an effort',
  mean: 'it',
  meet: 'on time',
  mistake: 'the address',
  open: 'the window',
  overcome: 'the obstacle',
  pay: 'on time',
  play: 'fair',
  put: 'effort in',
  quit: 'early',
  read: 'carefully',
  ride: 'carefully',
  ring: 'ahead',
  rise: 'early',
  run: 'fast',
  say: 'so',
  see: 'the sign',
  seek: 'advice',
  sell: 'the house',
  send: 'a message',
  set: 'an example',
  sew: 'it carefully',
  shake: 'hands',
  shine: 'brightly',
  shoot: 'accurately',
  show: 'patience',
  shrink: 'quickly',
  shut: 'the door',
  sing: 'well',
  sink: 'fast',
  sit: 'quietly',
  sleep: 'well',
  slide: 'easily',
  speak: 'clearly',
  speed: 'up',
  spell: 'it right',
  spend: 'wisely',
  spill: 'the tea',
  spin: 'fast',
  spit: 'out',
  split: 'the bill',
  spoil: 'the plan',
  spread: 'the word',
  spring: 'forward',
  stand: 'firm',
  start: 'early',
  steal: 'the show',
  stick: 'to the plan',
  sting: 'badly',
  stink: 'badly',
  strike: 'a deal',
  study: 'hard',
  swear: 'loudly',
  sweep: 'the floor',
  swell: 'quickly',
  swim: 'daily',
  swing: 'high',
  take: 'the train',
  talk: 'openly',
  teach: 'clearly',
  tear: 'the page',
  tell: 'the truth',
  think: 'ahead',
  throw: 'the ball',
  understand: 'the rule',
  undertake: 'the task',
  upset: 'everyone',
  use: 'the right method',
  wait: 'patiently',
  wake: 'up early',
  walk: 'briskly',
  watch: 'closely',
  wear: 'a coat',
  weave: 'a basket',
  weep: 'quietly',
  win: 'the match',
  wind: 'the clock',
  withdraw: 'early',
  work: 'hard',
  write: 'clearly',
};

const MISHAP_VERBS = new Set([
  'bend',
  'bite',
  'bleed',
  'break',
  'burn',
  'burst',
  'cost',
  'fall',
  'flee',
  'forbid',
  'forget',
  'freeze',
  'hide',
  'hurt',
  'lose',
  'mistake',
  'quit',
  'shrink',
  'sink',
  'spill',
  'spit',
  'spoil',
  'sting',
  'stink',
  'swear',
  'swell',
  'tear',
  'upset',
  'weep',
]);

const POSITIVE_CONSEQUENCES = [
  { base: 'succeed', pres3rd: 'succeeds', pp: 'succeeded', mixedAdv: 'today' },
  { base: 'arrive on time', pres3rd: 'arrives on time', pp: 'arrived on time', mixedAdv: 'today' },
  { base: 'save time', pres3rd: 'saves time', pp: 'saved time', mixedAdv: 'today' },
  { base: 'improve quickly', pres3rd: 'improves quickly', pp: 'improved quickly', mixedAdv: 'now' },
];

const MISHAP_CONSEQUENCES = [
  { base: 'face a delay', pres3rd: 'faces a delay', pp: 'faced a delay', mixedAdv: 'now' },
  { base: 'regret it', pres3rd: 'regrets it', pp: 'regretted it', mixedAdv: 'now' },
];

export function toMidSentenceSubject(subj) {
  const raw = String(subj || '');
  if (!raw || raw === 'I') {
    return raw;
  }
  return LOWERCASE_MID_SENTENCE_RE.test(raw) ? raw.charAt(0).toLowerCase() + raw.slice(1) : raw;
}

function getConditionalContext(subj, verb, is3rdSing) {
  const ifSubj = toMidSentenceSubject(subj);
  const ifComp = ` ${CONDITIONAL_VERB_COMPLEMENTS[verb] || 'on time'}`;

  let resSubj;
  let resIs3rd;
  const rawSubj = String(subj);
  const lower = rawSubj.toLowerCase();
  if (rawSubj === 'I') {
    resSubj = 'I';
    resIs3rd = false;
  } else if (lower === 'you' || lower === 'we' || lower === 'they') {
    resSubj = lower;
    resIs3rd = false;
  } else if (lower === 'he' || MASC_PROPER_SUBJECTS.has(rawSubj)) {
    resSubj = 'he';
    resIs3rd = true;
  } else if (lower === 'she' || FEM_PROPER_SUBJECTS.has(rawSubj)) {
    resSubj = 'she';
    resIs3rd = true;
  } else if (lower === 'it') {
    resSubj = 'it';
    resIs3rd = true;
  } else if (!is3rdSing || LOWERCASE_MID_SENTENCE_RE.test(rawSubj)) {
    resSubj = 'they';
    resIs3rd = false;
  } else {
    resSubj = rawSubj;
    resIs3rd = true;
  }

  const pool = MISHAP_VERBS.has(verb) ? MISHAP_CONSEQUENCES : POSITIVE_CONSEQUENCES;
  const safeVerb = String(verb);
  let hash = 0;
  for (let i = 0; i < safeVerb.length; i++) {
    hash = (hash * 31 + safeVerb.charCodeAt(i)) >>> 0;
  }
  const consequence = pool[hash % pool.length];
  const resPres = resIs3rd ? consequence.pres3rd : consequence.base;
  const resBase = consequence.base;
  const resPP = consequence.pp;
  const resMixedBase = `${consequence.base} ${consequence.mixedAdv}`;

  return {
    ifSubj,
    ifComp,
    resSubj,
    resIs3rd,
    resPres,
    resBase,
    resPP,
    resMixedBase,
  };
}

export function formatAtTenseFR(nameFR) {
  const label = String(nameFR || '').trim();
  if (/^Conditionnels\b/i.test(label)) {
    return `aux ${label}`;
  }
  if (/^Voix\b/i.test(label)) {
    return `à la ${label}`;
  }
  return `au ${label}`;
}

export function formatUsingTenseFR(nameFR) {
  const label = String(nameFR || '').trim();
  if (/^Conditionnels\b/i.test(label)) {
    return `les ${label}`;
  }
  if (/^Voix\b/i.test(label)) {
    return `la ${label}`;
  }
  return `le temps ${label}`;
}

function buildSentenceForTense(tenseId, subj, verb, is3rdSing, context = 'practice') {
  const ing = getIngForm(verb);
  const { past, pp } = getIrregularForms(APP_DATA.verbsByBase, verb);
  const present = getPresentSimpleForm(verb, is3rdSing, subj);
  const beNow = subj === 'I' ? 'am' : is3rdSing ? 'is' : 'are';
  const bePast = subj === 'I' || is3rdSing ? 'was' : 'were';
  const hasHave = is3rdSing ? 'has' : 'have';
  const pastForm = verb === 'be' ? bePast : past;
  const cond2Past = verb === 'be' ? 'were' : pastForm;
  const cond = getConditionalContext(subj, verb, is3rdSing);

  const sentences = {
    present_simple: `${subj} ${present} every day.`,
    present_continuous: `${subj} ${beNow} ${ing} right now.`,
    present_perfect: `${subj} ${hasHave} ${pp} already.`,
    present_perfect_continuous: `${subj} ${hasHave} been ${ing} for two hours.`,
    past_simple: `${subj} ${pastForm} yesterday.`,
    past_continuous: `${subj} ${bePast} ${ing} when I arrived.`,
    past_perfect: `${subj} had ${pp} before I arrived.`,
    past_perfect_continuous: `${subj} had been ${ing} for two hours before I arrived.`,
    future_will: `${subj} will ${verb} tomorrow.`,
    future_going_to: `${subj} ${beNow} going to ${verb} next week.`,
    future_continuous: `${subj} will be ${ing} tomorrow evening.`,
    future_perfect: `${subj} will have ${pp} by tomorrow.`,
    future_perfect_continuous: `${subj} will have been ${ing} for two hours by then.`,
    conditional_0: `If ${cond.ifSubj} ${present}${cond.ifComp}, ${cond.resSubj} ${cond.resPres}.`,
    conditional_1: `If ${cond.ifSubj} ${present}${cond.ifComp}, ${cond.resSubj} will ${cond.resBase}.`,
    conditional_2: `If ${cond.ifSubj} ${cond2Past}${cond.ifComp}, ${cond.resSubj} would ${cond.resBase}.`,
    conditional_3: `If ${cond.ifSubj} had ${pp}${cond.ifComp}, ${cond.resSubj} would have ${cond.resPP}.`,
    mixed_conditional: `If ${cond.ifSubj} had ${pp}${cond.ifComp}, ${cond.resSubj} would ${cond.resMixedBase}.`,
  };

  return sentences[tenseId] || `${subj} ${present} ${context}.`;
}

function buildCoreClauseForTense(tenseId, subj, verb, is3rdSing) {
  const ing = getIngForm(verb);
  const { past, pp } = getIrregularForms(APP_DATA.verbsByBase, verb);
  const present = getPresentSimpleForm(verb, is3rdSing, subj);
  const beNow = subj === 'I' ? 'am' : is3rdSing ? 'is' : 'are';
  const bePast = subj === 'I' || is3rdSing ? 'was' : 'were';
  const hasHave = is3rdSing ? 'has' : 'have';
  const pastForm = verb === 'be' ? bePast : past;
  const cond2Past = verb === 'be' ? 'were' : pastForm;
  const cond = getConditionalContext(subj, verb, is3rdSing);

  const clauses = {
    present_simple: [`${subj} ${present}`, present],
    present_continuous: [`${subj} ${beNow} ${ing}`, `${beNow} ${ing}`],
    present_perfect: [`${subj} ${hasHave} ${pp}`, `${hasHave} ${pp}`],
    present_perfect_continuous: [`${subj} ${hasHave} been ${ing}`, `${hasHave} been ${ing}`],
    past_simple: [`${subj} ${pastForm}`, pastForm],
    past_continuous: [`${subj} ${bePast} ${ing}`, `${bePast} ${ing}`],
    past_perfect: [`${subj} had ${pp}`, `had ${pp}`],
    past_perfect_continuous: [`${subj} had been ${ing}`, `had been ${ing}`],
    future_will: [`${subj} will ${verb}`, `will ${verb}`],
    future_going_to: [`${subj} ${beNow} going to ${verb}`, `${beNow} going to ${verb}`],
    future_continuous: [`${subj} will be ${ing}`, `will be ${ing}`],
    future_perfect: [`${subj} will have ${pp}`, `will have ${pp}`],
    future_perfect_continuous: [`${subj} will have been ${ing}`, `will have been ${ing}`],
    conditional_0: [
      `If ${cond.ifSubj} ${present}${cond.ifComp}`,
      `If ${cond.ifSubj} ${present}`,
      present,
    ],
    conditional_1: [
      `If ${cond.ifSubj} ${present}${cond.ifComp}`,
      `If ${cond.ifSubj} ${present}`,
      present,
    ],
    conditional_2: [
      `If ${cond.ifSubj} ${cond2Past}${cond.ifComp}`,
      `If ${cond.ifSubj} ${cond2Past}`,
      cond2Past,
    ],
    conditional_3: [
      `If ${cond.ifSubj} had ${pp}${cond.ifComp}`,
      `If ${cond.ifSubj} had ${pp}`,
      `had ${pp}`,
    ],
    mixed_conditional: [
      `If ${cond.ifSubj} had ${pp}${cond.ifComp}`,
      `If ${cond.ifSubj} had ${pp}`,
      `had ${pp}`,
    ],
  };

  return clauses[tenseId] || [`${subj} ${present}`, present];
}

function buildIncorrectSentenceForTense(tenseId, subj, verb, is3rdSing) {
  const correct = buildSentenceForTense(tenseId, subj, verb, is3rdSing);
  const ing = getIngForm(verb);
  const { past } = getIrregularForms(APP_DATA.verbsByBase, verb);
  const present = getPresentSimpleForm(verb, is3rdSing, subj);
  const bePast = subj === 'I' || is3rdSing ? 'was' : 'were';
  const pastForm = verb === 'be' ? bePast : past;
  const cond = getConditionalContext(subj, verb, is3rdSing);

  let wrongPresent;
  if (verb === 'be') {
    wrongPresent = is3rdSing ? 'are' : 'is';
  } else if (verb === 'have') {
    wrongPresent = is3rdSing ? 'have' : 'has';
  } else {
    wrongPresent = is3rdSing ? verb : getPresentSimpleForm(verb, true, subj);
  }

  const allForms = getAllIrregularForms(APP_DATA.verbsByBase, verb);
  const validPastParticiples = new Set(allForms.pp);
  const wrongPastSimple = verb === pastForm ? getRegularPast(verb) : verb;
  const wrongPastPerfectParticiple = !validPastParticiples.has(pastForm)
    ? pastForm
    : !validPastParticiples.has(verb)
      ? verb
      : getIngForm(verb);
  const wrongCond1If = `will ${verb}`;
  const wrongCond2If = `would ${verb}`;

  const incorrect = {
    present_simple: `${subj} ${wrongPresent} every day.`,
    present_continuous: `${subj} ${present} right now.`,
    present_perfect: `${subj} ${pastForm} already.`,
    present_perfect_continuous: `${subj} has been ${verb} for two hours.`,
    past_simple: `${subj} ${wrongPastSimple} yesterday.`,
    past_continuous: `${subj} ${pastForm} when I arrived.`,
    past_perfect: `${subj} had ${wrongPastPerfectParticiple} before I arrived.`,
    past_perfect_continuous: `${subj} had ${ing} for two hours before I arrived.`,
    future_will: `${subj} will to ${verb} tomorrow.`,
    future_going_to: `${subj} will going to ${verb} next week.`,
    future_continuous: `${subj} will ${ing} tomorrow evening.`,
    future_perfect: `${subj} will have ${wrongPastPerfectParticiple} by tomorrow.`,
    future_perfect_continuous: `${subj} will have ${ing} for two hours by then.`,
    conditional_0: `If ${cond.ifSubj} ${wrongPresent}${cond.ifComp}, ${cond.resSubj} ${cond.resPres}.`,
    conditional_1: `If ${cond.ifSubj} ${wrongCond1If}${cond.ifComp}, ${cond.resSubj} will ${cond.resBase}.`,
    conditional_2: `If ${cond.ifSubj} ${wrongCond2If}${cond.ifComp}, ${cond.resSubj} would ${cond.resBase}.`,
    conditional_3: `If ${cond.ifSubj} ${pastForm}${cond.ifComp}, ${cond.resSubj} would have ${cond.resPP}.`,
    mixed_conditional: `If ${cond.ifSubj} ${present}${cond.ifComp}, ${cond.resSubj} would ${cond.resMixedBase}.`,
  };

  return incorrect[tenseId] === correct ? `${subj} ${ing} yesterday.` : incorrect[tenseId];
}

export function generateQCM(tense, subj, verb, is3rdSing, _difficulty, usedSentences = null) {
  let promptSentence, correctAnswer;
  let options;

  const correctForm = getConjugation(APP_DATA.verbsByBase, verb, tense.id, subj, is3rdSing);
  const aux = getAuxiliary(tense.id, subj, is3rdSing);
  const cond = getConditionalContext(subj, verb, is3rdSing);

  // HYBRID ENGINE: Try curated rich templates first (70% probability)
  if (
    APP_DATA.exerciseTemplates[tense.id] &&
    APP_DATA.exerciseTemplates[tense.id].qcm &&
    Math.random() < 0.7
  ) {
    const templates = APP_DATA.exerciseTemplates[tense.id].qcm;
    const tpl = pickTemplate(templates, usedSentences);
    if (tpl) {
      const originalAnswer = tpl.options[tpl.correct];
      const shuf = shuffle(tpl.options);
      return {
        type: 'qcm',
        sentence: tpl.sentence,
        options: shuf,
        correct: shuf.indexOf(originalAnswer),
        explanation: tpl.explanation,
        tenseId: tense.id,
        hint: `Temps : ${tense.nameFR}`,
      };
    }
  }

  // DYNAMIC GENERATION (Fallback)
  if (tense.id === 'conditional_0') {
    correctAnswer = getPresentSimpleForm(verb, is3rdSing, subj);
    promptSentence = `If ${cond.ifSubj} ___${cond.ifComp}, ${cond.resSubj} ${cond.resPres}.`;
  } else if (tense.id === 'conditional_1') {
    correctAnswer = getPresentSimpleForm(verb, is3rdSing, subj);
    promptSentence = `If ${cond.ifSubj} ___${cond.ifComp}, ${cond.resSubj} will ${cond.resBase}.`;
  } else if (tense.id === 'conditional_2') {
    const { past: pastForm } = getIrregularForms(APP_DATA.verbsByBase, verb);
    correctAnswer = verb === 'be' ? 'were' : pastForm;
    promptSentence = `If ${cond.ifSubj} ___${cond.ifComp}, ${cond.resSubj} would ${cond.resBase}.`;
  } else if (tense.id === 'conditional_3') {
    const { pp: ppForm } = getIrregularForms(APP_DATA.verbsByBase, verb);
    correctAnswer = ppForm;
    promptSentence = `If ${cond.ifSubj} had ___${cond.ifComp}, ${cond.resSubj} would have ${cond.resPP}.`;
  } else if (tense.id === 'mixed_conditional') {
    const { pp: ppForm } = getIrregularForms(APP_DATA.verbsByBase, verb);
    correctAnswer = ppForm;
    promptSentence = `If ${cond.ifSubj} had ___${cond.ifComp}, ${cond.resSubj} would ${cond.resMixedBase}.`;
  } else if (
    tense.id.includes('perfect') ||
    tense.id.includes('continuous') ||
    tense.id.includes('future')
  ) {
    if (tense.id === 'present_perfect') {
      promptSentence = `${subj} ___ recently.`;
      correctAnswer = `${aux} ${correctForm}`;
    } else if (tense.id === 'past_perfect') {
      promptSentence = `${subj} ___ before I arrived.`;
      correctAnswer = `${aux} ${correctForm}`;
    } else if (tense.id === 'present_perfect_continuous') {
      promptSentence = `${subj} ___ for two hours.`;
      correctAnswer = `${aux} ${correctForm}`;
    } else if (tense.id === 'past_perfect_continuous') {
      promptSentence = `${subj} ___ before I arrived.`;
      correctAnswer = `${aux} ${correctForm}`;
    } else if (tense.id === 'future_perfect') {
      promptSentence = `${subj} ___ by tomorrow.`;
      correctAnswer = `${aux} ${correctForm}`;
    } else if (tense.id === 'future_perfect_continuous') {
      promptSentence = `${subj} ___ for two hours by then.`;
      correctAnswer = `${aux} ${correctForm}`;
    } else if (tense.id === 'future_continuous') {
      promptSentence = `${subj} ___ tomorrow evening.`;
      correctAnswer = `${aux} ${correctForm}`;
    } else if (tense.id === 'present_continuous') {
      promptSentence = `${subj} ___ right now.`;
      correctAnswer = `${aux} ${correctForm}`;
    } else if (tense.id === 'past_continuous') {
      promptSentence = `${subj} ___ when I arrived.`;
      correctAnswer = `${aux} ${correctForm}`;
    } else if (tense.id === 'future_will') {
      promptSentence = `${subj} ___ tomorrow.`;
      correctAnswer = `will ${correctForm}`;
    } else if (tense.id === 'future_going_to') {
      const goAux = subj === 'I' ? 'am' : is3rdSing ? 'is' : 'are';
      promptSentence = `${subj} ___ next week.`;
      correctAnswer = `${goAux} going to ${correctForm}`;
    } else {
      promptSentence = `${subj} ___ tomorrow.`;
      correctAnswer = correctForm;
    }
  } else {
    if (tense.id === 'present_simple') {
      promptSentence = `${subj} ___ every day.`;
      correctAnswer = correctForm;
    } else {
      promptSentence = `${subj} ___ yesterday.`;
      correctAnswer = correctForm;
    }
  }

  // Generate distractors (O(1) lookup via verbsByBase)
  const validAnswers = [correctAnswer];
  const allIrregForms = getAllIrregularForms(APP_DATA.verbsByBase, verb);
  if (verb !== 'be' && (tense.id === 'past_simple' || tense.id === 'conditional_2')) {
    for (const p of allIrregForms.past) {
      if (!validAnswers.includes(p)) validAnswers.push(p);
    }
  } else if (tense.id === 'conditional_3' || tense.id === 'mixed_conditional') {
    for (const p of allIrregForms.pp) {
      if (!validAnswers.includes(p)) validAnswers.push(p);
    }
  } else if (
    tense.id === 'present_perfect' ||
    tense.id === 'past_perfect' ||
    tense.id === 'future_perfect'
  ) {
    for (const p of allIrregForms.pp) {
      const form = `${aux} ${p}`;
      if (!validAnswers.includes(form)) validAnswers.push(form);
    }
  }
  const isValidAnswerVariant = (candidate) =>
    validAnswers.some((valid) => candidate === valid || answerMatches(candidate, valid));

  const distractors = new Set();
  const allForms = new Set();
  const irregularEntry = APP_DATA.verbsByBase[verb];
  if (irregularEntry) {
    irregularEntry.past.split('/').forEach((p) => allForms.add(p.trim()));
    irregularEntry.pp.split('/').forEach((p) => allForms.add(p.trim()));
  }

  if (verb === 'be') {
    ['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being'].forEach((f) => allForms.add(f));
  } else if (verb === 'have') {
    ['have', 'has', 'had', 'having'].forEach((f) => allForms.add(f));
  } else {
    allForms.add(getRegularPast(verb));
    allForms.add(getIngForm(verb));
    allForms.add(getPresentSimpleForm(verb, is3rdSing, subj));
    allForms.add(getPresentSimpleForm(verb, true, subj));
  }

  allForms.delete('bes');
  allForms.delete('haves');

  for (const f of allForms) {
    if (!isValidAnswerVariant(f) && !distractors.has(f)) distractors.add(f);
    if (distractors.size >= 3) break;
  }

  if (tense.id === 'present_simple') {
    if (verb === 'be') {
      ['am', 'is', 'are', 'be', 'was', 'were'].forEach((f) => {
        if (!isValidAnswerVariant(f)) distractors.add(f);
      });
    } else if (verb === 'have') {
      ['have', 'has', 'had', 'having'].forEach((f) => {
        if (!isValidAnswerVariant(f)) distractors.add(f);
      });
    } else {
      if (is3rdSing) {
        if (!isValidAnswerVariant(verb)) distractors.add(verb);
      } else {
        const third = getPresentSimpleForm(verb, true, subj);
        if (!isValidAnswerVariant(third)) distractors.add(third);
      }
    }
  }

  distractors.delete('bes');
  distractors.delete('haves');

  options = [correctAnswer];
  for (const d of distractors) {
    if (options.length >= 4) break;
    options.push(d);
  }

  const fillers =
    verb === 'be'
      ? ['is', 'are', 'am', 'was', 'were', 'be']
      : verb === 'have'
        ? ['has', 'have', 'had', 'having']
        : [
            getRegularPast(verb),
            getIngForm(verb),
            getPresentSimpleForm(verb, true, subj),
            verb,
            `to ${verb}`,
            `will ${verb}`,
            `has ${verb}`,
            `is ${getIngForm(verb)}`,
          ];

  let fi = 0;
  while (options.length < 4 && fi < fillers.length) {
    const filler = fillers[fi];
    if (
      filler !== 'bes' &&
      filler !== 'haves' &&
      !options.includes(filler) &&
      !isValidAnswerVariant(filler)
    ) {
      options.push(filler);
    }
    fi++;
  }
  options = options.filter((opt) => opt !== 'bes' && opt !== 'haves').slice(0, 4);

  const shuffled = shuffle(options);
  const correctIndex = shuffled.indexOf(correctAnswer);

  return {
    type: 'qcm',
    sentence: promptSentence,
    options: shuffled,
    correct: correctIndex,
    explanation: `La forme correcte est "${correctAnswer}". ${tense.nameFR} : ${tense.structure}`,
    tenseId: tense.id,
    hint: `Temps : ${tense.nameFR}`,
  };
}

export function generateFill(tense, subj, verb, is3rdSing, usedSentences = null) {
  // HYBRID ENGINE: Try curated rich templates first (70% probability)
  if (
    APP_DATA.exerciseTemplates[tense.id] &&
    APP_DATA.exerciseTemplates[tense.id].fill &&
    Math.random() < 0.7
  ) {
    const templates = APP_DATA.exerciseTemplates[tense.id].fill;
    const tpl = pickTemplate(templates, usedSentences);
    if (tpl) {
      return {
        type: 'fill',
        sentence: tpl.sentence,
        answer: tpl.answer,
        acceptedAnswers: buildFillAcceptedAnswers(tpl.sentence, tpl.answer),
        tenseId: tense.id,
        explanation: `${tpl.explanation} (${tense.nameFR})`,
      };
    }
  }

  // DYNAMIC GENERATION (Fallback)
  let fullSentence, answer;
  const altAnswers = [];
  const allIrreg = getAllIrregularForms(APP_DATA.verbsByBase, verb);

  if (tense.id === 'present_simple') {
    fullSentence = `${subj} ___ (${verb}) every morning.`;
    answer = getPresentSimpleForm(verb, is3rdSing, subj);
  } else if (tense.id === 'present_continuous') {
    const contAux = subj === 'I' ? 'am' : is3rdSing ? 'is' : 'are';
    fullSentence = `${subj} ___ (${verb}) at the moment.`;
    answer = `${contAux} ${getIngForm(verb)}`;
  } else if (tense.id === 'past_simple') {
    const { past: pastForm } = getIrregularForms(APP_DATA.verbsByBase, verb);
    const actualPast = verb === 'be' ? (subj === 'I' || is3rdSing ? 'was' : 'were') : pastForm;
    fullSentence = `${subj} ___ (${verb}) last week.`;
    answer = actualPast;
    if (verb !== 'be') {
      altAnswers.push(...allIrreg.past.slice(1));
    }
  } else if (tense.id === 'present_perfect') {
    const { pp: ppForm } = getIrregularForms(APP_DATA.verbsByBase, verb);
    const hasAux = is3rdSing ? 'has' : 'have';
    fullSentence = `${subj} ___ (${verb}) already.`;
    answer = `${hasAux} ${ppForm}`;
    altAnswers.push(...allIrreg.pp.slice(1).map((p) => `${hasAux} ${p}`));
  } else if (tense.id === 'future_will') {
    fullSentence = `${subj} ___ (${verb}) tomorrow.`;
    answer = `will ${verb}`;
  } else if (tense.id === 'future_going_to') {
    const goAux = subj === 'I' ? 'am' : is3rdSing ? 'is' : 'are';
    fullSentence = `${subj} ___ (${verb}) next month.`;
    answer = `${goAux} going to ${verb}`;
  } else if (tense.id === 'past_continuous') {
    const contAux = subj === 'I' || is3rdSing ? 'was' : 'were';
    fullSentence = `${subj} ___ (${verb}) when I arrived.`;
    answer = `${contAux} ${getIngForm(verb)}`;
  } else if (tense.id === 'present_perfect_continuous') {
    const hasAux = is3rdSing ? 'has' : 'have';
    fullSentence = `${subj} ___ (${verb}) for two hours.`;
    answer = `${hasAux} been ${getIngForm(verb)}`;
  } else if (tense.id === 'past_perfect') {
    const { pp: ppForm } = getIrregularForms(APP_DATA.verbsByBase, verb);
    fullSentence = `${subj} ___ (${verb}) before I arrived.`;
    answer = `had ${ppForm}`;
    altAnswers.push(...allIrreg.pp.slice(1).map((p) => `had ${p}`));
  } else if (tense.id === 'past_perfect_continuous') {
    fullSentence = `${subj} ___ (${verb}) for two hours before I arrived.`;
    answer = `had been ${getIngForm(verb)}`;
  } else if (tense.id === 'future_continuous') {
    fullSentence = `${subj} ___ (${verb}) tomorrow evening.`;
    answer = `will be ${getIngForm(verb)}`;
  } else if (tense.id === 'future_perfect') {
    const { pp: ppForm } = getIrregularForms(APP_DATA.verbsByBase, verb);
    fullSentence = `${subj} ___ (${verb}) by tomorrow.`;
    answer = `will have ${ppForm}`;
    altAnswers.push(...allIrreg.pp.slice(1).map((p) => `will have ${p}`));
  } else if (tense.id === 'future_perfect_continuous') {
    fullSentence = `${subj} ___ (${verb}) for two hours by then.`;
    answer = `will have been ${getIngForm(verb)}`;
  } else if (tense.id === 'conditional_0') {
    const cond = getConditionalContext(subj, verb, is3rdSing);
    const present = getPresentSimpleForm(verb, is3rdSing, subj);
    fullSentence = `If ${cond.ifSubj} ___ (${verb})${cond.ifComp}, ${cond.resSubj} ${cond.resPres}.`;
    answer = present;
  } else if (tense.id === 'conditional_1') {
    const cond = getConditionalContext(subj, verb, is3rdSing);
    const present = getPresentSimpleForm(verb, is3rdSing, subj);
    fullSentence = `If ${cond.ifSubj} ___ (${verb})${cond.ifComp}, ${cond.resSubj} will ${cond.resBase}.`;
    answer = present;
  } else if (tense.id === 'conditional_2') {
    const cond = getConditionalContext(subj, verb, is3rdSing);
    const { past: pastForm } = getIrregularForms(APP_DATA.verbsByBase, verb);
    const actualPast = verb === 'be' ? 'were' : pastForm;
    fullSentence = `If ${cond.ifSubj} ___ (${verb})${cond.ifComp}, ${cond.resSubj} would ${cond.resBase}.`;
    answer = actualPast;
    if (verb !== 'be') {
      altAnswers.push(...allIrreg.past.slice(1));
    }
  } else if (tense.id === 'conditional_3') {
    const cond = getConditionalContext(subj, verb, is3rdSing);
    const { pp: ppForm } = getIrregularForms(APP_DATA.verbsByBase, verb);
    fullSentence = `If ${cond.ifSubj} had ___ (${verb})${cond.ifComp}, ${cond.resSubj} would have ${cond.resPP}.`;
    answer = ppForm;
    altAnswers.push(...allIrreg.pp.slice(1));
  } else if (tense.id === 'mixed_conditional') {
    const cond = getConditionalContext(subj, verb, is3rdSing);
    const { pp: ppForm } = getIrregularForms(APP_DATA.verbsByBase, verb);
    fullSentence = `If ${cond.ifSubj} had ___ (${verb})${cond.ifComp}, ${cond.resSubj} would ${cond.resMixedBase}.`;
    answer = ppForm;
    altAnswers.push(...allIrreg.pp.slice(1));
  } else {
    const { pp: ppForm } = getIrregularForms(APP_DATA.verbsByBase, verb);
    const hasAux = is3rdSing ? 'has' : 'have';
    fullSentence = `${subj} ___ (${verb}) recently.`;
    answer = `${hasAux} ${ppForm}`;
    altAnswers.push(...allIrreg.pp.slice(1).map((p) => `${hasAux} ${p}`));
  }

  const acceptedSet = new Set(buildFillAcceptedAnswers(fullSentence, answer));
  for (const alt of altAnswers) {
    acceptedSet.add(alt);
    for (const expanded of buildFillAcceptedAnswers(fullSentence, alt)) {
      acceptedSet.add(expanded);
    }
  }

  return {
    type: 'fill',
    sentence: fullSentence,
    answer: answer,
    acceptedAnswers: Array.from(acceptedSet),
    tenseId: tense.id,
    explanation: `La réponse est "${answer}". ${tense.nameFR} : ${tense.structure}`,
  };
}

export function generateTransform(tense, subj, verb, is3rdSing) {
  let affirmative, negative, question;
  let negCore, qCore;
  const s = toMidSentenceSubject(subj);
  const cond = getConditionalContext(subj, verb, is3rdSing);
  const resDo = cond.resIs3rd ? 'does' : 'do';
  const resDoNeg = cond.resIs3rd ? "doesn't" : "don't";
  const ing = getIngForm(verb);
  const { past, pp } = getIrregularForms(APP_DATA.verbsByBase, verb);
  const present = getPresentSimpleForm(verb, is3rdSing, subj);
  const beNow = subj === 'I' ? 'am' : is3rdSing ? 'is' : 'are';
  const beNowCap = subj === 'I' ? 'Am' : is3rdSing ? 'Is' : 'Are';
  const bePast = subj === 'I' || is3rdSing ? 'was' : 'were';
  const bePastCap = subj === 'I' || is3rdSing ? 'Was' : 'Were';
  const hasHave = is3rdSing ? 'has' : 'have';
  const hasHaveCap = is3rdSing ? 'Has' : 'Have';
  const pastForm = verb === 'be' ? bePast : past;

  affirmative = buildSentenceForTense(tense.id, subj, verb, is3rdSing);

  if (tense.id === 'present_simple') {
    affirmative = `${subj} ${present} every day.`;
    if (verb === 'be') {
      const beNowNeg = subj === 'I' ? 'am not' : is3rdSing ? "isn't" : "aren't";
      negative = `${subj} ${beNowNeg} every day.`;
      question = `${beNowCap} ${s} every day?`;
      negCore = `${subj} ${beNowNeg}`;
      qCore = `${beNowCap} ${s}?`;
    } else {
      negative = `${subj} ${is3rdSing ? "doesn't" : "don't"} ${verb} every day.`;
      question = `${is3rdSing ? 'Does' : 'Do'} ${s} ${verb} every day?`;
      negCore = `${subj} ${is3rdSing ? "doesn't" : "don't"} ${verb}`;
      qCore = `${is3rdSing ? 'Does' : 'Do'} ${s} ${verb}?`;
    }
  } else if (tense.id === 'past_simple') {
    affirmative = `${subj} ${pastForm} yesterday.`;
    if (verb === 'be') {
      const bePastNeg = subj === 'I' || is3rdSing ? "wasn't" : "weren't";
      negative = `${subj} ${bePastNeg} yesterday.`;
      question = `${bePastCap} ${s} yesterday?`;
      negCore = `${subj} ${bePastNeg}`;
      qCore = `${bePastCap} ${s}?`;
    } else {
      negative = `${subj} didn't ${verb} yesterday.`;
      question = `Did ${s} ${verb} yesterday?`;
      negCore = `${subj} didn't ${verb}`;
      qCore = `Did ${s} ${verb}?`;
    }
  } else if (tense.id === 'present_continuous') {
    const beNowNeg = subj === 'I' ? 'am not' : is3rdSing ? 'is not' : 'are not';
    negative = `${subj} ${beNowNeg} ${ing}.`;
    question = `${beNowCap} ${s} ${ing}?`;
    negCore = `${subj} ${beNowNeg} ${ing} right now.`;
    qCore = `${beNowCap} ${s} ${ing} right now?`;
  } else if (tense.id === 'past_continuous') {
    const bePastNeg = subj === 'I' || is3rdSing ? 'was not' : 'were not';
    negative = `${subj} ${bePastNeg} ${ing}.`;
    question = `${bePastCap} ${s} ${ing}?`;
    negCore = `${subj} ${bePastNeg} ${ing} when I arrived.`;
    qCore = `${bePastCap} ${s} ${ing} when I arrived?`;
  } else if (tense.id === 'present_perfect') {
    negative = `${subj} ${hasHave}n't ${pp}.`;
    question = `${hasHaveCap} ${s} ${pp}?`;
    negCore = `${subj} ${hasHave}n't ${pp} yet.`;
    qCore = `${hasHaveCap} ${s} ${pp} already?`;
  } else if (tense.id === 'present_perfect_continuous') {
    negative = `${subj} ${hasHave}n't been ${ing}.`;
    question = `${hasHaveCap} ${s} been ${ing}?`;
    negCore = `${subj} ${hasHave}n't been ${ing} for two hours.`;
    qCore = `${hasHaveCap} ${s} been ${ing} for two hours?`;
  } else if (tense.id === 'past_perfect') {
    negative = `${subj} hadn't ${pp}.`;
    question = `Had ${s} ${pp}?`;
    negCore = `${subj} hadn't ${pp} before I arrived.`;
    qCore = `Had ${s} ${pp} before I arrived?`;
  } else if (tense.id === 'past_perfect_continuous') {
    negative = `${subj} hadn't been ${ing}.`;
    question = `Had ${s} been ${ing}?`;
    negCore = `${subj} hadn't been ${ing} for two hours before I arrived.`;
    qCore = `Had ${s} been ${ing} for two hours before I arrived?`;
  } else if (tense.id === 'future_will') {
    negative = `${subj} won't ${verb}.`;
    question = `Will ${s} ${verb}?`;
    negCore = `${subj} won't ${verb} tomorrow.`;
    qCore = `Will ${s} ${verb} tomorrow?`;
  } else if (tense.id === 'future_going_to') {
    negative = `${subj} ${beNow} not going to ${verb}.`;
    question = `${beNowCap} ${s} going to ${verb}?`;
    negCore = `${subj} ${beNow} not going to ${verb} next week.`;
    qCore = `${beNowCap} ${s} going to ${verb} next week?`;
  } else if (tense.id === 'future_continuous') {
    negative = `${subj} won't be ${ing}.`;
    question = `Will ${s} be ${ing}?`;
    negCore = `${subj} won't be ${ing} tomorrow evening.`;
    qCore = `Will ${s} be ${ing} tomorrow evening?`;
  } else if (tense.id === 'future_perfect') {
    negative = `${subj} won't have ${pp}.`;
    question = `Will ${s} have ${pp}?`;
    negCore = `${subj} won't have ${pp} by tomorrow.`;
    qCore = `Will ${s} have ${pp} by tomorrow?`;
  } else if (tense.id === 'future_perfect_continuous') {
    negative = `${subj} won't have been ${ing}.`;
    question = `Will ${s} have been ${ing}?`;
    negCore = `${subj} won't have been ${ing} for two hours by then.`;
    qCore = `Will ${s} have been ${ing} for two hours by then?`;
  } else if (tense.id === 'conditional_0') {
    if (verb === 'be') {
      const bePresNeg = subj === 'I' ? 'am not' : is3rdSing ? "isn't" : "aren't";
      negative = `If ${cond.ifSubj} ${bePresNeg}${cond.ifComp}, ${cond.resSubj} ${resDoNeg} ${cond.resBase}.`;
      question = `If ${cond.ifSubj} ${present}${cond.ifComp}, ${resDo} ${cond.resSubj} ${cond.resBase}?`;
    } else {
      negative = `If ${cond.ifSubj} ${is3rdSing ? "doesn't" : "don't"} ${verb}${cond.ifComp}, ${cond.resSubj} ${resDoNeg} ${cond.resBase}.`;
      question = `If ${cond.ifSubj} ${present}${cond.ifComp}, ${resDo} ${cond.resSubj} ${cond.resBase}?`;
    }
  } else if (tense.id === 'conditional_1') {
    if (verb === 'be') {
      const bePresNeg = subj === 'I' ? 'am not' : is3rdSing ? "isn't" : "aren't";
      negative = `If ${cond.ifSubj} ${bePresNeg}${cond.ifComp}, ${cond.resSubj} won't ${cond.resBase}.`;
      question = `If ${cond.ifSubj} ${present}${cond.ifComp}, will ${cond.resSubj} ${cond.resBase}?`;
    } else {
      negative = `If ${cond.ifSubj} ${is3rdSing ? "doesn't" : "don't"} ${verb}${cond.ifComp}, ${cond.resSubj} won't ${cond.resBase}.`;
      question = `If ${cond.ifSubj} ${present}${cond.ifComp}, will ${cond.resSubj} ${cond.resBase}?`;
    }
  } else if (tense.id === 'conditional_2') {
    if (verb === 'be') {
      negative = `If ${cond.ifSubj} weren't${cond.ifComp}, ${cond.resSubj} wouldn't ${cond.resBase}.`;
      question = `If ${cond.ifSubj} were${cond.ifComp}, would ${cond.resSubj} ${cond.resBase}?`;
    } else {
      negative = `If ${cond.ifSubj} didn't ${verb}${cond.ifComp}, ${cond.resSubj} wouldn't ${cond.resBase}.`;
      question = `If ${cond.ifSubj} ${pastForm}${cond.ifComp}, would ${cond.resSubj} ${cond.resBase}?`;
    }
  } else if (tense.id === 'conditional_3') {
    negative = `If ${cond.ifSubj} hadn't ${pp}${cond.ifComp}, ${cond.resSubj} wouldn't have ${cond.resPP}.`;
    question = `If ${cond.ifSubj} had ${pp}${cond.ifComp}, would ${cond.resSubj} have ${cond.resPP}?`;
  } else if (tense.id === 'mixed_conditional') {
    negative = `If ${cond.ifSubj} hadn't ${pp}${cond.ifComp}, ${cond.resSubj} wouldn't ${cond.resMixedBase}.`;
    question = `If ${cond.ifSubj} had ${pp}${cond.ifComp}, would ${cond.resSubj} ${cond.resMixedBase}?`;
  } else {
    negative = `${subj} didn't ${verb}.`;
    question = `Did ${s} ${verb}?`;
  }

  const directions = [
    {
      dir: 'Mettez cette phrase à la forme négative :',
      answer: negative,
      alt: negCore,
    },
    {
      dir: 'Transformez en question :',
      answer: question,
      alt: qCore,
    },
  ];
  const chosen = directions[Math.floor(Math.random() * directions.length)];

  return {
    type: 'transform',
    sentence: `Phrase affirmative : "${affirmative}"\n${chosen.dir}`,
    answer: chosen.answer,
    acceptedAnswers: expandDualParticipleAnswers([chosen.answer, chosen.alt], tense.id, verb),
    tenseId: tense.id,
    explanation: `La forme ${chosen.dir.includes('négative') ? 'négative' : 'interrogative'} est : "${chosen.answer}"`,
  };
}

export function generateCorrection(tense, subj, verb, is3rdSing, usedSentences = null) {
  if (
    APP_DATA.exerciseTemplates[tense.id] &&
    APP_DATA.exerciseTemplates[tense.id].correction &&
    Math.random() < 0.7
  ) {
    const templates = APP_DATA.exerciseTemplates[tense.id].correction;
    const formatCorrection = (item) => `Trouvez l'erreur et corrigez-la :\n"${item.wrong}"`;
    const tpl = pickTemplate(templates, usedSentences, formatCorrection);
    if (tpl) {
      return {
        type: 'correction',
        sentence: formatCorrection(tpl),
        answer: tpl.answer,
        acceptedAnswers: tpl.acceptedAnswers || [],
        tenseId: tense.id,
        explanation: `${tpl.explanation} (${tense.nameFR} : "${tpl.answer}")`,
      };
    }
  }

  const correctSentence = buildSentenceForTense(tense.id, subj, verb, is3rdSing);
  const incorrectSentence = buildIncorrectSentenceForTense(tense.id, subj, verb, is3rdSing);
  const coreClauses = buildCoreClauseForTense(tense.id, subj, verb, is3rdSing);

  return {
    type: 'correction',
    sentence: `Trouvez l'erreur et corrigez-la :\n"${incorrectSentence}"`,
    answer: correctSentence,
    acceptedAnswers: expandDualParticipleAnswers([correctSentence, ...coreClauses], tense.id, verb),
    tenseId: tense.id,
    explanation: `La phrase correcte ${formatAtTenseFR(tense.nameFR)} est : "${correctSentence}"`,
  };
}

export function generateTranslation(tense, subj, verb, is3rdSing, usedSentences = null) {
  if (
    APP_DATA.exerciseTemplates[tense.id] &&
    APP_DATA.exerciseTemplates[tense.id].translation &&
    Math.random() < 0.7
  ) {
    const templates = APP_DATA.exerciseTemplates[tense.id].translation;
    const formatTranslation = (item) =>
      `Traduisez en anglais en utilisant ${formatUsingTenseFR(tense.nameFR)} :\n« ${item.fr} » (${item.hint})`;
    const tpl = pickTemplate(templates, usedSentences, formatTranslation);
    if (tpl) {
      return {
        type: 'translation',
        sentence: formatTranslation(tpl),
        answer: tpl.answer,
        acceptedAnswers: tpl.acceptedAnswers || [],
        tenseId: tense.id,
        explanation: `${tpl.explanation} (${tense.nameFR})`,
      };
    }
  }

  const answer = buildSentenceForTense(tense.id, subj, verb, is3rdSing);
  const coreClauses = buildCoreClauseForTense(tense.id, subj, verb, is3rdSing);

  return {
    type: 'translation',
    sentence: `Traduisez en anglais en utilisant ${formatUsingTenseFR(tense.nameFR)} :\n"${subj} / ${verb}"`,
    answer,
    acceptedAnswers: expandDualParticipleAnswers([answer, ...coreClauses], tense.id, verb),
    tenseId: tense.id,
    explanation: `La traduction correcte ${formatAtTenseFR(tense.nameFR)} est : "${answer}"`,
  };
}

export function generateSingleQuestion(
  mode,
  tense,
  subjects,
  verbs,
  difficulty,
  usedSentences = null,
  attemptOffset = 0,
) {
  const subjIndex = (Math.floor(Math.random() * subjects.length) + attemptOffset) % subjects.length;
  const subj = subjects[subjIndex];
  const continuousFiltered = tense?.id?.includes('continuous')
    ? verbs.filter((v) => !STATIVE_VERBS.has(v))
    : verbs;
  const humanFiltered =
    String(subj || '').toLowerCase() !== 'it'
      ? continuousFiltered.filter((v) => !IMPERSONAL_ONLY_VERBS.has(v))
      : continuousFiltered;
  const eligibleVerbs = humanFiltered.length > 0 ? humanFiltered : continuousFiltered;
  const verbPool = eligibleVerbs.length > 0 ? eligibleVerbs : GENERATOR_REGULAR_VERBS;
  const verbIndex = (Math.floor(Math.random() * verbPool.length) + attemptOffset) % verbPool.length;
  const verb = verbPool[verbIndex];
  const is3rdSing = !NON_3RD_SING_SUBJECTS.has(subj);

  switch (mode) {
    case 'qcm':
      return generateQCM(tense, subj, verb, is3rdSing, difficulty, usedSentences);
    case 'fill':
      return generateFill(tense, subj, verb, is3rdSing, usedSentences);
    case 'transform':
      return generateTransform(tense, subj, verb, is3rdSing);
    case 'correction':
      return generateCorrection(tense, subj, verb, is3rdSing, usedSentences);
    case 'translation':
      return generateTranslation(tense, subj, verb, is3rdSing, usedSentences);
    default:
      return generateQCM(tense, subj, verb, is3rdSing, difficulty, usedSentences);
  }
}

export function generateQuestions(
  mode,
  tenseFilter,
  difficulty,
  count = 10,
  isRevision = false,
  lessonId = null,
) {
  if (lessonId === 'l_passive') {
    const examples = APP_DATA.passiveInfo?.examples || [];
    const indices = shuffle(Array.from({ length: Math.max(examples.length, 1) }, (_, i) => i));
    return Array.from({ length: count }, (_, i) =>
      generatePassiveQuestion(indices[i % indices.length]),
    );
  }
  if (lessonId === 'l_reported') {
    const rules = APP_DATA.reportedSpeech?.rules || [];
    const indices = shuffle(Array.from({ length: Math.max(rules.length, 1) }, (_, i) => i));
    return Array.from({ length: count }, (_, i) =>
      generateReportedQuestion(indices[i % indices.length]),
    );
  }

  const questions = [];
  const usedSentences = new Set();
  const subjects = GENERATOR_SUBJECTS;
  const allVerbs = [...GENERATOR_REGULAR_VERBS, ...APP_DATA.irregularVerbs.map((v) => v.base)];

  const tenses =
    tenseFilter && tenseFilter.length > 0 ? tenseFilter : APP_DATA.tenses.map((t) => t.id);

  let passiveOrder = null;
  let passiveCursor = 0;
  let reportedOrder = null;
  let reportedCursor = 0;

  for (let i = 0; i < count; i++) {
    const tenseId = isRevision
      ? tenses[i % tenses.length]
      : tenses[Math.floor(Math.random() * tenses.length)];

    if (tenseId === 'passive_voice') {
      if (!passiveOrder) {
        const examples = APP_DATA.passiveInfo?.examples || [];
        passiveOrder = shuffle(
          Array.from({ length: Math.max(examples.length, 1) }, (_, idx) => idx),
        );
      }
      const q = generatePassiveQuestion(passiveOrder[passiveCursor % passiveOrder.length]);
      passiveCursor++;
      usedSentences.add(q.sentence);
      questions.push(q);
      continue;
    }

    if (tenseId === 'reported_speech') {
      if (!reportedOrder) {
        const rules = APP_DATA.reportedSpeech?.rules || [];
        reportedOrder = shuffle(Array.from({ length: Math.max(rules.length, 1) }, (_, idx) => idx));
      }
      const q = generateReportedQuestion(reportedOrder[reportedCursor % reportedOrder.length]);
      reportedCursor++;
      usedSentences.add(q.sentence);
      questions.push(q);
      continue;
    }

    const tense = APP_DATA.tensesById[tenseId];
    if (!tense) continue;

    let selectedQuestion = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const modeType =
        mode === 'mixed'
          ? GENERATOR_ALL_MODES[Math.floor(Math.random() * GENERATOR_ALL_MODES.length)]
          : mode;
      const candidate = generateSingleQuestion(
        modeType,
        tense,
        subjects,
        allVerbs,
        difficulty,
        usedSentences,
        attempt,
      );
      if (candidate) {
        selectedQuestion = candidate;
        if (!usedSentences.has(candidate.sentence)) {
          break;
        }
      }
    }

    if (selectedQuestion) {
      usedSentences.add(selectedQuestion.sentence);
      selectedQuestion.tenseId = tenseId;
      questions.push(selectedQuestion);
    }
  }
  return questions;
}
