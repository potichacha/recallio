import { ArrowRight, CaretRight } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useCatalogSubjects, type Subject } from '../api/content'
import { useReviewStats, type ReviewStats } from '../api/stats'
import { Rico } from '../components/Rico'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { card } from '../components/ui/card'
import { eyebrow, heading } from '../components/ui/typography'
import { SubjectLogo } from '../subjects/SubjectLogo'
import { DEFAULT_MINUTES, loadSessionSettings, type SessionMinutes } from './sessionSettings'

type SubjectStats = ReviewStats['subjects'][number]

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`

const reviewPath = (subject: string) => `/review?subject=${encodeURIComponent(subject)}`

/** Le lien qui lance une session aussitôt : le sujet et la durée sont dans l'adresse (ADR 0050). */
const startPath = (subject: string, minutes: SessionMinutes) =>
  `${reviewPath(subject)}&minutes=${minutes ?? 'none'}`

/**
 * Le sujet par lequel commencer : celui qui a le plus de cartes à revoir, sinon le plus de nouvelles cartes. Aucun si
 * tout est à jour. À égalité, le premier des sujets suivis.
 */
function firstToReview(subjects: SubjectStats[]): SubjectStats | undefined {
  const most = (count: (subject: SubjectStats) => number) =>
    subjects.reduce<SubjectStats | undefined>(
      (best, subject) =>
        count(subject) > 0 && (!best || count(subject) > count(best)) ? subject : best,
      undefined,
    )
  return most((subject) => subject.counts.dueNow) ?? most((subject) => subject.newToday)
}

/** Le dessin du bandeau : une flèche qui revient, sur un disque. Décoratif. */
function Illustration() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 150 150"
      className="absolute -top-1.5 -right-5.5 size-[9.375rem]"
    >
      <circle cx="80" cy="74" r="70" className="fill-success-strong" />
      <path
        d="M110 62a32 32 0 1 0 4 28M110 40v22H88"
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="fill-none stroke-sun"
      />
    </svg>
  )
}

/** Un sujet suivi : ses cartes à revoir et ses nouvelles cartes du jour. Il ouvre le lancement de sa session. */
function SubjectRow({
  subject,
  category = 'LANGUAGES',
}: {
  subject: SubjectStats
  /** Sa catégorie, pour son icône s'il n'a pas de logo ; celle des langages tant que le catalogue charge. */
  category?: Subject['category']
}) {
  const due = subject.counts.dueNow
  const upToDate = due === 0 && subject.newToday === 0
  return (
    <li className="border-t-2 border-surface-muted first:border-t-0">
      <Link to={reviewPath(subject.slug)} className="flex items-center gap-3 rounded-lg py-2">
        <SubjectLogo subject={{ slug: subject.slug, category }} />
        <span className="min-w-0 flex-1 font-black wrap-anywhere">{subject.title}</span>{' '}
        {upToDate ? (
          <span className="text-[0.9375rem] font-extrabold text-ink-muted">À jour</span>
        ) : (
          <span className="flex flex-col items-end">
            <span className="text-[0.9375rem] font-black">{due} à revoir</span>{' '}
            {subject.newToday > 0 && (
              <span className="text-[0.8125rem] font-extrabold text-brand-strong">
                + {plural(subject.newToday, 'nouvelle')}
              </span>
            )}
          </span>
        )}
        <CaretRight weight="bold" aria-hidden className="size-5 shrink-0 text-ink-muted" />
      </Link>
    </li>
  )
}

/**
 * Les révisions du jour (ADR 0077) : les cartes à revoir maintenant, tous sujets suivis confondus, puis chaque sujet
 * avec ses cartes dues et ses nouvelles cartes. Une session porte toujours sur un sujet, pour une durée choisie
 * (ADR 0048) : « Commencer » lance celle du sujet qui a le plus à revoir, pour la durée de la dernière session ; un
 * sujet de la liste ouvre le choix de sa durée. Les « jours qui viennent » de la planche attendent que le serveur les
 * calcule.
 */
export function ReviewsOfTheDay() {
  const stats = useReviewStats()
  const subjects = useCatalogSubjects()
  const [stored] = useState(loadSessionSettings)

  if (stats.isError) {
    return (
      <ErrorState
        layout="page"
        heading="h1"
        message="Impossible de charger tes révisions."
        onRetry={() => void stats.refetch()}
      />
    )
  }
  if (!stats.data) return <LoadingState label="Chargement de tes révisions…" shape="door" />

  const due = stats.data.overall.dueNow
  const fresh = stats.data.subjects.reduce((sum, subject) => sum + subject.newToday, 0)
  const first = firstToReview(stats.data.subjects)
  const minutes = stored.minutes === undefined ? DEFAULT_MINUTES : stored.minutes
  const several = stats.data.subjects.length > 1

  return (
    <section className="flex flex-col gap-3.5">
      <header className="relative -mx-4 -mt-2 overflow-hidden rounded-b-3xl bg-success px-5 pt-5 pb-5.5 text-on-success shadow-[0_6px_0_0_var(--color-success-press)] md:mx-0 md:mt-0 md:rounded-3xl md:px-7">
        <Illustration />
        <h1 className={`relative ${eyebrow()}`}>Révisions du jour</h1>
        {due > 0 ? (
          <>
            <p className="relative mt-1 text-[3.5rem] leading-none font-black tracking-[-0.09375rem]">
              {due}
            </p>
            <p className="relative mt-0.5 text-[1.0625rem] font-extrabold">
              carte{due > 1 ? 's' : ''} à revoir
            </p>
          </>
        ) : (
          <>
            <p className={`relative mt-1.5 max-w-52 ${heading()}`}>Rien à revoir</p>
            <p className="relative mt-1 max-w-56 text-[1.0625rem] font-extrabold">
              {fresh > 0
                ? `${plural(fresh, 'nouvelle')} carte${fresh > 1 ? 's' : ''} à découvrir`
                : 'Tes cartes reviennent au bon moment.'}
            </p>
          </>
        )}
      </header>

      <ul aria-label="Tes sujets" className={`mt-1.5 flex flex-col ${card()} py-2`}>
        {stats.data.subjects.map((subject) => (
          <SubjectRow
            key={subject.slug}
            subject={subject}
            category={subjects.data?.find((candidate) => candidate.slug === subject.slug)?.category}
          />
        ))}
      </ul>

      <div className="flex items-center gap-3">
        <Rico pose="streak" size={76} decorative />
        <p className="font-bold text-ink-soft">
          Une carte revient juste avant que tu l’oublies. C’est ce qui la fait tenir.
        </p>
      </div>

      {first && (
        <Link
          to={startPath(first.slug, minutes)}
          className={button({ variant: 'success', size: 'lg' })}
        >
          {several ? `Commencer par ${first.title}` : 'Commencer'}
          <ArrowRight weight="bold" aria-hidden className="size-5" />
        </Link>
      )}
      <Link
        to="/review?view=catalog"
        className="inline-flex min-h-11 items-center self-start text-[0.9375rem] font-black text-brand-strong underline"
      >
        Réviser un autre sujet
      </Link>
    </section>
  )
}
