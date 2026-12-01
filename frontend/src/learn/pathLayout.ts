/**
 * Le tracé du chemin (ADR 0077), dans un cadre large de 390 unités comme la planche : les étapes descendent en
 * serpentant, une à gauche, une à droite. La planche place cinq étapes à la main ; ici le tracé se calcule pour un
 * nombre quelconque d'étapes.
 */
export const PATH_WIDTH = 390

/** L'écart vertical entre deux étapes, et la marge au-dessus de la première et sous la dernière. */
const ROW_HEIGHT = 112
const TOP = 62
const BOTTOM = 64

/**
 * Les abscisses des étapes, qui se répètent : assez loin de chaque bord pour qu'une pastille y tienne, avec Rico à
 * côté de l'étape en cours.
 */
const COLUMNS = [130, 250, 140, 260]
/** L'étape en cours se rapproche du milieu, à gauche ou à droite : Rico tient entre elle et le bord, même à 360 px. */
const CURRENT_COLUMNS = [156, 234]

export type PathPoint = { x: number; y: number }

/**
 * Le centre de chaque étape.
 *
 * @param current le rang de l'étape en cours, s'il y en a une
 */
export function pathPoints(count: number, current = -1): PathPoint[] {
  return Array.from({ length: count }, (_, index) => ({
    x: index === current ? CURRENT_COLUMNS[index % 2] : COLUMNS[index % COLUMNS.length],
    y: TOP + index * ROW_HEIGHT,
  }))
}

/** Là où le chemin entre dans le cadre : au milieu du bord haut, sous le titre de l'unité. */
export function pathEntry(): PathPoint {
  return { x: PATH_WIDTH / 2, y: 0 }
}

/** La hauteur du cadre pour ce nombre d'étapes. */
export function pathHeight(count: number): number {
  return count === 0 ? 0 : TOP + (count - 1) * ROW_HEIGHT + BOTTOM
}

/** Vrai pour une étape de la moitié gauche : son nom s'écrit à sa droite, et inversement. */
export function isOnTheLeft(point: PathPoint): boolean {
  return point.x < PATH_WIDTH / 2
}

/**
 * La courbe qui relie les étapes, de la première à celle de rang `last` : entre deux étapes, elle part et arrive à la
 * verticale. Vide s'il n'y a pas deux étapes à relier.
 */
export function pathCurve(points: PathPoint[], last = points.length - 1): string {
  if (last < 1 || points.length < 2) return ''
  const segments = points.slice(1, last + 1).map((point, index) => {
    const from = points[index]
    const middle = (from.y + point.y) / 2
    return `C${from.x} ${middle} ${point.x} ${middle} ${point.x} ${point.y}`
  })
  return `M${points[0].x} ${points[0].y}${segments.join('')}`
}
