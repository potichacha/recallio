import { Check, Code, LockSimple, Star } from '@phosphor-icons/react'
import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { Rico } from '../components/Rico'
import type { PathState, PathStep, PathUnit } from './learningPath'
import {
  isOnTheLeft,
  PATH_WIDTH,
  pathCurve,
  pathEntry,
  pathHeight,
  pathPoints,
  type PathPoint,
} from './pathLayout'

/** Le diamètre d'une pastille, et celui de l'étape en cours avec son anneau. */
const NODE = 72
const CURRENT_NODE = 96
/** La largeur de Rico, à côté de l'étape en cours, et l'espace qui l'en sépare. */
const RICO = 72
const RICO_GAP = 4

const percent = (x: number) => `${(100 * x) / PATH_WIDTH}%`

/**
 * La place d'une étape sur le chemin. Le tracé s'étire avec la largeur de l'écran : l'abscisse est en pourcentage, et
 * la pastille, de taille fixe, est centrée dessus. Une étape de gauche part de sa pastille vers la droite ; une étape de
 * droite, vers la gauche.
 */
function placement(point: PathPoint, size: number): CSSProperties {
  const half = size / 2
  return isOnTheLeft(point)
    ? { top: point.y - half, left: `calc(${percent(point.x)} - ${half}px)`, right: 0 }
    : { top: point.y - half, right: `calc(${percent(PATH_WIDTH - point.x)} - ${half}px)`, left: 0 }
}

/** Rico, de l'autre côté de l'étape en cours : contre le bord dont elle est la plus proche. */
function ricoPlacement(point: PathPoint): CSSProperties {
  const offset = CURRENT_NODE / 2 + RICO + RICO_GAP
  return isOnTheLeft(point)
    ? { top: point.y - RICO / 2, left: `calc(${percent(point.x)} - ${offset}px)` }
    : { top: point.y - RICO / 2, right: `calc(${percent(PATH_WIDTH - point.x)} - ${offset}px)` }
}

const DISC: Record<PathState, string> = {
  done: 'bg-success text-on-success shadow-press-success',
  current: 'bg-sun text-on-sun shadow-press-sun',
  todo: 'bg-surface-sunken text-ink-muted shadow-press-soft',
}

/** La pastille d'une étape : ronde pour une leçon, carrée aux coins arrondis pour un exercice. */
function Disc({ step }: { step: PathStep }) {
  if (step.kind === 'exercise') {
    return (
      <span
        aria-hidden="true"
        className={`flex size-18 shrink-0 items-center justify-center rounded-[1.375rem] ${DISC.todo}`}
      >
        <Code weight="bold" className="size-7.5" />
      </span>
    )
  }
  if (step.state === 'current') {
    // L'anneau de la marque désigne l'étape en cours. Il ne pulse pas : rien ne bouge en boucle (ADR 0058).
    return (
      <span
        aria-hidden="true"
        className="flex size-24 shrink-0 rounded-full border-[5px] border-brand p-[3px]"
      >
        <span className={`flex size-full items-center justify-center rounded-full ${DISC.current}`}>
          <Star weight="fill" className="size-9" />
        </span>
      </span>
    )
  }
  return (
    <span
      aria-hidden="true"
      className={`flex size-18 shrink-0 items-center justify-center rounded-full ${DISC[step.state]}`}
    >
      {step.state === 'done' ? (
        <Check weight="bold" className="size-8.5" />
      ) : (
        <LockSimple weight="fill" className="size-7" />
      )}
    </span>
  )
}

/** Le nom d'une étape, et son état en toutes lettres : il ne repose jamais sur la seule couleur de la pastille. */
function Label({ step }: { step: PathStep }) {
  if (step.kind === 'exercise') {
    return (
      <span className="line-clamp-3 max-w-40 text-[0.9375rem] leading-[1.25] font-extrabold text-ink-muted">
        Exercice : {step.title}
      </span>
    )
  }
  if (step.state === 'current') {
    return (
      <span className="flex max-w-44 flex-col rounded-2xl bg-ink px-3.5 py-2.5 text-left text-surface">
        <span className="sr-only">Leçon en cours : </span>
        <span className="leading-[1.25] font-black">{step.title}</span>{' '}
        <span className="mt-0.5 text-[0.8125rem] font-extrabold">
          {step.resumed ? 'Continuer' : 'Commencer'}
        </span>
      </span>
    )
  }
  const done = step.state === 'done'
  return (
    <span
      className={`max-w-40 text-[0.9375rem] leading-[1.25] ${done ? 'font-black' : 'font-extrabold text-ink-muted'}`}
    >
      {step.title}
      <span className="sr-only"> : {done ? 'terminée' : 'à venir'}</span>
    </span>
  )
}

/**
 * Les étapes d'une unité, le long d'un chemin qui serpente (ADR 0077) : ses leçons, puis ses exercices. Pour un
 * lecteur d'écran, c'est une liste ordonnée de liens ; le tracé est décoratif. La partie parcourue est verte, jusqu'à
 * l'étape en cours. Une leçon à venir porte un cadenas, mais elle s'ouvre : le Tour se lit librement (ADR 0037).
 */
export function PathSteps({ unit }: { unit: PathUnit }) {
  const current = unit.steps.findIndex((step) => step.kind === 'lesson' && step.state === 'current')
  const points = pathPoints(unit.steps.length, current)
  const lastDone = unit.steps.findLastIndex(
    (step) => step.kind === 'lesson' && step.state === 'done',
  )
  const reached = unit.state === 'done' ? points.length - 1 : current >= 0 ? current : lastDone
  // Le tracé entre par le haut du cadre, sous le titre de l'unité : son premier point n'est pas une étape.
  const curve = [pathEntry(), ...points]

  return (
    <div className="relative mx-auto w-full max-w-md" style={{ height: pathHeight(points.length) }}>
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${PATH_WIDTH} ${pathHeight(points.length)}`}
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
      >
        <path
          d={pathCurve(curve)}
          strokeWidth="18"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          className="fill-none stroke-surface-sunken"
        />
        <path
          d={pathCurve(curve, reached + 1)}
          strokeWidth="18"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          className="fill-none stroke-success-line"
        />
      </svg>
      {current >= 0 && (
        <span className="absolute hidden min-[360px]:block" style={ricoPlacement(points[current])}>
          <Rico pose="waving" size={RICO} decorative />
        </span>
      )}
      <ol aria-label={`Les leçons de l’unité ${unit.title}`}>
        {unit.steps.map((step, index) => {
          const point = points[index]
          const isCurrent = index === current
          return (
            <li
              key={step.kind === 'lesson' ? step.slug : step.cardId}
              className={`absolute flex ${isOnTheLeft(point) ? '' : 'flex-row-reverse text-right'}`}
              style={placement(point, isCurrent ? CURRENT_NODE : NODE)}
            >
              <Link
                to={step.to}
                aria-current={isCurrent ? 'step' : undefined}
                className={`flex items-center gap-3 rounded-2xl ${isOnTheLeft(point) ? '' : 'flex-row-reverse'}`}
              >
                <Disc step={step} />
                <Label step={step} />
              </Link>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
