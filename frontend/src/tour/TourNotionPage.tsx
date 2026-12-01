import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { useEffect } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'
import { ApiError } from '../api/errors'
import { useSaveTourLastPage, useTour, useTourCheckpoint, useTourNotion } from '../api/tour'
import { useSession } from '../auth/session'
import { Markdown } from '../components/Markdown'
import { useLayoutMode } from '../components/layoutMode'
import { ReportButton } from '../components/ReportButton'
import { practicePath } from '../practice/practicePath'
import { ChapterExercises } from './ChapterExercises'
import { LessonQuestions } from './LessonQuestions'
import { Playground } from './Playground'
import { TaskPanel } from './TaskPanel'
import { TestYourself } from './TestYourself'
import {
  neighbours,
  QUESTIONS_STEP,
  questionsPath,
  tourPath,
  tourSteps,
  type TourStep,
} from './tourSteps'
import { button } from '../components/ui/button'

/**
 * Une page du Tour (ADR 0037) : son texte, puis son programme à modifier et à exécuter, puis les pages voisines. Le
 * rang de la page dans sa notion est dans l'adresse (`?page=2`), pour qu'un lien mène à la bonne page. Sur un grand
 * écran, deux colonnes (ADR 0050) : le cours à gauche, le code à droite, qui reste en vue pendant la lecture.
 */
