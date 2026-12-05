import { CaretDown, CaretUp, X } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { LiveStanding } from '../api/live'
import { button } from '../components/ui/button'
import { eyebrow } from '../components/ui/typography'
import { useCountdown } from '../components/useCountdown'
import { PLAY_PATH } from '../play/codeGameSettings'
import { points } from './liveText'
import { GuestMark, PlayerAvatar } from './PlayerAvatar'

const SECOND = 1000
const plural = (count: number) => (count > 1 ? 's' : '')

/**
 * L'écran d'une partie en direct (ADR 0077) : sombre dans les deux thèmes. Sur un téléphone, il prend tout l'écran,
 * sans la navigation ; sur un ordinateur, c'est un panneau de la page, à côté du menu.
 */
export function LiveStage({ children }: { children: ReactNode }) {
  return (
    <section
      data-stage="live"
      className="relative -mx-4 -mt-4 flex min-h-dvh flex-col gap-4 overflow-x-clip bg-canvas px-5 pt-4.5 pb-5 text-ink md:mx-0 md:mt-0 md:min-h-[calc(100dvh-9rem)] md:rounded-3xl md:p-7"
    >
      {children}
    </section>
  )
}

/**
 * La croix qui quitte la partie, après une confirmation : la partie continue sans le joueur, et sa place reste (ADR
 * 0080). Échap, ou « Rester », referme la question.
 */
export function QuitGame() {
  const [asking, setAsking] = useState(false)
  const cross = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!asking) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setAsking(false)
      cross.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [asking])

  return (
    <>
      <button
        ref={cross}
        type="button"
        aria-label="Quitter la partie"
        title="Quitter la partie"
        onClick={() => setAsking(true)}
        className="-ml-2.5 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-surface-muted"
      >
        <X weight="bold" aria-hidden className="size-6" />
      </button>
      {asking && (
        <div
          role="alertdialog"
          aria-labelledby="quit-game-title"
          aria-describedby="quit-game-text"
          className="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md flex-col gap-3 rounded-2xl border-2 border-line-strong bg-surface p-4.5"
        >
          <h2 id="quit-game-title" className="text-lg font-black">
            Quitter la partie ?
          </h2>
          <p id="quit-game-text" className="text-[0.9375rem] font-bold text-ink-soft">
            Elle continue sans toi. Ta place reste : tu peux revenir tant qu’elle n’est pas finie.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => {
                setAsking(false)
                cross.current?.focus()
              }}
              className={`flex-1 ${button()}`}
            >
              Rester
            </button>
            <Link to={PLAY_PATH} className={`flex-1 ${button({ variant: 'secondary' })}`}>
              Quitter
            </Link>
          </div>
        </div>
      )}
    </>
  )
}

/**
 * L'en-tête d'une question : la croix, et où l'on en est. Les questions faites sont à la couleur de la marque, celle en
 * cours en jaune ; à la correction, elle compte parmi les faites.
 */
export function StageHeader({
  index,
  total,
  corrected,
}: {
  index: number
  total: number
  corrected: boolean
}) {
  const done = corrected ? index + 1 : index
  const colorOf = (segment: number) => {
    if (segment < done) return 'bg-brand'
    return segment === index ? 'bg-sun' : 'bg-surface-sunken'
  }
  return (
    <header className="flex items-center gap-3">
      <QuitGame />
      <h1 className="sr-only">
        Question {index + 1} sur {total}
      </h1>
      <div
        aria-hidden="true"
        className="grid flex-1 gap-1"
        style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: total }, (_, segment) => (
          <span key={segment} className={`h-2 rounded-full ${colorOf(segment)}`} />
        ))}
      </div>
      <span aria-hidden="true" className="text-sm font-black">
        {index + 1} / {total}
      </span>
    </header>
  )
}

const RINGS = {
  md: { box: 92, radius: 38, stroke: 9, number: 'text-[2.125rem]' },
  lg: { box: 180, radius: 68, stroke: 16, number: 'text-[4rem]' },
}

/**
 * Le chrono d'une question : un anneau qui se vide et, au centre, les secondes qui restent, données par le serveur.
 * L'anneau est une information, pas une décoration : il ne clignote pas, et son nom dit le temps restant.
 *
 * @param remainingMs le temps restant à l'arrivée de l'état ; pour un nouveau décompte, le chrono est remonté (`key`)
 * @param totalMs la durée de la question, pour la part de l'anneau qui reste
 */
