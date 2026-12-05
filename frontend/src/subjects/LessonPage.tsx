import { ErrorState } from '../components/states/ErrorState'
import { NotFoundState } from '../components/states/NotFoundState'
import { LoadingState } from '../components/states/LoadingState'
import { Link, useParams } from 'react-router'
import { useNotionLesson, useSubject } from '../api/content'
import { ApiError } from '../api/errors'
import { Markdown } from '../components/Markdown'
import { button } from '../components/ui/button'
import { PageHeader } from '../components/ui/PageHeader'
import { practicePath } from '../practice/practicePath'

/**
 * La leçon d'une notion, dans le cours d'un sujet (ADR 0052) : on la lit, puis on s'entraîne, ou l'on passe à la notion
 * suivante du référentiel. Lisible sans compte, comme le catalogue.
 */
export function LessonPage() {
  const { slug = '', notion = '' } = useParams()
  const subject = useSubject(slug)
  const lesson = useNotionLesson(slug, notion)
  const course = `/subjects/${encodeURIComponent(slug)}/course`
  const notFound = lesson.error instanceof ApiError && lesson.error.status === 404

  const back = { to: course, label: `Le cours de ${subject.data?.title ?? 'ce sujet'}` }

  if (notFound) {
    return (
      <NotFoundState
        title="Notion introuvable"
        text="Cette notion n’est pas dans le cours de ce sujet."
        back={back}
      />
    )
  }
  if (lesson.isError) {
    return (
      <ErrorState
        layout="page"
        heading="h1"
        message="Impossible de charger la leçon."
        onRetry={() => void lesson.refetch()}
      />
    )
  }
  return (
    <article className="flex flex-col gap-5">
      {lesson.isPending && <LoadingState label="Chargement de la leçon…" />}
      {lesson.data && (
        <>
          <PageHeader back={back} eyebrow={lesson.data.chapterTitle} title={lesson.data.title} />
          {lesson.data.lesson ? (
            <div className="rounded-2xl bg-surface p-5 shadow-relief">
              <Markdown>{lesson.data.lesson}</Markdown>
            </div>
          ) : (
            <p className="text-ink-muted">
              Cette notion n’a pas encore de leçon : ses cartes t’attendent à l’entraînement.
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Link to={practicePath(slug, notion)} className={button()}>
              S’entraîner sur cette notion
            </Link>
            {lesson.data.inTour && (
              <Link
                to={`/subjects/${encodeURIComponent(slug)}/tour/${encodeURIComponent(notion)}`}
                className={button({ variant: 'secondary' })}
              >
                Sa page dans le Tour
              </Link>
            )}
          </div>
          <nav
            aria-label="Leçons voisines"
            className="flex flex-wrap justify-between gap-3 text-sm"
          >
            {lesson.data.previous ? (
              <Link
                to={`${course}/${encodeURIComponent(lesson.data.previous.slug)}`}
                className="font-extrabold text-brand-strong underline underline-offset-2"
              >
                ← {lesson.data.previous.title}
              </Link>
            ) : (
              <span />
            )}
            {lesson.data.next && (
              <Link
                to={`${course}/${encodeURIComponent(lesson.data.next.slug)}`}
                className="font-extrabold text-brand-strong underline underline-offset-2"
              >
                {lesson.data.next.title} →
              </Link>
            )}
          </nav>
        </>
      )}
    </article>
  )
}
