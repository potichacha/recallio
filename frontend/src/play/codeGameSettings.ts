import type { LiveGame } from '../api/live'

/** Les adresses des parties à code, sous la porte « Jouer » (ADR 0077, 0080). */
export const NEW_GAME_PATH = '/play/new'
export const JOIN_GAME_PATH = '/play/join'
export const PLAY_PATH = '/play'

/** L'adresse d'une partie, de sa salle d'attente à son classement. */
export const gamePath = (gameId: string) => `/live/${gameId}`

/** L'adresse qui préremplit le code : il est fait pour être partagé, et ne vaut plus dès que la partie démarre. */
export const joinPathWithCode = (code: string) => `${JOIN_GAME_PATH}?code=${code}`

/** Une partie mêle de un à cinq sujets publiés (ADR 0080). */
export const MIN_GAME_SUBJECTS = 1
export const MAX_GAME_SUBJECTS = 5

/**
 * Ce que les planches proposent, dans les bornes du serveur (de 5 à 20 questions, de 10 à 60 secondes), et ses valeurs
 * par défaut.
 */
export const QUESTION_COUNTS = [10, 15, 20]
export const QUESTION_SECONDS = [15, 20, 30]
export const DEFAULT_QUESTION_COUNT = 10
export const DEFAULT_QUESTION_SECONDS = 20
export const DEFAULT_HOST_PLAYS = true
/** Une partie se rejoint aussi sans compte, sauf si l'hôte la réserve aux comptes (ADR 0082). */
export const DEFAULT_GUESTS_ALLOWED = true

/** Les réglages d'une partie, tous renseignés : ce que l'écran montre et envoie. */
export type GameSettings = {
  subjects: string[]
  questionCount: number
  questionSeconds: number
  hostPlays: boolean
  /** Envoyé à chaque changement de réglages : absent, le serveur le remettrait à vrai (ADR 0082). */
  guestsAllowed: boolean
}

const STORAGE_KEY = 'recallio.code-game'

const oneOf = (value: unknown, options: number[]): value is number =>
  typeof value === 'number' && options.includes(value)

/**
 * Les derniers réglages choisis sur cet appareil. Rien si le stockage est vide, illisible ou indisponible, ni pour une
 * valeur que l'écran ne propose pas : les valeurs par défaut prennent le relais.
 */
export function loadGameSettings(): Partial<GameSettings> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (typeof stored !== 'object' || stored === null) return {}
    const settings: Partial<GameSettings> = {}
    if ('subjects' in stored && Array.isArray(stored.subjects)) {
      settings.subjects = stored.subjects.filter((slug) => typeof slug === 'string')
    }
    if ('questionCount' in stored && oneOf(stored.questionCount, QUESTION_COUNTS)) {
      settings.questionCount = stored.questionCount
    }
    if ('questionSeconds' in stored && oneOf(stored.questionSeconds, QUESTION_SECONDS)) {
      settings.questionSeconds = stored.questionSeconds
    }
    if ('hostPlays' in stored && typeof stored.hostPlays === 'boolean') {
      settings.hostPlays = stored.hostPlays
    }
    if ('guestsAllowed' in stored && typeof stored.guestsAllowed === 'boolean') {
      settings.guestsAllowed = stored.guestsAllowed
    }
    return settings
  } catch {
    return {}
  }
}

export function saveGameSettings(settings: GameSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Stockage indisponible : la prochaine partie repartira des valeurs par défaut.
  }
}

/**
 * Les sujets cochés à l'ouverture des réglages : ceux de la dernière partie qui sont encore publiés, sinon les sujets
 * suivis ; cinq au plus.
 *
 * @param published les sujets publiés, les seuls qu'une partie accepte
 */
export function initialGameSubjects(
  remembered: string[] | undefined,
  followed: string[],
  published: string[],
): string[] {
  const known = (slugs: string[]) =>
    [...new Set(slugs)].filter((slug) => published.includes(slug)).slice(0, MAX_GAME_SUBJECTS)
  const last = known(remembered ?? [])
  return last.length > 0 ? last : known(followed)
}

/** Ajoute ou retire un sujet du choix ; un sixième sujet n'entre pas. */
export function toggleGameSubject(selected: string[], slug: string): string[] {
  if (selected.includes(slug)) return selected.filter((other) => other !== slug)
  return selected.length < MAX_GAME_SUBJECTS ? [...selected, slug] : selected
}

/** Vrai si ces réglages tiennent dans les bornes : de un à cinq sujets. Le reste se choisit parmi des valeurs sûres. */
export function validGameSettings(settings: GameSettings): boolean {
  return (
    settings.subjects.length >= MIN_GAME_SUBJECTS && settings.subjects.length <= MAX_GAME_SUBJECTS
  )
}

/** Les réglages d'une partie à code tels que le serveur les diffuse, ou rien pour une partie de groupe. */
export function settingsOf(game: LiveGame): GameSettings | undefined {
  if (!game.settings) return undefined
  return { subjects: game.subjects, ...game.settings }
}

const CODE_LENGTH = 6
const GROUP = 3

/** Les chiffres d'un code tapé ou collé : les espaces, les tirets et le reste ne comptent pas ; six au plus. */
export function codeDigits(input: string): string {
  return input.replace(/\D/g, '').slice(0, CODE_LENGTH)
}

/** Vrai quand le code est complet : on peut alors demander ce qu'il désigne. */
export const completeCode = (digits: string) => digits.length === CODE_LENGTH

/** Le code tel qu'on le lit à voix haute : « 483 921 ». */
export function formatCode(digits: string): string {
  return digits.length > GROUP ? `${digits.slice(0, GROUP)} ${digits.slice(GROUP)}` : digits
}

/** « Java », « Java et Go », « Java, Go et Python ». */
export function listTitles(titles: string[]): string {
  if (titles.length <= 1) return titles.join('')
  return `${titles.slice(0, -1).join(', ')} et ${titles.at(-1)}`
}

/** Ce qu'il faut d'un sujet du catalogue pour le nommer. */
type Titled = { slug: string; title: string }

/**
 * Les sujets d'une partie, en une phrase : « Java et Go ». Le serveur n'en donne que les identifiants (« java »), qui ne
 * s'affichent jamais tels quels : les titres viennent du catalogue. Ceux que le catalogue ne montre pas à ce joueur (un
 * brouillon, dans la partie d'un admin) sont comptés, pas nommés : « Java et un autre sujet », « 2 sujets en
 * préparation ». Rien tant que le catalogue charge : on n'écrit pas un identifiant en attendant un titre.
 */
export function subjectTitles(
  slugs: string[],
  catalogue: Titled[] | undefined,
): string | undefined {
  if (catalogue === undefined) return undefined
  const titles = slugs.flatMap(
    (slug) => catalogue.find((subject) => subject.slug === slug)?.title ?? [],
  )
  const unlisted = slugs.length - titles.length
  if (unlisted === 0) return listTitles(titles)
  if (titles.length === 0) {
    return unlisted === 1 ? 'un sujet en préparation' : `${unlisted} sujets en préparation`
  }
  return listTitles([...titles, unlisted === 1 ? 'un autre sujet' : `${unlisted} autres sujets`])
}
