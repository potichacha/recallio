import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { NotFoundState } from '../components/states/NotFoundState'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useSubjects } from '../api/content'
import { ApiError } from '../api/errors'
import { useCheckTrialAnswer, useTrial, type TrialQuestion } from '../api/trial'
import { useSession } from '../auth/session'
import { CARD_TYPE_LABELS } from '../components/cardTypeLabels'
import { GradedQuestion } from '../components/GradedQuestion'
import { emptyDraft, isDraftComplete, toGradedAnswer } from '../components/gradedAnswers'
import { useLayoutMode } from '../components/layoutMode'
import { Markdown } from '../components/Markdown'
import { Rico } from '../components/Rico'
import { button } from '../components/ui/button'
import { card } from '../components/ui/card'
import { eyebrow, heading, lead } from '../components/ui/typography'
import { useFocusOnAppear } from '../components/useFocusOnAppear'
import { LegalLinks } from '../legal/LegalText'
import { answerFeedback } from '../review/feedback'
import { VerdictPanel } from '../review/VerdictPanel'
import { LessonHeader } from '../tour/LessonHeader'
import { trialStart } from './trialStart'

/**
 * L'essai sans compte (ADR 0050) : cinq questions corrigées tout de suite, puis l'invitation à créer son compte pour
 * garder sa progression. On voit ce que vaut l'application avant de donner son adresse.
 *
 * L'écran est celui des questions d'une leçon (ADR 0077) : sans la navigation sur un téléphone, une croix qui ramène à
 * l'accueil, une progression en segments, une question à la fois, et son verdict dans le panneau du bas. La question
 * posée sur la page publique mène ici : la suite garde le même habillage.
 */
export function TrialPage() {
  const { slug = '' } = useParams()
  const trial = useTrial(slug)
  const subjects = useSubjects()
  const location = useLocation()
  // La première question a pu être posée sur la page publique : l'essai reprend alors à la suivante.
  const [start] = useState(() => trialStart(location.state))
  const [position, setPosition] = useState(start.answered)
  const [right, setRight] = useState(start.right)
  const title = subjects.data?.find((subject) => subject.slug === slug)?.title ?? slug
  const missing = trial.error instanceof ApiError && trial.error.status === 404
  // Sans la navigation, comme une leçon ; elle revient pour un essai qui n'existe pas, d'où l'on doit pouvoir repartir.
  useLayoutMode({ focus: !missing })

  if (missing) {
    return (
      <NotFoundState
        title="Pas encore d’essai pour ce sujet"
        text="Ce sujet n’a pas encore de questions à essayer sans compte."
        back={{ to: '/', label: 'Retour à l’accueil' }}
      />
    )
  }
  if (trial.isError) {
    return (
      <ErrorState
        layout="page"
        heading="h1"
        message="Impossible de charger l’essai."
        onRetry={() => void trial.refetch()}
      />
    )
  }
  if (!trial.data) return <LoadingState label="Préparation de l’essai…" shape="card" />

  const { questions } = trial.data
  const question = questions.at(position)
  return (
    <section className="flex min-h-[calc(100dvh-1rem)] flex-col gap-4 md:min-h-0">
      <LessonHeader
        quitTo="/"
        quitLabel="Quitter l’essai"
        position={
          question
            ? `Question ${position + 1} sur ${questions.length}`
            : `${questions.length} questions sur ${questions.length}`
        }
        total={questions.length}
        done={position}
        current={question ? position : -1}
      />
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h1 className={`${eyebrow()} text-brand-strong`}>Essai : {title}</h1>
        {question && (
          <p className="text-sm font-extrabold text-ink-muted">
            Question {position + 1} sur {questions.length}
          </p>
        )}
      </header>
      {question ? (
        <TrialCard
          key={question.card.cardId}
          subject={slug}
          question={question}
          onNext={(correct) => {
            if (correct) setRight((current) => current + 1)
            setPosition((current) => current + 1)
          }}
        />
      ) : (
        <TrialSummary right={right} total={questions.length} />
      )}
    </section>
  )
}

function TrialCard({
  subject,
  question,
  onNext,
}: {
  subject: string
  question: TrialQuestion
  onNext: (correct: boolean) => void
}) {
  const { card: asked, notion } = question
  const check = useCheckTrialAnswer(subject, notion)
  const [draft, setDraft] = useState(() => emptyDraft(asked))
  const correction = check.data
  const nextQuestion = useFocusOnAppear<HTMLButtonElement>(correction !== undefined)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    check.mutate(toGradedAnswer(asked, draft), {
      onSuccess: (result) => answerFeedback(result.correct),
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-4">
      <GradedQuestion
        question={asked}
        label={CARD_TYPE_LABELS[asked.type]}
        draft={draft}
        correction={correction}
        inlineVerdict={false}
        onChange={setDraft}
      />
      {check.error && (
        <p role="alert" className="text-sm font-bold text-danger-strong">
          {check.error instanceof ApiError ? check.error.message : 'La vérification a échoué.'}
        </p>
      )}
      {correction ? (
        <VerdictPanel
          correct={correction.correct}
          title={correction.correct ? 'Juste !' : 'Pas tout à fait.'}
          nextRef={nextQuestion}
          onNext={() => onNext(correction.correct)}
          nextLabel="Question suivante"
        >
          <Markdown>{correction.explanation}</Markdown>
        </VerdictPanel>
      ) : (
        <button
          type="submit"
          disabled={!isDraftComplete(asked, draft) || check.isPending}
          className={`mt-auto mb-4 w-full md:mt-2 md:w-auto md:min-w-56 md:self-start ${button({ size: 'lg' })}`}
        >
          {check.isPending ? 'Vérification…' : 'Vérifier'}
        </button>
      )}
    </form>
  )
}

/** Le bilan de l'essai, et l'invitation à créer son compte : la suite se garde, la série commence aujourd'hui. */
function TrialSummary({ right, total }: { right: number; total: number }) {
  const session = useSession()
  return (
    <section
      aria-label="Bilan de l’essai"
      className={`mx-auto flex w-full max-w-md flex-col items-center gap-3 text-center ${card()}`}
    >
      <Rico pose={right === total ? 'cheering' : 'applauding'} size={112} decorative />
      <p className="text-[2.5rem] leading-none font-black text-brand-strong motion-safe:animate-pop">
        {right} / {total}
      </p>
      <h2 className={heading()}>
        {right === total ? 'Sans faute !' : 'Bien joué, tu as fait le tour de l’essai.'}
      </h2>
      <p className={`${lead()} text-ink-muted`}>
        Crée ton compte pour garder ta progression : les questions ratées reviendront au bon moment,
        et ta série commence aujourd’hui.
      </p>
      <div className="mt-1 flex w-full flex-col gap-3">
        <button
          type="button"
          onClick={() => session.login('/welcome')}
          className={button({ size: 'lg' })}
        >
          Créer mon compte
        </button>
        <Link to="/" className={button({ variant: 'secondary' })}>
          Essayer un autre sujet
        </Link>
      </div>
      <LegalLinks lead="Avant de créer ton compte, ce que Recallio garde sur toi, et qui l’édite :" />
    </section>
  )
}
