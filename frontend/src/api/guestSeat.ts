/**
 * La place d'un invité dans une partie à code (ADR 0082) : l'identifiant de sa ligne, et le jeton qui prouve qu'elle
 * est la sienne. Le jeton est un secret : il vit en mémoire et dans le stockage de session de l'onglet, pour survivre à
 * un rechargement, jamais dans `localStorage`, une adresse ou un message d'erreur. Il ne vaut que pour sa partie, et
 * s'efface dès qu'elle est finie ou qu'elle n'existe plus.
 */
export type GuestSeat = {
  /** La ligne de l'invité parmi les joueurs et au classement. */
  playerId: string
  token: string
  /** Le code tapé pour entrer : l'écran « Rejoindre » y reconnaît une partie où l'on a déjà sa place. */
  code: string
}

const STORAGE_KEY = 'recallio.guest-seats'

/** Les places de l'onglet, par partie. Rien tant que le stockage n'a pas été lu. */
let seats: Map<string, GuestSeat> | undefined

const isSeat = (value: unknown): value is GuestSeat =>
  typeof value === 'object' &&
  value !== null &&
  'playerId' in value &&
  typeof value.playerId === 'string' &&
  'token' in value &&
  typeof value.token === 'string' &&
  'code' in value &&
  typeof value.code === 'string'

/** Ce que l'onglet avait gardé avant un rechargement ; rien si le stockage est vide, illisible ou indisponible. */
function stored(): Map<string, GuestSeat> {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null')
    if (typeof parsed !== 'object' || parsed === null) return new Map()
    return new Map(
      Object.entries(parsed).filter((entry): entry is [string, GuestSeat] => isSeat(entry[1])),
    )
  } catch {
    return new Map()
  }
}

function all(): Map<string, GuestSeat> {
  seats ??= stored()
  return seats
}

function persist() {
  try {
    if (all().size === 0) sessionStorage.removeItem(STORAGE_KEY)
    else sessionStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(all())))
  } catch {
    // Stockage indisponible : la place tient en mémoire, jusqu'au rechargement de la page.
  }
}

/** Garde la place que le serveur vient de donner : il ne rend le jeton qu'une fois. */
export function rememberGuestSeat(gameId: string, seat: GuestSeat) {
  all().set(gameId, seat)
  persist()
}

/** La place de l'invité dans cette partie, s'il en a une dans cet onglet. */
export function guestSeatOf(gameId: string): GuestSeat | undefined {
  return all().get(gameId)
}

/** La partie où ce code a déjà donné une place à l'invité : y rejoindre de nouveau en prendrait une seconde. */
export function guestGameOfCode(code: string): string | undefined {
  for (const [gameId, seat] of all()) {
    if (seat.code === code) return gameId
  }
  return undefined
}

/** Oublie la place : la partie est finie, ou n'existe plus pour cet invité. */
export function forgetGuestSeat(gameId: string) {
  if (all().delete(gameId)) persist()
}

/** Pour les tests : repart du stockage, comme après un rechargement de la page. */
export function reloadGuestSeats() {
  seats = undefined
}
