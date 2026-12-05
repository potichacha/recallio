import { ArrowLeft, ArrowRight } from '@phosphor-icons/react'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { NotFoundState } from '../components/states/NotFoundState'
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
import { LessonHeader } from './LessonHeader'
import { LessonQuestions } from './LessonQuestions'
import { Playground } from './Playground'
import { TaskPanel } from './TaskPanel'
import { TestYourself } from './TestYourself'
import {
  learningPathOf,
  neighbours,
  QUESTIONS_STEP,
  questionsPath,
  tourPath,
  tourSteps,
  type TourStep,
} from './tourSteps'
import { button } from '../components/ui/button'
import { eyebrow, heading } from '../components/ui/typography'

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
  // Les questions de la leçon (ADR 0077), une à la fois, prennent la place de ses pages.
  const inQuestions = params.get('step') === QUESTIONS_STEP && session.status === 'authenticated'
  // Une leçon se lit et se valide sans la navigation, comme une session de révision ; ses pages prennent la largeur.
  useLayoutMode({ wide: !inQuestions, focus: true })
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
    return notFound ? (
      <MissingPage tourLink={tourLink} />
    ) : (
      <section className="flex flex-col gap-4">
        <ErrorState
          layout="page"
          heading="h1"
          message="Impossible de charger la page."
          onRetry={() => void pages.refetch()}
        />
        <Link
          to={tourLink}
          className="self-center font-extrabold text-brand-strong underline underline-offset-2"
        >
          Retour au sommaire du Tour
        </Link>
      </section>
    )
  }
  if (!pages.data) return <LoadingState label="Chargement de la leçon…" />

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
  if (!page) return <MissingPage tourLink={tourLink} />

  const steps = outline.data ? tourSteps(outline.data) : []
  const around = neighbours(steps, { notion, page: pageNumber })
  const pageCount = pages.data.pages.length
  const lastPage = pageNumber === pageCount
  // Dans la leçon, les pages voisines se connaissent sans le sommaire ; au-delà, c'est lui qui dit la leçon d'à côté.
  const previous = pageNumber > 1 ? { notion, page: pageNumber - 1 } : around.previous
  const next = lastPage ? around.next : { notion, page: pageNumber + 1 }
  const chapter = outline.data?.domains
    .flatMap((domain) => domain.chapters)
    .find((candidate) => candidate.notions.some((entry) => entry.slug === notion))
  // Les exercices d'un chapitre viennent après sa dernière page.
  const endsChapter = lastPage && chapter?.notions.at(-1)?.slug === notion
  const authenticated = session.status === 'authenticated'

  return (
    <article className="flex flex-col gap-4 pb-5 md:gap-5 md:pb-0">
      {/* Qui a un compte vient du chemin et y retourne ; un visiteur lit le Tour depuis son sommaire. */}
      <LessonHeader
        quitTo={authenticated ? learningPathOf(slug) : tourLink}
        position={`Page ${pageNumber} sur ${pageCount}`}
        total={pageCount}
        done={pageNumber - 1}
        current={pageNumber - 1}
        written
      />
      <div>
        <p className={`${eyebrow()} text-brand-strong`}>
          {outline.data ? `${outline.data.subjectTitle} · ` : ''}
          {pages.data.chapterTitle}
        </p>
        <h1 className={`mt-1.5 ${heading()} md:text-[2.5rem]`}>{page.title}</h1>
      </div>
      {/* L'ordre du document est celui d'un téléphone, du clavier et d'un lecteur d'écran : le cours, le programme
          qu'il annonce, puis les questions. Sur un écran large, le programme occupe la colonne de droite. */}
      <div className="grid gap-5 xl:grid-cols-[1fr_1.2fr] xl:items-start xl:gap-7">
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
          {authenticated && lastPage && (
            <TestYourself key={notion} subject={slug} notion={notion} />
          )}
          {lastPage && <Validation subject={slug} notion={notion} />}
          {chapter && endsChapter && chapter.exercises.length > 0 && (
            <ChapterExercises subject={slug} title={chapter.title} exercises={chapter.exercises} />
          )}
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-bold">
            <li>
              <Link
                to={practicePath(slug, notion, { from: 'tour' })}
                className="text-brand-strong underline"
              >
                S’entraîner sur cette notion
              </Link>
            </li>
            <li>
              <Link to={tourLink} className="text-brand-strong underline">
                Sommaire du Tour
              </Link>
            </li>
          </ul>
          {authenticated && (
            <ReportButton
              key={`report-${notion}/${pageNumber}`}
              target={{ subject: slug, notion, page: pageNumber }}
            />
          )}
        </div>
      </div>
      <LessonNavigation
        subject={slug}
        previous={previous}
        next={next}
        lastPage={lastPage}
        // Sans le sommaire, on ne sait pas s'il y a une leçon suivante : rien plutôt qu'un « Retour au sommaire » faux.
        tourLink={outline.data ? tourLink : undefined}
      />
    </article>
  )
}

