import type { CSSProperties } from 'react'
import { DIVISION_POINTS } from './leagueText'

const percent = (points: number) =>
  `${Math.min(Math.max(points, 0), DIVISION_POINTS) * (100 / DIVISION_POINTS)}%`

/** Le rapport entre deux largeurs de barre, pour l'animation ; zéro si la plus grande est vide. */
const ratio = (part: number, whole: number) => (whole > 0 ? Math.min(part / whole, 1) : 0)

/**
 * La barre des points de ligue dans une division (ADR 0083) : de 0 à 100, la promotion au bout. C'est une image : son
 * nom dit les points, la barre ne se lit pas autrement.
 *
 * Avec `from`, elle montre ce qu'un duel vient de changer : le gain, en vert, avance depuis les points d'avant ; la
 * perte recule jusqu'aux points d'après. Le mouvement ne joue qu'une fois, à l'arrivée du résultat, et pas du tout pour
 * qui a demandé moins d'animations : la perte reste alors dessinée, en pâle, derrière la barre.
 *
 * @param points les points après le duel, ou ceux du moment
 * @param from les points d'avant le duel, dans la même division ; 0 pour une barre qui se remplit depuis le début
 */
export function LeagueBar({
  points,
  from,
  label,
}: {
  points: number
  from?: number
  label: string
}) {
  const changed = from !== undefined && from !== points
  const gain = changed && from < points
  // La bande qui bouge : le gain, de l'ancienne largeur à la nouvelle ; ou la perte, de l'ancienne largeur à rien.
  const moving: CSSProperties | undefined = !changed
    ? undefined
    : gain
      ? ({
          width: percent(points),
          '--league-bar-from': ratio(from, points),
        } as CSSProperties)
      : ({
          width: percent(from),
          '--league-bar-from': 1,
          '--league-bar-to': ratio(points, from),
        } as CSSProperties)
  return (
    <div role="img" aria-label={label}>
      <div className="relative h-3.5 overflow-hidden rounded-full bg-surface-sunken">
        {moving && (
          <span
            style={moving}
            className={`absolute inset-y-0 left-0 origin-left rounded-full motion-safe:animate-league-bar ${gain ? 'bg-success' : 'bg-danger-line'}`}
          />
        )}
        <span
          style={{ width: percent(gain ? from : points) }}
          className="absolute inset-y-0 left-0 rounded-full bg-brand"
        />
      </div>
    </div>
  )
}
