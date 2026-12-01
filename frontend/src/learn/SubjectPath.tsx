import { ArrowClockwise, CaretDown, CheckCircle, LockSimple } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { useReviewStats } from '../api/stats'
import { useTour, useTourProgress } from '../api/tour'
import { CardFan } from '../components/CardFan'
import { EmptyState } from '../components/states/EmptyState'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { chip } from '../components/ui/chip'
import { eyebrow, heading } from '../components/ui/typography'
import { learningPath, type PathState, type PathUnit } from './learningPath'
import { PathSteps } from './PathSteps'

/** La valeur du choix « Tous les sujets » : aucun sujet ne porte ce slug. */
const ALL_SUBJECTS = ''

/** À partir de ce rang, l'unité en cours est loin sous le pli : la page s'ouvre sur elle. */
const SCROLL_FROM_UNIT = 3

const LINK =
  'inline-flex min-h-11 items-center text-[0.9375rem] font-black text-brand-strong underline'

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`

/** Le fond d'une unité et la couleur de son surtitre : violette en cours, verte terminée, grise à venir. */
const UNIT: Record<PathState, { card: string; eyebrow: string }> = {
  current: { card: 'bg-hero text-on-hero shadow-hero', eyebrow: 'text-on-hero-muted' },
  done: {
    card: 'bg-success-soft shadow-[0_5px_0_0_var(--color-success-line)]',
    eyebrow: 'text-success-strong',
  },
  todo: { card: 'bg-surface-sunken', eyebrow: 'text-ink-soft' },
}

/** Ce que dit le surtitre d'une unité : son rang, puis où elle en est. */
function unitStatus(unit: PathUnit): string {
  if (unit.state === 'done') return 'terminée'
  if (unit.state === 'current') return `${plural(unit.done, 'leçon')} sur ${unit.total}`
  return plural(unit.total, 'leçon')
}

function UnitTitle({ unit }: { unit: PathUnit }) {
  return (
    <div className="relative min-w-0 flex-1">
      <p className={`${eyebrow()} ${UNIT[unit.state].eyebrow}`}>
        Unité {unit.number} · {unitStatus(unit)}
      </p>
      <h2
        id={`unit-${unit.id}`}
        className={`mt-0.5 ${heading({ size: unit.state === 'current' ? 'lg' : 'md' })}`}
      >
        {unit.title}
      </h2>
    </div>
  )
}

/**
 * Une unité du chemin. Celle où l'on en est montre ses leçons ; les autres se déplient au clic : le chemin entier d'un
 * langage ferait des milliers de pixels sur un téléphone.
 */
function Unit({ unit }: { unit: PathUnit }) {
  const card = `relative overflow-hidden rounded-3xl px-4.5 py-4 ${UNIT[unit.state].card}`
  if (unit.state === 'current') {
    return (
      <section aria-labelledby={`unit-${unit.id}`} className="flex flex-col">
        {/* La marge de droite laisse sa place au dessin, qui dépasse du coin de la carte. */}
        <div className={`${card} pr-24`}>
          <CardFan className="absolute -top-2.5 -right-3.5 size-30" />
          <UnitTitle unit={unit} />
        </div>
        <PathSteps unit={unit} />
      </section>
    )
  }
  return (
    <section aria-labelledby={`unit-${unit.id}`}>
      <details className="group">
        <summary
          className={`flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden ${card}`}
        >
          {unit.state === 'done' ? (
            <CheckCircle weight="fill" aria-hidden className="size-10 shrink-0 text-success" />
          ) : (
            <LockSimple weight="fill" aria-hidden className="size-9 shrink-0 text-ink-muted" />
          )}
          <UnitTitle unit={unit} />
          <CaretDown
            weight="bold"
            aria-hidden
            className="size-5 shrink-0 text-ink-muted group-open:rotate-180"
          />
        </summary>
        <PathSteps unit={unit} />
      </details>
    </section>
  )
}

/** Les révisions du jour, en tête du chemin : la pastille dit combien de cartes attendent, tous sujets confondus. */
function ReviewsPill() {
  const due = useReviewStats().data?.overall.dueNow ?? 0
  return (
    <Link
      to="/review"
      className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-sun px-3.5 text-sm font-black whitespace-nowrap text-on-sun shadow-press-sun"
    >
      <ArrowClockwise weight="bold" aria-hidden className="size-4" />
      {due > 0 ? (
        <>
          <span className="sr-only">Révisions du jour : </span>
          {due} à revoir
        </>
      ) : (
        'Révisions du jour'
      )}
    </Link>
  )
}

type Choice = { slug: string; title: string }

/**
 * Le chemin d'un sujet (ADR 0077) : ses unités, les chapitres de son Tour, et leurs leçons, terminées, en cours ou à
 * venir. En tête, le sujet, qu'on change parmi ceux qu'on suit, et les révisions du jour.
 *
 * @param choices les sujets suivis qui ont un chemin
 * @param onChoose appelé avec le slug du sujet choisi, ou sans rien pour « Tous les sujets »
 */
export function SubjectPath({
  subject,
  choices,
  onChoose,
}: {
  subject: Choice
  choices: Choice[]
  onChoose: (slug?: string) => void
}) {
  const tour = useTour(subject.slug)
  const progress = useTourProgress(subject.slug, true)
  const units =
    tour.data && progress.data ? learningPath(subject.slug, tour.data, progress.data) : undefined
  const currentUnit = units?.find((unit) => unit.state === 'current')

  // L'unité en cours peut être loin sous les unités terminées : la page s'ouvre sur elle.
  const current = useRef<HTMLLIElement>(null)
  const farDown = currentUnit !== undefined && currentUnit.number > SCROLL_FROM_UNIT
  useEffect(() => {
    if (farDown) current.current?.scrollIntoView?.({ block: 'start' })
  }, [farDown, subject.slug])

  const base = `/subjects/${encodeURIComponent(subject.slug)}`
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="relative inline-flex min-w-0">
          <label htmlFor="path-subject" className="sr-only">
            Sujet
          </label>
          <select
            id="path-subject"
            value={subject.slug}
            onChange={(event) => onChoose(event.target.value || undefined)}
            className={`${chip()} max-w-full appearance-none truncate pr-9 font-black`}
          >
            {choices.map((choice) => (
              <option key={choice.slug} value={choice.slug}>
                {choice.title}
              </option>
            ))}
            <option value={ALL_SUBJECTS}>Tous les sujets…</option>
          </select>
          <CaretDown
            weight="bold"
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2"
          />
        </span>
        <ReviewsPill />
      </div>
      <h1 className={heading()}>Ton chemin en {subject.title}</h1>

      {(tour.isError || progress.isError) && (
        <ErrorState
          message="Impossible de charger ton chemin."
          onRetry={() => {
            void tour.refetch()
            void progress.refetch()
          }}
        />
      )}
      {!units && !tour.isError && !progress.isError && (
        <LoadingState label="Chargement de ton chemin…" shape="card" />
      )}
      {units?.length === 0 && (
        <EmptyState
          title="Ce sujet n’a pas encore de leçons."
          text="Son cours et ses cartes sont déjà là."
          pose="thinking"
        />
      )}
      {units && units.length > 0 && !currentUnit && (
        <p className="font-bold text-ink-muted">
          Tu as fait toutes les leçons de ce chemin. Tes révisions du jour les gardent en mémoire.
        </p>
      )}
      {units && units.length > 0 && (
        <ol aria-label="Les unités" className="flex flex-col gap-4">
          {units.map((unit) => (
            <li
              key={unit.id}
              ref={unit === currentUnit ? current : undefined}
              className="scroll-mt-16"
            >
              <Unit unit={unit} />
            </li>
          ))}
        </ol>
      )}

      <nav aria-label="Aussi dans Apprendre" className="flex flex-col items-start">
        <Link to={`${base}/tour`} className={LINK}>
          Le sommaire du Tour de {subject.title}
        </Link>
        <Link to={`${base}/course`} className={LINK}>
          Le cours de {subject.title}
        </Link>
        <Link to={`${base}/level-check`} className={LINK}>
          Déjà des bases ? Passe le test de niveau
        </Link>
      </nav>
    </section>
  )
}
