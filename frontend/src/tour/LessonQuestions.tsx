import { X } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useCheckPracticeAnswer } from '../api/practice'
import { useCheckTourNotion, useTourCheckpoint, type TourQuestion } from '../api/tour'
import { CARD_TYPE_LABELS } from '../components/cardTypeLabels'
import { GradedQuestion } from '../components/GradedQuestion'
import {
  emptyDraft,
  isDraftComplete,
  toGradedAnswer,
  type AnswerDraft,
  type GradedCorrection,
} from '../components/gradedAnswers'
import { Markdown } from '../components/Markdown'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { SegmentedProgress } from '../components/ui/SegmentedProgress'
import { eyebrow } from '../components/ui/typography'
import { VerdictPanel } from '../review/VerdictPanel'
import { LessonEnd } from './LessonEnd'
import { learningPathOf } from './tourSteps'

type Props = {
  subject: string
  /** Absent tant que le sommaire du Tour charge : la fin de leçon s'en passe. */
  subjectTitle?: string
  notion: string
  /** Le titre de la leçon : celui de sa notion. */
  title: string
}

/**
 * Les questions d'une leçon (ADR 0077), une à la fois : on répond, le serveur corrige, et le verdict arrive dans un
 * panneau, juste ou faux, avec l'explication. À la dernière, toutes les réponses partent ensemble : toutes justes, la
 * notion est validée dans le Tour (ADR 0037), et la leçon se termine. Sinon, on refait les questions. Rien de tout cela
 * n'est une révision : FSRS ne voit que les révisions espacées.
 */
export function LessonQuestions(props: Props) {
  const [run, setRun] = useState(0)
  // Refaire les questions repart de zéro : la clé oublie les réponses et les corrections.
  return <Questions key={run} {...props} onRetry={() => setRun((current) => current + 1)} />
}

function Questions({
  subject,
  subjectTitle,
  notion,
  title,
  onRetry,
}: Props & { onRetry: () => void }) {
  const checkpoint = useTourCheckpoint(subject, notion)
  const check = useCheckPracticeAnswer(subject, notion)
  const finish = useCheckTourNotion(subject, notion)
  const [step, setStep] = useState(0)
  const [drafts, setDrafts] = useState<Record<string, AnswerDraft>>({})
  const [corrections, setCorrections] = useState<Record<string, GradedCorrection>>({})
  const next = useRef<HTMLButtonElement>(null)

  const questions = checkpoint.data?.questions ?? []
  const question = questions[step] as TourQuestion | undefined
  const correction = question && corrections[question.cardId]
  // Le verdict arrivé, le focus passe sur le bouton qui mène à la suite, comme en révision.
  useEffect(() => {
    if (correction) next.current?.focus()
  }, [correction])

  if (checkpoint.isError) {
    return (
      <ErrorState
        message="Impossible de charger les questions de cette leçon."
        onRetry={() => void checkpoint.refetch()}
      />
    )
  }
  if (!checkpoint.data || !question) return <LoadingState label="Chargement des questions…" />

  const draftOf = (asked: TourQuestion) => drafts[asked.cardId] ?? emptyDraft(asked)
  const answers = () => questions.map((asked) => toGradedAnswer(asked, draftOf(asked)))

  if (finish.data) {
    return (
      <LessonEnd
        validated={finish.data.validated}
        correct={finish.data.results.filter((result) => result.correct).length}
        total={questions.length}
        subject={subject}
        subjectTitle={subjectTitle}
        notion={notion}
        title={title}
        onRetry={onRetry}
      />
    )
  }
  if (finish.isError) {
    return (
      <ErrorState
        message="Impossible de valider la leçon."
        onRetry={() => finish.mutate(answers())}
      />
    )
  }
  if (finish.isPending) return <LoadingState label="Validation de la leçon…" />

  const draft = draftOf(question)
  const last = step === questions.length - 1
  const position = `Question ${step + 1} sur ${questions.length}`

  const submit = (event: FormEvent) => {
    event.preventDefault()
    check.mutate(toGradedAnswer(question, draft), {
      onSuccess: (graded) =>
        setCorrections((current) => ({ ...current, [question.cardId]: graded })),
    })
  }
  const goOn = () => {
    if (last) finish.mutate(answers())
    else setStep(step + 1)
  }

  return (
    <section className="flex min-h-[calc(100dvh-1rem)] flex-col gap-4 md:min-h-0">
      <header className="flex items-center gap-3">
        <Link
          to={learningPathOf(subject)}
          aria-label="Quitter la leçon"
          className="-ml-2.5 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-surface-muted"
        >
          <X weight="bold" aria-hidden className="size-6" />
        </Link>
        <SegmentedProgress
          total={questions.length}
          filled={Object.keys(corrections).length}
          label={position}
        />
      </header>
      <h1 className={`${eyebrow()} text-brand-strong`}>{title}</h1>
      <form onSubmit={submit} className="flex flex-1 flex-col gap-4">
        <GradedQuestion
          key={question.cardId}
          question={question}
          label={`${position} · ${CARD_TYPE_LABELS[question.type]}`}
          draft={draft}
          correction={correction}
          inlineVerdict={false}
          onChange={(changed) =>
            setDrafts((current) => ({ ...current, [question.cardId]: changed }))
          }
        />
        {check.isError && (
          <p role="alert" className="text-sm font-bold text-danger-strong">
            La vérification a échoué. Réessaie.
          </p>
        )}
        {correction ? (
          <VerdictPanel
            correct={correction.correct}
            title={correction.correct ? 'Juste !' : 'Pas tout à fait.'}
            nextRef={next}
            onNext={goOn}
            nextLabel={last ? 'Terminer la leçon' : 'Continuer'}
          >
            <Markdown>{correction.explanation}</Markdown>
          </VerdictPanel>
        ) : (
          <button
            type="submit"
            disabled={!isDraftComplete(question, draft) || check.isPending}
            className={`mt-auto mb-4 w-full md:mt-2 md:w-auto md:min-w-56 md:self-start ${button({ size: 'lg' })}`}
          >
            {check.isPending ? 'Vérification…' : 'Valider'}
          </button>
        )}
      </form>
    </section>
  )
}
