const CHART_TOPIC_LABELS = {
  present_simple: 'Prés. simple',
  present_continuous: 'Prés. cont.',
  present_perfect: 'Pres. Perf.',
  present_perfect_continuous: 'Pres. P. Cont.',
  past_simple: 'Prétérit',
  past_continuous: 'Prét. cont.',
  past_perfect: 'Past Perf.',
  past_perfect_continuous: 'Past P. Cont.',
  future_will: 'Futur (will)',
  future_going_to: 'Going to',
  future_continuous: 'Futur cont.',
  future_perfect: 'Futur ant.',
  future_perfect_continuous: 'Fut. P. Cont.',
  conditional_0: 'Cond. 0',
  conditional_1: '1er cond.',
  conditional_2: '2e cond.',
  conditional_3: '3e cond.',
  mixed_conditional: 'Cond. mixtes',
  passive_voice: 'Voix passive',
  reported_speech: 'Disc. ind.',
};

export function truncateText(text, maxLength = 120) {
  const raw = String(text || '').trim();
  if (raw.length <= maxLength) {
    return raw;
  }
  const sliced = raw.slice(0, maxLength).replace(/[\s.,;:!?…]+$/, '');
  return `${sliced}...`;
}

export function formatChartTopicLabel(topic) {
  if (!topic) {
    return '';
  }
  if (topic.id && CHART_TOPIC_LABELS[topic.id]) {
    return CHART_TOPIC_LABELS[topic.id];
  }
  return String(topic.nameFR || topic.name || topic.id || '')
    .replace(/\s*\([^)]*\)/, '')
    .replace(/Continuous/gi, 'Cont.')
    .replace(/continu/gi, 'cont.')
    .replace(/Perfect/gi, 'Perf.')
    .trim();
}

export function formatRevisionPriorityLabel(errors) {
  const count = Number(errors) || 0;
  if (count > 3) {
    return 'Priorité : Urgent';
  }
  if (count > 1) {
    return 'Priorité : Moyenne';
  }
  return 'Priorité : Faible';
}
