import { ErrorState } from '../components/states/ErrorState'
import { NotFoundState } from '../components/states/NotFoundState'
import { Link, useParams, useSearchParams } from 'react-router'
import { useTheme, useThemeCards } from '../api/content'
import { ApiError } from '../api/errors'
import { CardItem } from './CardItem'
import { button } from '../components/ui/button'
import { PageHeader } from '../components/ui/PageHeader'

export function ThemePage() {
  const { slug = '' } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const page = Math.max(0, Number(searchParams.get('page') ?? 0) || 0)
  const theme = useTheme(slug)
  const cards = useThemeCards(slug, page)

  if (theme.error instanceof ApiError && theme.error.status === 404) {
    return (
      <NotFoundState
        title="Thème introuvable"
        text="Ce thème n’existe pas, ou son sujet n’est pas encore publié."
        back={{ to: '/subjects', label: 'Retour aux sujets' }}
      />
    )
  }

  const goTo = (target: number) => setSearchParams(target === 0 ? {} : { page: String(target) })

  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        back={{
          to: theme.data ? `/subjects/${theme.data.subjectSlug}` : '/subjects',
          label: theme.data ? `Thèmes ${theme.data.subjectTitle}` : 'Tous les sujets',
        }}
        eyebrow={theme.data?.subjectTitle}
        title={theme.data?.title ?? 'Chargement…'}
      >
        <Link
          to={`/review?theme=${encodeURIComponent(slug)}`}
          className={`self-start ${button({ size: 'sm' })}`}
        >
          Réviser ce thème
        </Link>
      </PageHeader>
      {cards.isError && (
        <ErrorState
          message="Impossible de charger les cartes."
          onRetry={() => void cards.refetch()}
        />
      )}
      {cards.isSuccess && (
        <>
          <ol className="flex flex-col gap-4">
            {cards.data.items.map((card) => (
              <li key={card.id}>
                <CardItem card={card} />
              </li>
            ))}
          </ol>
          {cards.data.totalPages > 1 && (
            <nav aria-label="Pagination" className="flex items-center justify-between">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => goTo(page - 1)}
                className={button({ variant: 'secondary', size: 'sm' })}
              >
                Précédent
              </button>
              <span className="text-sm text-ink-muted">
                Page {page + 1} / {cards.data.totalPages}
              </span>
              <button
                type="button"
                disabled={page + 1 >= cards.data.totalPages}
                onClick={() => goTo(page + 1)}
                className={button({ variant: 'secondary', size: 'sm' })}
              >
                Suivant
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  )
}