/** La porte des questions : un encart à plat, lisible aussi sur le fond blanc d'une leçon sur téléphone. */
const GATE = 'flex flex-col items-start gap-3 rounded-2xl bg-surface-muted p-4.5'

/** Note la page ouverte par un utilisateur connecté : le sommaire lui proposera d'y reprendre (ADR 0037). */
/** Une notion ou une page qui n'est pas dans le Tour : pas une panne, rien à réessayer, seulement le sommaire. */
function MissingPage({ tourLink }: { tourLink: string }) {
  return (
    <NotFoundState
      title="Page introuvable"
      text="Cette page n’est pas dans le Tour de ce sujet."
      back={{ to: tourLink, label: 'Retour au sommaire du Tour' }}
    />
  )
}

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
    <section aria-labelledby="lesson-gate" className={GATE}>
      <h2 id="lesson-gate" className={heading({ size: 'md' })}>
        Valider la leçon
      </h2>
      <p className="text-sm font-bold text-ink-muted">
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
    <section aria-labelledby="lesson-gate" className={GATE}>
      <h2 id="lesson-gate" className={heading({ size: 'md' })}>
        Valider la leçon
      </h2>
      {checkpoint.data.validated ? (
        <>
          <p role="status" className="font-black text-success-strong">
            Leçon validée !
          </p>
          <Link to={questionsPath(subject, notion)} className={button({ variant: 'secondary' })}>
            Refaire les questions
          </Link>
        </>
      ) : (
        <>
          <p className="text-sm font-bold text-ink-muted">
            {count} question{count > 1 ? 's' : ''}, une à la fois. Réponds juste à toutes pour
            valider la leçon : elles ne comptent pas dans tes révisions.
          </p>
          <Link
            to={questionsPath(subject, notion)}
            className={`w-full md:w-auto ${button({ size: 'lg' })}`}
          >
            Passer aux questions
          </Link>
        </>
      )}
    </section>
  )
}

/**
 * Le bas d'une page de leçon (ADR 0077) : revenir d'une page, et la suite. Dans la leçon, « Continuer » ; à sa
 * dernière page, les questions sont l'action principale, et la leçon suivante reste ouverte à qui veut seulement lire.
 */
function LessonNavigation({
  subject,
  previous,
  next,
  lastPage,
  tourLink,
}: {
  subject: string
  previous: TourStep | undefined
  next: TourStep | undefined
  lastPage: boolean
  tourLink: string | undefined
}) {
  return (
    <nav
      aria-label="Suite de la leçon"
      className="flex items-center justify-end gap-3 md:border-t-2 md:border-line md:pt-5"
    >
      {previous && (
        <Link
          to={tourPath(subject, previous)}
          className={`mr-auto ${button({ variant: 'ghost' })}`}
        >
          <ArrowLeft weight="bold" aria-hidden className="size-5" />
          Précédent
        </Link>
      )}
      {next && !lastPage && (
        <Link
          to={tourPath(subject, next)}
          className={`flex-1 md:min-w-56 md:flex-none ${button({ size: 'lg' })}`}
        >
          Continuer
          <ArrowRight weight="bold" aria-hidden className="size-5" />
        </Link>
      )}
      {next && lastPage && (
        <Link to={tourPath(subject, next)} className={button({ variant: 'secondary' })}>
          Leçon suivante
          <ArrowRight weight="bold" aria-hidden className="size-5" />
        </Link>
      )}
      {!next && tourLink && (
        <Link to={tourLink} className={button({ variant: 'secondary' })}>
          Retour au sommaire
        </Link>
      )}
    </nav>
  )
}
