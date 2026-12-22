import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockState } = vi.hoisted(() => ({
  mockState: {
    getReviewQueue: vi.fn().mockReturnValue([]),
  },
}));

vi.mock('../../../../src/core/state/State.js', () => ({
  State: mockState,
}));

vi.mock('../../../../src/ui/navigation.js', () => ({
  navigateTo: vi.fn(),
}));

vi.mock('../../../../src/ui/pages/exercises.js', () => ({
  startExercise: vi.fn(),
}));

import { renderRevision, startRevisionSession } from '../../../../src/ui/pages/reviews.js';
import { navigateTo } from '../../../../src/ui/navigation.js';
import { startExercise } from '../../../../src/ui/pages/exercises.js';

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="revisionContent"></div>';
});

describe('reviews page', () => {
  it('renders empty revision state and resets revisionBadge to 0', () => {
    document.body.innerHTML = '<span id="revisionBadge">5</span><div id="revisionContent"></div>';
    mockState.getReviewQueue.mockReturnValue([]);
    renderRevision();
    expect(document.getElementById('revisionContent').innerHTML).toContain(
      'Aucune révision en attente',
    );
    expect(document.getElementById('revisionBadge').textContent).toBe('0');
  });

  it('renders revision list with synchronized revisionBadge and explicit priority labels', () => {
    document.body.innerHTML = '<span id="revisionBadge">0</span><div id="revisionContent"></div>';
    mockState.getReviewQueue.mockReturnValue([
      { tenseId: 'present_simple', errors: 2, interval: 10 },
      { tenseId: 'reported_speech', errors: 0, interval: 15 },
    ]);
    renderRevision();
    const html = document.getElementById('revisionContent').innerHTML;
    expect(html).toContain('2 points à réviser');
    expect(html).toContain('Priorité : Moyenne');
    expect(html).toContain('Priorité : Faible');
    expect(document.getElementById('revisionBadge').textContent).toBe('2');
  });

  it('starts revision session with queue length count and isRevision flag (Issue #107)', () => {
    mockState.getReviewQueue.mockReturnValue([
      { tenseId: 'present_simple', errors: 2, interval: 10 },
      { tenseId: 'past_simple', errors: 1, interval: 20 },
    ]);
    startRevisionSession();
    expect(navigateTo).toHaveBeenCalledWith('exercises');
    vi.advanceTimersByTime(150);
    expect(startExercise).toHaveBeenCalledWith(
      'mixed',
      ['present_simple', 'past_simple'],
      'intermediate',
      2,
      null,
      true,
    );
  });

  it('does not hijack an exercise session that already started before the revision timer fires', () => {
    startExercise.mockClear();
    document.body.innerHTML =
      '<div id="revisionContent"></div><div id="page-exercises" class="page active"><div id="exerciseArea" style="display:block"></div></div>';
    mockState.getReviewQueue.mockReturnValue([
      { tenseId: 'present_simple', errors: 2, interval: 10 },
    ]);
    startRevisionSession();
    vi.advanceTimersByTime(150);
    expect(startExercise).not.toHaveBeenCalled();
  });
});
