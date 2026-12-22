import { APP_DATA } from '../../data/index.js';
import { State } from '../../core/state/State.js';
import { escapeHtml } from '../../core/security.js';
import { openTenseModal } from './lessons.js';
import { UNLOCK_THRESHOLD, isTenseUnlocked } from '../../core/progression.js';
import { truncateText } from '../utils/format.js';

export { openTenseModal };

export function renderTenses() {
  const categories = [
    { id: 'present', name: 'Présent' },
    { id: 'past', name: 'Passé' },
    { id: 'future', name: 'Futur' },
    { id: 'perfect', name: 'Parfait' },
    { id: 'conditionals', name: 'Conditionnels' },
  ];

  const tabsEl = document.getElementById('tenseCategoryTabs');
  tabsEl.innerHTML = categories
    .map(
      (cat, i) =>
        `<button type="button" class="tab ${i === 0 ? 'active' : ''}" data-action="show-tense-category" data-cat-id="${cat.id}">${cat.name}</button>`,
    )
    .join('');

  showTenseCategory('present');
}

export function showTenseCategory(category, tabEl) {
  if (tabEl) {
    document
      .querySelectorAll('#tenseCategoryTabs .tab')
      .forEach((t) => t.classList.remove('active'));
    tabEl.classList.add('active');
  }
  const tenses = APP_DATA.tenses.filter((t) => t.category === category);
  const contentEl = document.getElementById('tenseContent');
  contentEl.innerHTML = `<div class="grid" style="gap:16px">
    ${tenses
      .map((t) => {
        const isFav = typeof State?.isFavorite === 'function' ? State.isFavorite(t.id) : false;
        const unlocked = isTenseUnlocked(State?.data, t.id, APP_DATA.modules);
        const stats = State?.data?.tenseStats?.[t.id];
        const acc = stats?.total > 0 ? Math.round((stats.correct / stats.total) * 100) : null;
        const statusTagClass = !unlocked
          ? 'tag-locked'
          : acc === null || acc >= UNLOCK_THRESHOLD
            ? 'tag-green'
            : acc >= 50
              ? 'tag-orange'
              : 'tag-pink';
        const statusTagLabel = !unlocked
          ? `🔒 ${UNLOCK_THRESHOLD}% requis`
          : acc === null
            ? '🔓 Débloqué'
            : acc >= UNLOCK_THRESHOLD
              ? `✓ ${acc}%`
              : acc >= 50
                ? `📊 ${acc}%`
                : `⚠️ ${acc}%`;
        const icon = !unlocked
          ? '🔒'
          : t.level === 'beginner'
            ? '🌱'
            : t.level === 'intermediate'
              ? '🌿'
              : t.level === 'expert'
                ? '🏔️'
                : '🌳';
        return `
      <div class="lesson-card ${!unlocked ? 'locked' : ''}">
        <div class="lesson-card-trigger" data-action="open-tense-modal" data-tense-id="${escapeHtml(t.id)}" ${!unlocked ? 'data-locked="true" aria-disabled="true"' : ''} role="button" tabindex="0">
          <div class="lesson-icon" style="background:var(--primary-soft);color:var(--primary)">${icon}</div>
          <div class="lesson-info">
            <div class="lesson-title">${escapeHtml(t.nameFR)}</div>
            <div class="lesson-desc">${escapeHtml(truncateText(t.explanation || '', 120))}</div>
            <div class="lesson-meta">
              <span class="tag tag-blue">${escapeHtml(t.name || '')}</span>
              <span class="tag ${statusTagClass}">${statusTagLabel}</span>
              <span><code>${escapeHtml(t.structure)}</code></span>
            </div>
          </div>
        </div>
        <button type="button" class="fav-btn ${isFav ? 'active' : ''}" data-action="toggle-fav" data-fav-id="${escapeHtml(t.id)}" aria-label="Favori">${isFav ? '★' : '☆'}</button>
      </div>`;
      })
      .join('')}
  </div>`;
}

export function renderComparison() {
  const tabs = [
    { id: 'present', name: 'Présents' },
    { id: 'past', name: 'Passés' },
    { id: 'future', name: 'Futurs' },
    { id: 'perfect', name: 'Parfaits' },
    { id: 'conditionals', name: 'Conditionnels' },
  ];

  document.getElementById('comparisonTabs').innerHTML = tabs
    .map(
      (t, i) =>
        `<button type="button" class="tab ${i === 0 ? 'active' : ''}" data-action="show-comparison" data-comp-id="${t.id}">${t.name}</button>`,
    )
    .join('');

  showComparison('present');
}

export function showComparison(category, tabEl) {
  if (tabEl) {
    document.querySelectorAll('#comparisonTabs .tab').forEach((t) => t.classList.remove('active'));
    tabEl.classList.add('active');
  }
  const tenses = APP_DATA.tenses.filter((t) => t.category === category);
  const content = document.getElementById('comparisonContent');
  content.innerHTML = `
    <div class="table-wrapper">
      <table class="comparison-table">
        <thead><tr><th>Temps</th><th>Structure</th><th>Usage principal</th><th>Exemple</th><th>Mot-clé</th></tr></thead>
        <tbody>
          ${tenses
            .map((t) => {
              const mainUsage = Array.isArray(t.usage) ? t.usage[0] || '' : t.usage || '';
              const mainExample = Array.isArray(t.examples)
                ? t.examples[0]?.en || ''
                : t.examples?.affirmative || '';
              const signal = Array.isArray(t.signalWords) ? t.signalWords[0] || '—' : '—';
              return `
            <tr>
              <td><strong>${escapeHtml(t.nameFR)}</strong></td>
              <td><code style="font-size:0.75rem">${escapeHtml(t.structure)}</code></td>
              <td>${escapeHtml(mainUsage)}</td>
              <td><em>${escapeHtml(mainExample)}</em></td>
              <td><span class="signal-tag">${escapeHtml(signal)}</span></td>
            </tr>`;
            })
            .join('')}
        </tbody>
      </table>
    </div>
    <h3 style="margin:24px 0 12px">🔍 Comparaison détaillée</h3>
    ${tenses
      .map((t) => {
        const unlocked = isTenseUnlocked(State?.data, t.id, APP_DATA.modules);
        return `
      <div class="card ${!unlocked ? 'locked' : ''}" style="margin-bottom:12px;cursor:${unlocked ? 'pointer' : 'not-allowed'}" data-action="open-tense-modal" data-tense-id="${escapeHtml(t.id)}" ${!unlocked ? 'data-locked="true" aria-disabled="true"' : ''} role="button" tabindex="0">
        <h4>${!unlocked ? '🔒 ' : ''}${escapeHtml(t.nameFR)} vs autres</h4>
        <p style="font-size:0.9rem;color:var(--text-light);margin-top:8px">${escapeHtml(t.nuances || (t.explanation || '').substring(0, 200))}</p>
      </div>`;
      })
      .join('')}`;
}
