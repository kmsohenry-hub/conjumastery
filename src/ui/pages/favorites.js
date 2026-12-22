import { escapeHtml } from '../../core/security.js';
import { State } from '../../core/state/State.js';
import { APP_DATA } from '../../data/index.js';
import { isTenseUnlocked } from '../../core/progression.js';
import { truncateText } from '../utils/format.js';

export function renderFavorites() {
  const container = document.getElementById('favoritesContent');
  const favs = State.data.favorites;

  const emptyHtml =
    '<div class="empty-state"><div class="empty-icon">⭐</div><h3>Aucun favori</h3><p>Marquez des leçons ou des verbes comme favoris pour les retrouver ici.</p></div>';

  if (favs.length === 0) {
    container.innerHTML = emptyHtml;
    return;
  }

  const rendered = favs
    .map((f) => {
      if (f.startsWith('verb_')) {
        const verbName = f.replace('verb_', '');
        const verb = APP_DATA.verbsByBase[verbName];
        if (!verb) return '';
        return `<div class="card" style="margin-bottom:10px;display:flex;align-items:center;padding:14px 20px">
          <span class="verb-base">${escapeHtml(verb.base)}</span> → <span style="color:var(--accent)">${escapeHtml(verb.past)}</span> → <span style="color:var(--secondary)">${escapeHtml(verb.pp)}</span>
          <span style="color:var(--text-light);margin-left:8px">${escapeHtml(verb.meaning)}</span>
          <button type="button" class="fav-btn active" style="margin-left:auto" data-action="toggle-fav" data-fav-id="${escapeHtml(f)}" aria-label="Favori">★</button>
        </div>`;
      } else {
        const tense = APP_DATA.tensesById[f];
        if (tense) {
          const unlocked = isTenseUnlocked(State?.data, tense.id, APP_DATA.modules);
          return `<div class="lesson-card ${!unlocked ? 'locked' : ''}">
          <div class="lesson-card-trigger" data-action="open-tense-modal" data-tense-id="${escapeHtml(f)}" ${!unlocked ? 'data-locked="true" aria-disabled="true"' : ''} role="button" tabindex="0">
            <div class="lesson-icon" style="background:var(--primary-soft);color:var(--primary)">${!unlocked ? '🔒' : '📖'}</div>
            <div class="lesson-info">
              <div class="lesson-title">${escapeHtml(tense.nameFR)}</div>
              <div class="lesson-desc">${escapeHtml(truncateText(tense.explanation || '', 80))}</div>
            </div>
          </div>
          <button type="button" class="fav-btn active" data-action="toggle-fav" data-fav-id="${escapeHtml(f)}" aria-label="Favori">★</button>
        </div>`;
        }
      }
      return '';
    })
    .filter(Boolean)
    .join('');

  container.innerHTML = rendered || emptyHtml;
}

export function toggleFav(item, btn) {
  if (State.isFavorite(item)) {
    State.removeFavorite(item);
    if (btn) {
      btn.classList.remove('active');
      btn.textContent = '☆';
    }
  } else {
    State.addFavorite(item);
    if (btn) {
      btn.classList.add('active');
      btn.textContent = '★';
    }
  }
  if (document.getElementById('page-favorites')?.classList.contains('active')) {
    renderFavorites();
  }
}