export function TimerRing({
  remainingMs,
  totalMs,
  size = 'md',
}: {
  remainingMs: number
  totalMs: number
  size?: keyof typeof RINGS
}) {
  const remaining = useCountdown(remainingMs)
  const seconds = Math.ceil(remaining / SECOND)
  const { box, radius, stroke, number } = RINGS[size]
  const centre = box / 2
  const circumference = 2 * Math.PI * radius
  const left = Math.min(1, Math.max(0, remaining / Math.max(totalMs, remainingMs, 1)))
  return (
    <div
      role="timer"
      aria-label={`${seconds} seconde${plural(seconds)} restante${plural(seconds)}`}
      className="relative shrink-0"
      style={{ width: box, height: box }}
    >
      <svg aria-hidden="true" width={box} height={box} viewBox={`0 0 ${box} ${box}`}>
        <circle
          cx={centre}
          cy={centre}
          r={radius}
          strokeWidth={stroke}
          className="fill-surface stroke-surface-sunken"
        />
        <circle
          cx={centre}
          cy={centre}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${circumference * left} ${circumference}`}
          transform={`rotate(-90 ${centre} ${centre})`}
          className="stroke-sun motion-safe:transition-[stroke-dasharray] motion-safe:duration-300 motion-safe:ease-linear"
        />
      </svg>
      <span
        aria-hidden="true"
        className="absolute inset-0 flex flex-col items-center justify-center"
      >
        <span className={`leading-none font-black tracking-tight ${number}`}>{seconds}</span>
        {size === 'lg' && <span className="text-sm font-extrabold text-ink-muted">secondes</span>}
      </span>
    </div>
  )
}

/** Le temps avant la suite, en toutes lettres : « Question suivante dans 3 s ». */
export function NextCountdown({ remainingMs, last }: { remainingMs: number; last: boolean }) {
  const remaining = useCountdown(remainingMs)
  return (
    <p
      role="timer"
      className="mt-auto rounded-[1.125rem] border-2 border-line-strong p-3.5 text-center font-black"
    >
      {last ? 'Classement final' : 'Question suivante'} dans {Math.ceil(remaining / SECOND)} s
    </p>
  )
}

/** Ce que la dernière question a changé à la place d'un joueur : il monte, il descend, ou il ne bouge pas. */
function Movement({ standing }: { standing: LiveStanding }) {
  const gained = standing.previousRank == null ? 0 : standing.previousRank - standing.rank
  if (gained > 0) {
    return (
      <span className="flex w-10 items-center gap-0.5 text-[0.8125rem] font-black text-success-strong">
        <CaretUp weight="fill" aria-hidden className="size-3.5" />
        <span aria-hidden="true">+ {gained}</span>
        <span className="sr-only">
          monte de {gained} place{plural(gained)}
        </span>
      </span>
    )
  }
  if (gained < 0) {
    return (
      <span className="flex w-10 items-center gap-0.5 text-[0.8125rem] font-black text-danger-strong">
        <CaretDown weight="fill" aria-hidden className="size-3.5" />
        <span aria-hidden="true">− {-gained}</span>
        <span className="sr-only">
          descend de {-gained} place{plural(-gained)}
        </span>
      </span>
    )
  }
  return (
    <span className="w-10 text-[0.8125rem] font-black text-ink-muted">
      <span aria-hidden="true">=</span>
      <span className="sr-only">garde sa place</span>
    </span>
  )
}

/**
 * Le classement après une question (ADR 0023, 0080) : la place, la pastille, le nom, le mouvement et le score de
 * chacun. Avec `limit`, les premiers seulement, et soi-même si l'on est plus loin.
 */
export function StandingRows({
  standings,
  me,
  limit,
}: {
  standings: LiveStanding[]
  me: string | undefined
  limit?: number
}) {
  const shown =
    limit === undefined
      ? standings
      : standings.filter((standing, index) => index < limit || standing.userId === me)
  return (
    <section
      aria-labelledby="live-standings-title"
      className="flex flex-col gap-0.5 rounded-3xl bg-surface p-3"
    >
      <h2 id="live-standings-title" className={`px-3 pt-1 pb-1.5 text-ink-muted ${eyebrow()}`}>
        Classement
      </h2>
      <ol className="flex flex-col gap-0.5">
        {shown.map((standing) => {
          const mine = standing.userId === me
          return (
            <li
              key={standing.userId}
              className={`flex items-center gap-3 rounded-2xl px-3 py-2 ${mine ? 'bg-surface-muted outline-2 -outline-offset-2 outline-brand' : ''}`}
            >
              <span className={`w-5 font-black ${mine ? '' : 'text-ink-muted'}`}>
                {standing.rank}
              </span>
              <PlayerAvatar name={standing.displayName} color={standing.color} />
              <span
                className={`flex min-w-0 flex-1 items-baseline gap-1.5 ${mine ? 'font-black' : 'font-extrabold'}`}
              >
                <span className="truncate">{mine ? 'Toi' : standing.displayName}</span>
                <GuestMark guest={standing.guest && !mine} />
              </span>
              <Movement standing={standing} />
              <span className="font-mono text-[0.9375rem]">{points(standing.score)}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
