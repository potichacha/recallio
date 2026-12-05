import type { DuelSummary, Rank } from '../api/ranked'
import { rankLabel, rankStep, TIER_LABELS } from '../components/rankLabels'

/** Les points d'une division (ADR 0083) : à 100, la promotion. */
export const DIVISION_POINTS = 100

const DAY_MS = 24 * 60 * 60 * 1000
const NUMBER = new Intl.NumberFormat('fr-FR')

/** Un nombre écrit à la française : « 1 284 ». */
export const count = (value: number) => NUMBER.format(value)

const plural = (value: number) => (Math.abs(value) > 1 ? 's' : '')

/** L'unité, accordée au nombre qui la précède : « points de ligue », « point de ligue ». */
export const leagueUnit = (points: number) => `point${plural(points)} de ligue`

/** « 64 points de ligue », « 1 point de ligue ». */
export const leaguePoints = (points: number) => `${count(points)} ${leagueUnit(points)}`

/** « 64 PL » : l'abréviation des lignes étroites, toujours précédée ou suivie de son sens à l'écran. */
export const shortPoints = (points: number) => `${count(points)} PL`

/** Une variation avec son signe, écrit : « +21 », « −17 » (le vrai signe moins), « 0 ». */
export function signed(delta: number): string {
  if (delta > 0) return `+${count(delta)}`
  return delta < 0 ? `−${count(-delta)}` : '0'
}

/** « +21 PL », « −17 PL ». */
export const signedPoints = (delta: number) => `${signed(delta)} PL`

/** La variation dite en mots, pour un lecteur d'écran : le signe et la couleur ne la disent jamais seuls. */
export function spokenDelta(delta: number): string {
  if (delta > 0) return `${leaguePoints(delta)} gagné${plural(delta)}`
  if (delta < 0) return `${leaguePoints(-delta)} perdu${plural(delta)}`
  return 'Points de ligue inchangés'
}

/** « 3 duels », « 1 duel ». */
export const duels = (value: number) => `${value} duel${plural(value)}`

/**
 * Les jours qu'il reste avant la fin de la saison, aujourd'hui compris. Le serveur rend le premier jour de la saison
 * suivante ; « aujourd'hui » est celui de l'appareil.
 */
export function daysLeft(seasonEndsOn: string, now: Date): number {
  const [year, month, day] = seasonEndsOn.split('-').map(Number)
  const end = Date.UTC(year, month - 1, day)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.max(0, Math.round((end - today) / DAY_MS))
}

/** « Saison 2026-T4 · encore 29 jours ». */
export function seasonLine(season: string, seasonEndsOn: string, now: Date): string {
  const left = daysLeft(seasonEndsOn, now)
  if (left === 0) return `Saison ${season} · elle se termine aujourd’hui`
  return `Saison ${season} · encore ${left} jour${plural(left)}`
}

/**
 * Les victoires de suite, lues dans les derniers duels d'un sujet, du plus récent au plus ancien (ADR 0083, « ce qui
 * attend ») : le serveur n'a pas ce compte. Un duel pas encore réglé ne compte pas, et ne coupe pas la série.
 */
export function winStreak(recent: DuelSummary[]): number {
  let streak = 0
  for (const duel of recent) {
    if (!duel.outcome) continue
    if (duel.outcome !== 'WIN') break
    streak++
  }
  return streak
}

/** Vrai si le premier rang est au-dessus du second sur l'échelle. */
export const isAbove = (rank: Rank, other: Rank) => rankStep(rank) > rankStep(other)

/** « encore 36 avant Or II » : la suite d'une ligne qui a déjà dit l'unité. */
export const beforePromotion = (points: number, next: Rank) =>
  `encore ${count(points)} avant ${rankLabel(next)}`

/** « Encore 36 PL avant Or II ». */
export const toPromotion = (points: number, next: Rank) =>
  `Encore ${shortPoints(points)} avant ${rankLabel(next)}`

/** Ce qu'une promotion fait franchir : un rang entier (« Platine »), ou une division (« Or II »). */
export const reached = (rank: Rank, wholeTier: boolean) =>
  wholeTier ? TIER_LABELS[rank.tier] : rankLabel(rank)
