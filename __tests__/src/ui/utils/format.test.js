import { describe, expect, it } from 'vitest';
import { APP_DATA } from '../../../../src/data/index.js';
import {
  formatChartTopicLabel,
  formatRevisionPriorityLabel,
  truncateText,
} from '../../../../src/ui/utils/format.js';

describe('UI formatting utilities (format.js)', () => {
  it('truncates long strings cleanly without producing double ellipses or cutting mid-punctuation', () => {
    expect(truncateText()).toBe('');
    expect(truncateText(null, 50)).toBe('');
    expect(truncateText('Phrase courte.', 120)).toBe('Phrase courte.');
    expect(truncateText('Exact.', 6)).toBe('Exact.');
    expect(truncateText('Bonjour, monde entier !', 9)).toBe('Bonjour...');
    expect(truncateText('Une phrase terminée. Suite inutile', 20)).toBe('Une phrase terminée...');
  });

  it('produces unique compact chart labels for all 18 tenses and 2 special topics plus fallbacks', () => {
    expect(formatChartTopicLabel(null)).toBe('');
    expect(formatChartTopicLabel({})).toBe('');

    const allTopics = [...APP_DATA.tenses, ...Object.values(APP_DATA.specialTopicsById)];
    const labels = allTopics.map((topic) => formatChartTopicLabel(topic));
    expect(labels).toHaveLength(20);
    expect(labels.every((label) => label.length > 0 && label.length <= 15)).toBe(true);
    expect(new Set(labels).size).toBe(20);

    expect(
      formatChartTopicLabel({ id: 'custom_1', nameFR: 'Temps continu (forme rare)' }),
    ).toBe('Temps cont.');
    expect(formatChartTopicLabel({ name: 'Past Perfect Continuous' })).toBe('Past Perf. Cont.');
    expect(formatChartTopicLabel({ id: 'raw_topic' })).toBe('raw_topic');
  });

  it('formats explicit revision priority labels across error thresholds', () => {
    expect(formatRevisionPriorityLabel()).toBe('Priorité : Faible');
    expect(formatRevisionPriorityLabel(0)).toBe('Priorité : Faible');
    expect(formatRevisionPriorityLabel(1)).toBe('Priorité : Faible');
    expect(formatRevisionPriorityLabel(2)).toBe('Priorité : Moyenne');
    expect(formatRevisionPriorityLabel(3)).toBe('Priorité : Moyenne');
    expect(formatRevisionPriorityLabel(4)).toBe('Priorité : Urgent');
  });
});