export function TourNotionPage() {
  const { slug = '', notion = '' } = useParams()
  const [params] = useSearchParams()
  const pageNumber = Math.max(1, Number(params.get('page')) || 1)
  const outline = useTour(slug)
  const pages = useTourNotion(slug, notion)
  const session = useSession()
  // Les questions de la leçon (ADR 0077) : une à la fois, sans la navigation, comme une session de révision.
  const inQuestions = params.get('step') === QUESTIONS_STEP && session.status === 'authenticated'
  useLayoutMode({ wide: !inQuestions, focus: inQuestions })
  const pageExists = pages.data !== undefined && pageNumber <= pages.data.pages.length
  // Répondre aux questions n'ouvre pas une page : « Reprendre le Tour » garde la dernière page lue.
  useRememberPage(
    slug,
    notion,
    pageNumber,
    session.status === 'authenticated' && pageExists && !inQuestions,
  )
  const tourLink = `/subjects/${encodeURIComponent(slug)}/tour`

  if (pages.isError) {
    // Une page introuvable n'est pas une panne : rien à réessayer, seulement le sommaire.
    const notFound = pages.error instanceof ApiError && pages.error.status === 404
    return (
      <section className="flex flex-col gap-3">
        {notFound ? (
          <h1 className="text-2xl font-bold">Page introuvable</h1>
        ) : (
          <ErrorState
            message="Impossible de charger la page."
            onRetry={() => void pages.refetch()}
          />
        )}
        <Link to={tourLink} className="text-brand hover:underline">
          Retour au sommaire du Tour
        </Link>
      </section>
    )
  }
  if (!pages.data) return <LoadingState label="Chargement…" />

  if (inQuestions) {
    return (
      <LessonQuestions
        key={notion}
        subject={slug}
        subjectTitle={outline.data?.subjectTitle}
        notion={notion}
        title={pages.data.title}
      />
    )
  }

  const page = pages.data.pages[pageNumber - 1]
  if (!page) {
    return (
      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold">Page introuvable</h1>
        <Link to={tourLink} className="text-brand hover:underline">
          Retour au sommaire du Tour
        </Link>
      </section>
    )
  }

  const steps = outline.data ? tourSteps(outline.data) : []
  const { index, previous, next } = neighbours(steps, { notion, page: pageNumber })
  const lastPage = pageNumber === pages.data.pages.length
  const chapter = outline.data?.domains
    .flatMap((domain) => domain.chapters)
    .find((candidate) => candidate.notions.some((entry) => entry.slug === notion))
  // Les exercices d'un chapitre viennent après sa dernière page.
  const endsChapter = lastPage && chapter?.notions.at(-1)?.slug === notion

  return (
    <article className="flex flex-col gap-5">
      <nav aria-label="Fil d’Ariane" className="text-sm text-ink-muted">
        {/* Dans une phrase, un lien se reconnaît à son soulignement, pas à sa seule couleur (WCAG 1.4.1). */}
        <Link to={tourLink} className="text-brand underline">
          Le Tour{outline.data ? ` de ${outline.data.subjectTitle}` : ''}
        </Link>
        {' › '}
        {pages.data.chapterTitle}
      </nav>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{page.title}</h1>
        {index >= 0 && (
          <p className="text-sm text-ink-muted">
            Page {index + 1} sur {steps.length}
          </p>
        )}
      </header>
      {/* L'ordre du document est celui d'un téléphone, du clavier et d'un lecteur d'écran : le cours, le programme
          qu'il annonce, puis les questions. Sur un écran large, le programme occupe la colonne de droite. */}
      <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
        <div className="min-w-0">
          <Markdown>{page.text}</Markdown>
        </div>
        <div className="flex min-w-0 flex-col gap-5 xl:sticky xl:top-6 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          {/* Une page neuve, un programme neuf : la clé recrée l'éditeur et oublie la sortie de la page précédente. */}
          <Playground key={`${notion}/${pageNumber}`} files={page.example} />
          {page.task && (
            <TaskPanel
              key={`${notion}/${pageNumber}/task`}
              subject={slug}
              notion={notion}
              page={pageNumber}
              task={page.task}
            />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-5 xl:col-start-1">
          {session.status === 'authenticated' && lastPage && (
            <TestYourself key={notion} subject={slug} notion={notion} />
          )}
          <Link
            to={practicePath(slug, notion, { from: 'tour' })}
            className="self-start text-sm font-medium text-brand-strong hover:underline"
          >
            S’entraîner sur cette notion
          </Link>
          {session.status === 'authenticated' && (
            <ReportButton
              key={`report-${notion}/${pageNumber}`}
              target={{ subject: slug, notion, page: pageNumber }}
            />
          )}
          {lastPage && <Validation subject={slug} notion={notion} />}
          {chapter && endsChapter && chapter.exercises.length > 0 && (
            <ChapterExercises subject={slug} title={chapter.title} exercises={chapter.exercises} />
          )}
        </div>
      </div>
      {/* Sans le sommaire, on ne sait pas s'il y a une page suivante : rien plutôt qu'un « Retour au sommaire » faux. */}
      {outline.data && (
        <TourNavigation subject={slug} previous={previous} next={next} tourLink={tourLink} />
      )}
    </article>
  )
}

/** Note la page ouverte par un utilisateur connecté : le sommaire lui proposera d'y reprendre (ADR 0037). */
function useRememberPage(subject: string, notion: string, page: number, enabled: boolean) {
  const { mutate } = useSaveTourLastPage(subject)
  useEffect(() => {
    if (enabled) mutate({ notion, page })
  }, [enabled, mutate, notion, page])
}

/** Ce qui mène aux questions de la leçon, sur sa dernière page : il faut être connecté pour la valider (ADR 0037). */
function Validation({ subject, notion }: { subject: string; notion: string }) {
  const session = useSession()
  const location = useLocation()
  if (session.status === 'authenticated') {
    return <LessonGate key={notion} subject={subject} notion={notion} />
  }
  if (session.status !== 'anonymous') return null
  return (
    <section
      aria-labelledby="lesson-gate"
      className="flex flex-col items-start gap-3 rounded-xl bg-surface p-5 shadow-sm"
    >
      <h2 id="lesson-gate" className="text-lg font-semibold">
        Valider la leçon
      </h2>
      <p className="text-sm text-ink-muted">
        Connecte-toi pour répondre aux questions et suivre ta progression dans le Tour.
      </p>
      <button
        type="button"
        onClick={() => session.login(location.pathname + location.search)}
        className={button({ variant: 'secondary' })}
      >
        Se connecter pour valider
      </button>
    </section>
  )
}

/**
 * La porte des questions d'une leçon (ADR 0077) : combien il y en a, et le bouton qui y mène. Une fois la leçon
 * validée, elle le dit, et les questions se refont si l'on veut.
 */
function LessonGate({ subject, notion }: { subject: string; notion: string }) {
  const checkpoint = useTourCheckpoint(subject, notion)
  if (checkpoint.isError) {
    return (
      <ErrorState
        message="Impossible de charger les questions de cette leçon."
        onRetry={() => void checkpoint.refetch()}
      />
    )
  }
  if (!checkpoint.data) return null
  const count = checkpoint.data.questions.length
  return (
    <section
      aria-labelledby="lesson-gate"
      className="flex flex-col items-start gap-3 rounded-xl bg-surface p-5 shadow-sm"
    >
      <h2 id="lesson-gate" className="text-lg font-semibold">
        Valider la leçon
      </h2>
      {checkpoint.data.validated ? (
        <>
          <p role="status" className="font-medium text-success">
            Leçon validée !
          </p>
          <Link to={questionsPath(subject, notion)} className={button({ variant: 'secondary' })}>
            Refaire les questions
          </Link>
        </>
      ) : (
        <>
          <p className="text-sm text-ink-muted">
            {count} question{count > 1 ? 's' : ''}, une à la fois. Réponds juste à toutes pour
            valider la leçon : elles ne comptent pas dans tes révisions.
          </p>
          <Link to={questionsPath(subject, notion)} className={button()}>
            Passer aux questions
          </Link>
        </>
      )}
    </section>
  )
}

function TourNavigation({
  subject,
  previous,
  next,
  tourLink,
}: {
  subject: string
  previous: TourStep | undefined
  next: TourStep | undefined
  tourLink: string
}) {
  return (
    <nav
      aria-label="Pages du Tour"
      className="flex items-center justify-between gap-3 border-t border-line pt-4"
    >
      {previous ? (
        <Link
          to={tourPath(subject, previous)}
          aria-label="Page précédente"
          className="rounded-lg border border-line px-4 py-2 font-medium text-ink-soft hover:bg-surface-muted"
        >
          ← Précédente
        </Link>
      ) : (
        <span />
      )}
      {next ? (
        <Link to={tourPath(subject, next)} aria-label="Page suivante" className={button()}>
          Suivante →
        </Link>
      ) : (
        <Link to={tourLink} className="font-medium text-brand-strong hover:underline">
          Retour au sommaire
        </Link>
      )}
    </nav>
  )
}
