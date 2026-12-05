import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/**
 * Les pages que les parcours d'accessibilité ouvrent (ADR 0058, 0077) : toutes celles de `frontend/src/routes.tsx`,
 * pour un visiteur, un utilisateur connecté et un admin. Une route ajoutée sans figurer ici, ni parmi les exclusions,
 * fait échouer `accessibility.spec.ts` : aucune page n'échappe au contrôle par oubli.
 */

/** Un identifiant bien formé qui ne désigne rien : la page dit alors ce qui manque, et c'est cet écran qu'on contrôle. */
const UNKNOWN_ID = '00000000-0000-7000-8000-000000000000'

/** Les pages qu'un visiteur ouvre sans compte. */
export const VISITOR_PAGES = [
  '/',
  '/learn',
  '/tours',
  '/play',
  '/subjects',
  '/subjects/go',
  // La leçon d'une notion, dans le cours ; puis un thème et ses cartes.
  '/subjects/go/course/hello-world',
  '/themes/go-bases',
  '/subjects/go/tour',
  '/subjects/go/tour/hello-world',
  '/try/go',
  '/daily/go',
  '/mentions-legales',
  '/confidentialite',
  // Un profil public qui n'existe pas, ou qui est privé : la même réponse (ADR 0043).
  '/u/personne',
  // Le lien d'invitation d'un ami, ouvert sans compte et sans lien (ADR 0081).
  '/friends/invite',
  // Jouer sans compte (ADR 0082) : rejoindre une partie par son code, et l'adresse d'une partie où l'on n'a pas de place.
  '/play/join',
  `/live/${UNKNOWN_ID}`,
  // Une page réservée aux comptes, ouverte sans compte : « Connexion requise ».
  '/progress',
  '/une-adresse-qui-n-existe-pas',
]

/** Les pages d'un utilisateur connecté qui suit Java. Les ouvrir n'enregistre rien. */
export const MEMBER_PAGES = [
  '/',
  '/progress',
  // Le chemin de Java, puis les sujets, que la porte ne montre plus d'emblée à qui a un chemin.
  '/learn',
  '/learn?view=catalog',
  '/practice',
  '/practice/drill',
  // « Plus » et l'écran où l'on entre un code (ADR 0079).
  '/plus',
  '/plus/code',
  // « Amis », et la page où l'on colle un lien d'invitation (ADR 0081).
  '/friends',
  '/friends/invite',
  '/profile',
  '/profile/subjects',
  '/profile/settings',
  '/profile/data',
  // Les révisions du jour, puis les sujets, que la page ne montre plus d'emblée à qui en suit.
  '/review',
  '/review?view=catalog',
  '/review?subject=java',
  '/subjects/java/course',
  // L'entraînement libre d'une notion, l'introduction de l'examen blanc et le carnet d'erreurs.
  '/subjects/java/practice/hello-world',
  '/subjects/java/exam',
  '/subjects/java/mistakes',
  '/play',
  '/play/new',
  '/play/join',
  '/daily/java',
  '/ranked',
  // L'échelle d'un sujet (ADR 0083) : vide en début de saison, avec la place de qui la lit sinon.
  '/ranked/java/ladder',
  '/groups',
  // Un groupe, un défi et une invitation qui n'existent pas : l'écran qui le dit.
  `/groups/${UNKNOWN_ID}`,
  `/challenges/${UNKNOWN_ID}`,
  '/join/un-lien-qui-n-existe-pas',
  // Le premier login et l'introduction du test de niveau (ADR 0077) : les ouvrir n'enregistre rien.
  '/welcome',
  '/subjects/java/level-check',
  // Une page des admins, refusée à qui ne l'est pas.
  '/admin/retention',
]

/** Les pages des admins. `/admin/beta` a son propre parcours, contre le vrai rapport (`admin.spec.ts`). */
export const ADMIN_PAGES = [
  '/admin/reports',
  '/admin/retention',
  '/admin/beta',
  '/admin/access-codes',
  // Un lot qui n'existe pas : l'écran qui le dit.
  `/admin/access-codes/${UNKNOWN_ID}`,
]

/**
 * Les routes qu'aucun de ces parcours n'ouvre, et pourquoi. Chacune est contrôlée ailleurs, ou ne s'ouvre que dans un
 * état que ces parcours n'ont pas à créer.
 */
export const EXCLUDED_ROUTES: Record<string, string> = {
  // Une simple redirection vers le cours du sujet (ADR 0052) : elle n'affiche rien elle-même.
  'subjects/:slug/path': 'redirige vers subjects/:slug/course',
  // Le retour du fournisseur d'identité : la page ne s'affiche qu'un instant, pendant une connexion ; chaque parcours
  // connecté y passe.
  'auth/callback': 'traversée par signIn()',
  // Un duel n'existe qu'une fois lancé, ce qui écrit dans le classé : son écran est contrôlé par ranked.spec.ts.
  'ranked/duels/:id': 'contrôlé par ranked.spec.ts',
}

/** Les routes déclarées par le front : chaque `path: '…'` de `routes.tsx`, plus la page d'accueil (`index`). */
export function declaredRoutes(): string[] {
  const file = fileURLToPath(new URL('../../../frontend/src/routes.tsx', import.meta.url))
  const source = readFileSync(file, 'utf8')
  const paths = [...source.matchAll(/\bpath:\s*'([^']+)'/g)].map((match) => match[1])
  return ['', ...paths]
}

/** Vrai si l'adresse `page` est celle de la route `route` (`subjects/:slug/tour`, `profile/:section?`, `*`). */
export function matchesRoute(route: string, page: string): boolean {
  if (route === '*') return true
  const path = page.split('?')[0].replace(/^\//, '')
  const pattern = route
    .split('/')
    .map((segment) => {
      if (segment.endsWith('?')) return '(?:/[^/]+)?'
      return segment.startsWith(':')
        ? '/[^/]+'
        : `/${segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`
    })
    .join('')
  return new RegExp(`^${pattern}$`).test(`/${path}`)
}
