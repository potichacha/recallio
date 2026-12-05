import { EmptyState } from '../components/states/EmptyState'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { Link, useParams } from 'react-router'
import { useCatalogSubjects } from '../api/content'
import { checkMistakeAnswer, useMistakes } from '../api/mistakes'
import { PracticeDeck } from './PracticeDeck'
import { PageHeader } from '../components/ui/PageHeader'
import { lead } from '../components/ui/typography'

/**
 * Le carnet d'erreurs d'un sujet (ADR 0057) : les cartes ratées ces sept derniers jours et pas réussies depuis, à
 * refaire tout de suite. Rien n'est enregistré : elles reviennent aussi dans les révisions, à leur heure.
 */
export function MistakesPage() {
  const { slug = '' } = useParams()
  const mistakes = useMistakes(slug, { session: true })
  const subjects = useCatalogSubjects()
  const title = subjects.data?.find((subject) => subject.slug === slug)?.title ?? slug

  if (mistakes.isError) {
    return (
      <ErrorState
        layout="page"
        heading="h1"
        message="Impossible de charger tes erreurs."
        onRetry={() => void mistakes.refetch()}
      />
    )
  }
  if (!mistakes.data) return <LoadingState label="Chargement…" shape="card" />

  const { cards } = mistakes.data
  return (
    <section className="flex flex-col gap-5">
      <PageHeader
        back={{ to: '/practice', label: 'Retour à S’entraîner' }}
        eyebrow="S’entraîner"
        title={`Mes erreurs de la semaine : ${title}`}
      >
        <p className={`${lead()} text-ink-muted`}>
          Les cartes que tu as ratées ces sept derniers jours, sans les avoir réussies depuis. Rien
          n’est enregistré : elles reviendront aussi dans tes révisions.
        </p>
      </PageHeader>
      {cards.length === 0 && (
        <EmptyState
          title="Aucune erreur à revoir cette semaine."
          text="Une carte ratée en révision arrive ici, et en sort quand tu la réussis."
          pose="cheering"
        />
      )}
      <PracticeDeck
        subject={slug}
        cards={cards}
        check={(answer) => checkMistakeAnswer(slug, answer)}
        showNotion
        doneLabel="Erreurs revues !"
      />
      <Link
        to={`/review?subject=${encodeURIComponent(slug)}`}
        className="self-start text-sm font-extrabold text-brand-strong underline underline-offset-2"
      >
        Revenir aux révisions
      </Link>
    </section>
  )
}
