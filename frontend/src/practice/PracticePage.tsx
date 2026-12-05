import { EmptyState } from '../components/states/EmptyState'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { Link, useParams, useSearchParams } from 'react-router'
import { ApiError } from '../api/errors'
import { checkPracticeAnswer, usePractice } from '../api/practice'
import { PracticeDeck } from './PracticeDeck'
import { NotFoundState } from '../components/states/NotFoundState'
import { PageHeader } from '../components/ui/PageHeader'
import { lead } from '../components/ui/typography'

/**
 * S'entraîner sur une notion (ADR 0038) : toutes ses cartes, une à une, les formats mêlés. Rien n'est enregistré : la
 * révision espacée reprendra ces cartes, une par jour.
 */
export function PracticePage() {
  const { slug = '', notion = '' } = useParams()
  const [params] = useSearchParams()
  const practice = usePractice(slug, notion)
  const subjectPath = `/subjects/${encodeURIComponent(slug)}`
  const back =
    params.get('from') === 'tour'
      ? { to: `${subjectPath}/tour/${encodeURIComponent(notion)}`, label: 'Revenir au Tour' }
      : { to: `${subjectPath}/course`, label: 'Voir le cours' }

  if (practice.error instanceof ApiError && practice.error.status === 404) {
    return (
      <NotFoundState
        title="Notion introuvable"
        text="Cette notion n’est pas dans ce sujet."
        back={{ to: subjectPath, label: 'Retour au sujet' }}
      />
    )
  }
  if (practice.isError) {
    return (
      <ErrorState
        layout="page"
        heading="h1"
        message="Impossible de charger l’entraînement."
        onRetry={() => void practice.refetch()}
      />
    )
  }
  if (!practice.data) return <LoadingState label="Chargement…" shape="card" />

  const { notionTitle, cards } = practice.data
  return (
    <section className="flex flex-col gap-5">
      <PageHeader eyebrow="S’entraîner" title={`S’entraîner : ${notionTitle}`}>
        <p className={`${lead()} text-ink-muted`}>
          Rien n’est enregistré : ces cartes reviendront dans tes révisions, une par jour.
        </p>
      </PageHeader>
      {cards.length === 0 && (
        <EmptyState title="Cette notion n’a pas encore de cartes." pose="thinking" />
      )}
      <PracticeDeck
        subject={slug}
        cards={cards}
        check={(answer) => checkPracticeAnswer(slug, notion, answer)}
        startAt={params.get('card')}
        doneLabel="Entraînement terminé !"
      />
      <Link
        to={back.to}
        className="self-start text-sm font-extrabold text-brand-strong underline underline-offset-2"
      >
        {back.label}
      </Link>
    </section>
  )
}
