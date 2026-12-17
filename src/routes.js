export const CANONICAL_ORIGIN = 'https://conjumastery.vercel.app';
export const SITE_NAME = 'ConjuMastery';
export const OG_IMAGE_URL = `${CANONICAL_ORIGIN}/og-image.png`;
export const DEFAULT_PAGE = 'dashboard';

export const ROUTES = Object.freeze([
  Object.freeze({
    page: 'dashboard',
    path: '/',
    heading: 'Tableau de bord',
    title: 'ConjuMastery | Conjugaison anglaise, 18 temps et exercices',
    description:
      'Apprends la conjugaison anglaise britannique : les 18 temps verbaux, 143 verbes irréguliers, exercices interactifs et répétition espacée. Gratuit, sans inscription.',
    indexable: true,
  }),
  Object.freeze({
    page: 'lessons',
    path: '/lecons',
    heading: 'Leçons',
    title: 'Leçons de conjugaison anglaise, parcours complet | ConjuMastery',
    description:
      "Un parcours module par module, du débutant à l'avancé, pour maîtriser la conjugaison anglaise britannique.",
    indexable: true,
  }),
  Object.freeze({
    page: 'exercises',
    path: '/exercices',
    heading: 'Exercices',
    title: 'Exercices de conjugaison anglaise | ConjuMastery',
    description:
      "QCM, phrases à compléter, transformations et corrections d'erreurs pour pratiquer la conjugaison anglaise.",
    indexable: true,
  }),
  Object.freeze({
    page: 'test',
    path: '/test',
    heading: 'Mode Test',
    title: 'Test de conjugaison anglaise, évalue ton niveau | ConjuMastery',
    description: 'Un test complet de 20 questions pour évaluer ton niveau en conjugaison anglaise.',
    indexable: true,
  }),
  Object.freeze({
    page: 'tenses',
    path: '/temps-verbaux',
    heading: 'Temps verbaux',
    title: 'Les 18 temps verbaux anglais, guide complet | ConjuMastery',
    description:
      'Structures, usages et règles des 18 temps verbaux anglais, avec exercices pour chacun.',
    indexable: true,
  }),
  Object.freeze({
    page: 'verbs',
    path: '/verbes-irreguliers',
    heading: 'Verbes irréguliers',
    title: '143 verbes irréguliers anglais, les 3 formes | ConjuMastery',
    description:
      'Base, prétérit et participe passé de 143 verbes irréguliers anglais, à rechercher et à apprendre.',
    indexable: true,
  }),
  Object.freeze({
    page: 'comparison',
    path: '/comparatif',
    heading: 'Comparatif',
    title: 'Comparatif des temps anglais | ConjuMastery',
    description:
      'Compare les temps verbaux anglais souvent confondus grâce à des tableaux clairs : présent, passé, futur et nuances clés sur ConjuMastery.',
    indexable: true,
  }),
  Object.freeze({
    page: 'revision',
    path: '/revisions',
    heading: 'Révisions',
    title: 'Révisions par répétition espacée | ConjuMastery',
    description:
      'Révise au moment optimal pour ancrer les règles de conjugaison anglaise dans ta mémoire à long terme.',
    indexable: false,
  }),
  Object.freeze({
    page: 'weakpoints',
    path: '/points-faibles',
    heading: 'Points faibles',
    title: 'Points faibles | ConjuMastery',
    description:
      'Identifie les temps verbaux anglais qui te posent le plus de difficultés et concentre tes révisions sur tes points faibles avec ConjuMastery.',
    indexable: false,
  }),
  Object.freeze({
    page: 'search',
    path: '/recherche',
    heading: 'Recherche',
    title: 'Recherche | ConjuMastery',
    description:
      'Recherche rapidement une leçon, un temps verbal, un verbe irrégulier ou une règle de conjugaison anglaise dans tout ConjuMastery.',
    indexable: false,
  }),
  Object.freeze({
    page: 'favorites',
    path: '/favoris',
    heading: 'Favoris',
    title: 'Favoris | ConjuMastery',
    description:
      'Retrouve en un clic tes temps verbaux et verbes irréguliers favoris enregistrés localement sur ConjuMastery pour réviser plus vite.',
    indexable: false,
  }),
  Object.freeze({
    page: 'stats',
    path: '/statistiques',
    heading: 'Statistiques',
    title: 'Statistiques | ConjuMastery',
    description:
      'Suis ta progression en conjugaison anglaise : exercices réalisés, précision par temps verbal, série en cours et erreurs fréquentes sur ConjuMastery.',
    indexable: false,
  }),
  Object.freeze({
    page: 'settings',
    path: '/parametres',
    heading: 'Paramètres',
    title: 'Paramètres | ConjuMastery',
    description:
      'Personnalise ton expérience ConjuMastery : thème clair ou sombre, rappels quotidiens, export et import de ta sauvegarde locale.',
    indexable: false,
  }),
]);

export const NOT_FOUND_META = Object.freeze({
  title: 'Page introuvable | ConjuMastery',
  description:
    'Cette page est introuvable sur ConjuMastery. Reviens au tableau de bord pour reprendre ton apprentissage de la conjugaison anglaise.',
  robots: 'noindex, follow',
});

export const INDEXABLE_ROUTES = Object.freeze(ROUTES.filter((route) => route.indexable));
export const VALID_PAGES = new Set(ROUTES.map((route) => route.page));

const ROUTES_BY_PAGE = new Map(ROUTES.map((route) => [route.page, route]));
const ROUTES_BY_PATH = new Map(ROUTES.map((route) => [route.path, route]));

export function normalizePathname(pathname) {
  if (typeof pathname !== 'string' || pathname.length === 0) return '/';
  let normalized = pathname.trim();
  if (!normalized.startsWith('/')) normalized = `/${normalized}`;
  normalized = normalized.replace(/\/index\.html$/i, '/');
  if (normalized.length > 1) {
    normalized = normalized.replace(/\/+$/, '');
  }
  return normalized || '/';
}

export function getRouteByPage(page) {
  return ROUTES_BY_PAGE.get(page);
}

export function getRouteByPath(pathname) {
  return ROUTES_BY_PATH.get(normalizePathname(pathname));
}

export function getCanonicalUrl(route) {
  return `${CANONICAL_ORIGIN}${route.path}`;
}

export function generateSitemapXml(routes = INDEXABLE_ROUTES) {
  const entries = routes
    .filter((route) => route.indexable)
    .map((route) => `  <url>\n    <loc>${getCanonicalUrl(route)}</loc>\n  </url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}
