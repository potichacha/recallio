import type { Rank, Tier } from '../api/ranked'
import { DIVISIONS, rankLabel } from './rankLabels'

/** L'écu, son bas plus sombre, et l'étoile d'un rang sans division, dans un cadre de 64 sur 68. */
const SHIELD = 'M32 4l24 8v18c0 16-10 27-24 33C18 57 8 46 8 30V12z'
const SHADE = 'M8 30c0 16 10 27 24 33 14-6 24-17 24-33v-2c-10 8-38 8-48 0z'
const STAR = 'M32 18l4 9 9 1-7 6 2 10-8-5-8 5 2-10-7-6 9-1z'

const FRAME_WIDTH = 64
const FRAME_HEIGHT = 68

/** Les couleurs de chaque rang : l'écu et son bas. Des tokens, les mêmes dans les deux thèmes (index.css). */
const FILLS: Record<Tier, { face: string; shade: string }> = {
  BRONZE: { face: 'fill-emblem-bronze', shade: 'fill-emblem-bronze-shade' },
  SILVER: { face: 'fill-emblem-silver', shade: 'fill-emblem-silver-shade' },
  GOLD: { face: 'fill-emblem-gold', shade: 'fill-emblem-gold-shade' },
  PLATINUM: { face: 'fill-emblem-platinum', shade: 'fill-emblem-platinum-shade' },
  DIAMOND: { face: 'fill-emblem-diamond', shade: 'fill-emblem-diamond-shade' },
  MASTER: { face: 'fill-emblem-master', shade: 'fill-emblem-master-shade' },
}

/** Un chiffre de trois lettres (III) s'écrit plus petit, pour tenir dans l'écu. */
const NUMERAL_SIZE = 22
const LONG_NUMERAL_SIZE = 18

/**
 * L'emblème d'un rang du classé (ADR 0083, planches `Classe` et `Promotion`) : un écu à la couleur du rang, avec le
 * chiffre de sa division, ou une étoile pour Maître. Sans rang, c'est l'écu gris du placement, marqué d'un point
 * d'interrogation : le rang est encore caché.
 *
 * Décoratif par défaut : le nom du rang est écrit à côté. `labelled` en fait une image nommée, là où il est seul.
 *
 * @param size sa largeur, en pixels
 * @param star une étoile à la place de la division : pour montrer un rang entier (« Or »), pas une division
 */
export function RankEmblem({
  rank,
  size = 64,
  star = false,
  labelled = false,
  className = '',
}: {
  rank: Rank | null | undefined
  size?: number
  star?: boolean
  labelled?: boolean
  className?: string
}) {
  const numeral = rank && !star ? DIVISIONS[rank.division] : ''
  const fills = rank ? FILLS[rank.tier] : undefined
  const label = rank ? `Emblème ${rankLabel(rank)}` : 'Emblème du placement : rang caché'
  return (
    <svg
      {...(labelled ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      width={size}
      height={(size * FRAME_HEIGHT) / FRAME_WIDTH}
      viewBox={`0 0 ${FRAME_WIDTH} ${FRAME_HEIGHT}`}
      className={`shrink-0 ${className}`}
    >
      <path d={SHIELD} className={fills?.face ?? 'fill-surface-sunken'} />
      {fills && <path d={SHADE} className={fills.shade} />}
      <path
        d={SHIELD}
        fill="none"
        strokeWidth="3"
        strokeLinejoin="round"
        className={fills ? 'stroke-emblem-ink' : 'stroke-line-strong'}
      />
      {!rank && (
        <text
          x="32"
          y="42"
          textAnchor="middle"
          fontSize={NUMERAL_SIZE}
          className="fill-ink-muted font-sans font-black"
        >
          ?
        </text>
      )}
      {rank && numeral && (
        <text
          x="32"
          y="41"
          textAnchor="middle"
          fontSize={numeral.length > 2 ? LONG_NUMERAL_SIZE : NUMERAL_SIZE}
          className="fill-emblem-ink font-sans font-black"
        >
          {numeral}
        </text>
      )}
      {rank && !numeral && <path d={STAR} className="fill-emblem-ink" />}
    </svg>
  )
}
