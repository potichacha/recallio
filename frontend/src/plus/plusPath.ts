import type { Plus } from '../api/plus'

/** L'écran « Plus », et celui où l'on entre un code. Un code n'entre jamais dans une adresse (ADR 0079). */
export const PLUS_PATH = '/plus'
export const ACCESS_CODE_PATH = '/plus/code'
export const DRILL_PATH = '/practice/drill'

/**
 * D'où l'on vient, porté par l'état de la navigation : la révision intensive mène à « Plus », et l'on y retourne une
 * fois le code activé.
 */
export type PlusOrigin = { from: string }

/** L'adresse d'où l'on vient, si l'état de la navigation en porte une de l'application. */
export function originOf(state: unknown): string | undefined {
  const from = (state as Partial<PlusOrigin> | null)?.from
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')
    ? from
    : undefined
}

/** Le lien « Illimité avec Plus » de la révision intensive : dans une phrase, donc souligné (ADR 0058). */
export const PLUS_LINK = 'font-black text-brand-strong underline underline-offset-2'

const DAY = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' })

/** Le jour de la fin d'un droit, dans le fuseau du navigateur : « 3 mars 2027 ». */
export function formatPlusEnd(endsAt: string): string {
  return DAY.format(new Date(endsAt))
}

/** « 1 jour », « 90 jours ». */
export function days(count: number): string {
  return `${count} jour${count > 1 ? 's' : ''}`
}

/** Le droit en une ligne, pour le profil : jamais ouvert, actif jusqu'à un jour, ou terminé. */
export function plusSummary(plus: Plus): string {
  if (plus.active && plus.endsAt) return `Actif jusqu’au ${formatPlusEnd(plus.endsAt)}`
  if (plus.endsAt) return `Terminé le ${formatPlusEnd(plus.endsAt)}`
  return 'Pas activé'
}
