import type { DrillLevel } from '../api/drill'

/** L'adresse de la révision intensive, sous la porte « S'entraîner » (ADR 0077). */
export const DRILL_PATH = '/practice/drill'

/** Une séance mélange de un à cinq sujets (ADR 0078). */
export const MIN_DRILL_SUBJECTS = 1
export const MAX_DRILL_SUBJECTS = 5

/** Le poste visé, qui choisit les notions posées (ADR 0078), avec son libellé sur la planche. */
export const DRILL_LEVELS: { level: DrillLevel; label: string }[] = [
  { level: 'JUNIOR', label: 'Junior' },
  { level: 'CONFIRMED', label: 'Confirmé' },
  { level: 'SENIOR', label: 'Senior' },
]

export const DEFAULT_DRILL_LEVEL: DrillLevel = 'CONFIRMED'

/** « Formuler d'abord » est coché d'emblée, comme sur la planche : c'est ce qui rapproche la séance d'un entretien. */
export const DEFAULT_FORMULATE_FIRST = true

export type DrillSettings = { subjects: string[]; level: DrillLevel; formulateFirst: boolean }

const STORAGE_KEY = 'recallio.drill'

const isLevel = (value: unknown): value is DrillLevel =>
  DRILL_LEVELS.some(({ level }) => level === value)

/**
 * Les derniers réglages choisis sur cet appareil. Rien si le stockage est vide, illisible ou indisponible (navigation
 * privée, par exemple) : les valeurs par défaut prennent le relais.
 */
export function loadDrillSettings(): Partial<DrillSettings> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (typeof stored !== 'object' || stored === null) return {}
    const settings: Partial<DrillSettings> = {}
    if ('subjects' in stored && Array.isArray(stored.subjects)) {
      settings.subjects = stored.subjects.filter((slug) => typeof slug === 'string')
    }
    if ('level' in stored && isLevel(stored.level)) settings.level = stored.level
    if ('formulateFirst' in stored && typeof stored.formulateFirst === 'boolean') {
      settings.formulateFirst = stored.formulateFirst
    }
    return settings
  } catch {
    return {}
  }
}

export function saveDrillSettings(settings: DrillSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Stockage indisponible : la prochaine séance repartira des valeurs par défaut.
  }
}

/**
 * Les sujets cochés à l'ouverture des réglages : ceux de la dernière séance qui existent encore, sinon les sujets
 * suivis ; cinq au plus, dans tous les cas.
 *
 * @param visible les sujets que l'utilisateur peut voir, les seuls qu'une séance accepte
 */
export function initialDrillSubjects(
  remembered: string[] | undefined,
  followed: string[],
  visible: string[],
): string[] {
  const known = (slugs: string[]) =>
    [...new Set(slugs)].filter((slug) => visible.includes(slug)).slice(0, MAX_DRILL_SUBJECTS)
  const last = known(remembered ?? [])
  return last.length > 0 ? last : known(followed)
}

/** Ajoute ou retire un sujet du choix ; un sixième sujet n'entre pas. */
export function toggleDrillSubject(selected: string[], slug: string): string[] {
  if (selected.includes(slug)) return selected.filter((other) => other !== slug)
  return selected.length < MAX_DRILL_SUBJECTS ? [...selected, slug] : selected
}

/** Une graine neuve pour le tirage d'une séance (ADR 0078) : un entier que le serveur relit tel quel. */
export function newDrillSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}
