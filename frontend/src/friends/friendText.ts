import { ApiError } from '../api/errors'
import type { DuoQuestKind, Friend } from '../api/friends'

export const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`

/** Les sept jours d'une semaine, pour un lecteur d'écran : « 5 jours tenus sur 7 ». */
export function heldDaysLabel(heldDays: number): string {
  return `${heldDays} jour${heldDays > 1 ? 's tenus' : ' tenu'} sur 7`
}

/** Le titre de la série à deux : sa longueur, ou, sans série, de quoi en lancer une. */
export function duoStreakTitle({ displayName, duoStreak }: Friend): string {
  return duoStreak.days > 0
    ? `${plural(duoStreak.days, 'jour')} avec ${displayName}`
    : `Une série à lancer avec ${displayName}`
}

/**
 * La phrase du jour de la série à deux (ADR 0081), selon qui a tenu sa journée. Le serveur dit un jour tenu, l'objectif
 * du jour atteint, pas une leçon : la phrase ne dit rien de plus. C'est une phrase à l'écran, pas une notification.
 */
export function duoStreakWord({ displayName, duoStreak }: Friend): string {
  const { meDoneToday, friendDoneToday } = duoStreak
  if (meDoneToday && friendDoneToday) return 'Vous avez tous les deux tenu votre journée. Bravo !'
  if (friendDoneToday) return `${displayName} a tenu sa journée. À toi !`
  if (meDoneToday) return `Tu as tenu ta journée. Au tour de ${displayName} !`
  return 'Personne n’a encore tenu sa journée. Qui commence ?'
}

/** Ce qu'une quête à deux demande, à l'infinitif : « terminer 12 leçons ». */
const GOALS: Record<DuoQuestKind, (target: number) => string> = {
  LESSONS: (target) => `terminer ${plural(target, 'leçon')}`,
  REVIEWS: (target) => `réviser ${plural(target, 'carte')}`,
  HELD_DAYS: (target) => `tenir ${plural(target, 'jour')} à vous deux`,
}

/** Le nom court d'une quête, sur son choix : « 12 leçons ». */
const NAMES: Record<DuoQuestKind, (target: number) => string> = {
  LESSONS: (target) => plural(target, 'leçon'),
  REVIEWS: (target) => plural(target, 'carte'),
  HELD_DAYS: (target) => `${plural(target, 'jour')} ${target > 1 ? 'tenus' : 'tenu'}`,
}

/** Ce qui compte pour une quête, sous son choix. */
const HINTS: Record<DuoQuestKind, string> = {
  LESSONS: 'Les leçons que vous terminez, à vous deux',
  REVIEWS: 'Les cartes que vous révisez, à vous deux',
  HELD_DAYS: 'Les jours où chacun tient son objectif',
}

/** L'unité d'une progression, pour un lecteur d'écran : « 18 leçons sur 30 ». */
const UNITS: Record<DuoQuestKind, string> = {
  LESSONS: 'leçons',
  REVIEWS: 'cartes',
  HELD_DAYS: 'jours tenus',
}

export const questGoal = (kind: DuoQuestKind, target: number) => GOALS[kind](target)
export const questName = (kind: DuoQuestKind, target: number) => NAMES[kind](target)
export const questHint = (kind: DuoQuestKind) => HINTS[kind]
export const questUnit = (kind: DuoQuestKind) => UNITS[kind]

/** « Encore 3 jours », aujourd'hui compris ; le dernier jour se dit. */
export function daysLeftLabel(daysLeft: number): string {
  if (daysLeft <= 0) return 'Semaine finie'
  return daysLeft === 1 ? 'Dernier jour' : `Encore ${daysLeft} jours`
}

const OFFLINE =
  'Le serveur ne répond pas : tu es peut-être hors ligne. Vérifie ta connexion, puis réessaie.'

const QUEST_PROBLEMS: Record<string, string> = {
  'friend.duo-quest-already-running':
    'Tu es déjà engagé dans une quête à deux cette semaine. Termine-la, ou retire-la, avant d’en commencer une autre.',
  'friend.duo-quest-over': 'La semaine de cette quête est finie : elle ne s’accepte plus.',
  'friend.duo-quest-completed':
    'Cette quête est terminée : elle reste là jusqu’à la fin de la semaine.',
  'friend.duo-quest-not-found': 'Cette quête n’existe plus : ton ami l’a peut-être retirée.',
  'friend.not-found': 'Cette personne ne fait plus partie de tes amis.',
}

/** Ce que l'écran dit d'une action refusée sur une quête ou sur un ami (ADR 0081), au tutoiement. */
export function friendProblem(error: unknown): string {
  if (!(error instanceof ApiError)) return OFFLINE
  return QUEST_PROBLEMS[error.code] ?? 'Ça n’a pas marché. Réessaie dans un instant.'
}

const HTTP_UNPROCESSABLE = 422
const HTTP_TOO_MANY_REQUESTS = 429

const INVITATION_PROBLEMS: Record<string, string> = {
  'friend.own-invitation':
    'C’est ton propre lien. Envoie-le à la personne que tu veux inviter : c’est elle qui l’ouvre.',
  'friend.too-many-friends':
    'Tu as déjà le nombre maximal d’amis. Retires-en un pour accepter cette invitation.',
  'friend.inviter-has-too-many-friends':
    'La personne qui t’invite a déjà le nombre maximal d’amis. Elle doit en retirer un avant que tu puisses accepter.',
}

/**
 * Ce que l'écran dit d'un lien refusé (ADR 0081). Un lien qui ne marche plus ne dit pas pourquoi : inconnu, expiré,
 * révoqué ou remplacé, le serveur rend la même réponse. Sans réponse du serveur, c'est le réseau.
 */
export function invitationProblem(error: unknown): string {
  if (!(error instanceof ApiError)) return OFFLINE
  if (error.status === HTTP_UNPROCESSABLE) {
    return 'Ce lien ne marche plus. Demande-en un nouveau à la personne qui te l’a envoyé.'
  }
  if (error.status === HTTP_TOO_MANY_REQUESTS) {
    return 'Trop de liens ratés. Attends un peu avant de réessayer : les essais se rouvrent dans l’heure.'
  }
  return (
    INVITATION_PROBLEMS[error.code] ?? 'Le lien n’a pas pu être ouvert. Réessaie dans un instant.'
  )
}

/** Vrai si le serveur a tranché : rouvrir le même lien n'y changera rien. */
export function isFinalRefusal(error: unknown): boolean {
  return error instanceof ApiError && error.status >= 400 && error.status < 500
}
