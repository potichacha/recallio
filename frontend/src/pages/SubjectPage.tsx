import { ErrorState } from '../components/states/ErrorState'
import { NotFoundState } from '../components/states/NotFoundState'
import { Link, useParams } from 'react-router'
import { useSubject, useSubjectThemes } from '../api/content'
import { ApiError } from '../api/errors'
import { useTour } from '../api/tour'
import { DraftBadge } from '../components/DraftBadge'
import { categoryLabel } from '../components/subjectCategories'
import { button } from '../components/ui/button'
import { PageHeader } from '../components/ui/PageHeader'

/**
 * Un sujet : ses thèmes (les chapitres de son document), dans l'ordre du document, et son Tour s'il en a un
 * (ADR 0037).
 */
export function SubjectPage() {
  const { slug = '' } = useParams()
  const subject = useSubject(slug)
  const themes = useSubjectThemes(slug)
  const tour = useTour(slug)
  const hasTour = (tour.data?.domains.length ?? 0) > 0

  if (subject.error instanceof ApiError && subject.error.status === 404) {
    return (
      <NotFoundState
        title="Sujet introuvable"
        text="Ce sujet n’existe pas, ou n’est pas encore publié."
        back={{ to: '/subjects', label: 'Retour aux sujets' }}
      />
    )
  }

  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        back={{ to: '/subjects', label: 'Tous les sujets' }}
        eyebrow={subject.data ? categoryLabel(subject.data.category) : undefined}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {subject.data?.title ?? 'Chargement…'}
            {subject.data?.status === 'DRAFT' && <DraftBadge />}
          </span>
        }
      >
        <div className="flex flex-wrap gap-2 pt-1">
          {hasTour && (
            <Link
              to={`/subjects/${encodeURIComponent(slug)}/tour`}
              className={button({ variant: 'secondary', size: 'sm' })}
            >
              Le Tour
            </Link>
          )}
          <Link
            to={`/subjects/${encodeURIComponent(slug)}/course`}
            className={button({ variant: 'secondary', size: 'sm' })}
          >
            Le cours
          </Link>
          <Link
            to={`/review?subject=${encodeURIComponent(slug)}`}
            className={button({ size: 'sm' })}
          >
            Réviser ce sujet
          </Link>
        </div>
      </PageHeader>
      {themes.isError && (
        <ErrorState
          message="Impossible de charger les thèmes."
          onRetry={() => void themes.refetch()}
        />
      )}
      {themes.isSuccess && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {themes.data.map((theme) => (
            <li key={theme.id}>
              <Link
                to={`/themes/${theme.slug}`}
                className="flex h-full flex-col gap-1 rounded-2xl bg-surface p-4 shadow-relief hover:bg-surface-muted"
              >
                <span className="font-black">{theme.title}</span>
                <span className="text-sm font-bold text-ink-muted">
                  {theme.cardCount} carte{theme.cardCount > 1 ? 's' : ''}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
