/** Les adresses du classé (ADR 0083), sous la porte « Jouer ». */
export const RANKED_PATH = '/ranked'

/** Le classé, ouvert sur un sujet : là où ramènent le résultat d'un duel et l'échelle. */
export const rankedPath = (subject: string) =>
  `${RANKED_PATH}?subject=${encodeURIComponent(subject)}`

/** L'échelle d'un sujet. */
export const ladderPath = (subject: string) =>
  `${RANKED_PATH}/${encodeURIComponent(subject)}/ladder`
