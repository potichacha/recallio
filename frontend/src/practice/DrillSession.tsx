import { CheckCircle, X } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { useDrillQuestions, type DrillCorrection, type DrillDraw } from '../api/drill'
import { useLayoutMode } from '../components/layoutMode'
import { EmptyState } from '../components/states/EmptyState'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { answerFeedback } from '../review/feedback'
import { DrillQuestionCard } from './DrillQuestionCard'

/** La page suivante est demandée quand il reste ce nombre de questions devant soi : on n'attend jamais entre deux. */
const PREFETCH_AHEAD = 3

/** Comment une séance s'est terminée : ses corrections, et si c'est la limite du jour qui l'a arrêtée. */
export type DrillOutcome = { corrections: DrillCorrection[]; limitReached: boolean }

/**
 * Une séance de révision intensive (ADR 0078) : les questions s'enchaînent sans fin, dans l'ordre que fixe la graine,
 * et le serveur corrige chacune. Les pages sont demandées en avance. La croix termine la séance à tout moment et mène
 * au bilan ; la limite du jour, sans Plus, y mène aussi (ADR 0079). Sur un téléphone, la navigation s'efface, comme
 * pendant une session de révision.
 *
 * @param freeRemaining ce qu'il reste aujourd'hui sans Plus au départ de la séance ; absent avec Plus
 * @param onChangeSettings revient aux réglages, quand ces sujets et ce poste n'ont aucune question
 */
export function DrillSession({
  draw,
  formulateFirst,
  freeRemaining,
  onEnd,
  onChangeSettings,
}: {
  draw: DrillDraw
  formulateFirst: boolean
  freeRemaining?: number
  onEnd: (outcome: DrillOutcome) => void
  onChangeSettings: () => void
}) {
  const pages = useDrillQuestions(draw)
  const [position, setPosition] = useState(0)
  const [corrections, setCorrections] = useState<DrillCorrection[]>([])
  const [remaining, setRemaining] = useState(freeRemaining)
  useLayoutMode({ focus: true })

  const questions = useMemo(
    () => pages.data?.pages.flatMap((page) => page.questions) ?? [],
    [pages.data],
  )
  const question = questions.at(position)
  const ahead = questions.length - position
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = pages
  useEffect(() => {
    if (ahead <= PREFETCH_AHEAD && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) {
      void fetchNextPage()
    }
  }, [ahead, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage])

  const right = corrections.filter((correction) => correction.correct).length
  // La dernière réponse gratuite du jour est corrigée : quelle que soit la façon de finir, le bilan montre le mur.
  const lastFree = remaining === 0
  const end = (limitReached: boolean) =>
    onEnd({ corrections, limitReached: limitReached || lastFree })
  const corrected = (correction: DrillCorrection) => {
    answerFeedback(correction.correct)
    setCorrections((current) => [...current, correction])
    setRemaining(correction.remainingToday ?? undefined)
  }

  const body = () => {
    if (question) {
      return (
        // La question suivante entre par la droite, comme une carte qu'on tire.
        <div
          key={`${position}:${question.cardId}`}
          className="flex flex-1 flex-col gap-3 motion-safe:animate-slide-in"
        >
          <DrillQuestionCard
            question={question}
            formulateFirst={formulateFirst}
            lastFree={lastFree}
            onCorrected={corrected}
            onNext={() => (lastFree ? end(true) : setPosition(position + 1))}
            onLimit={() => end(true)}
          />
        </div>
      )
    }
    if (pages.isError) {
      return (
        <ErrorState
          message="Impossible de charger les questions."
          onRetry={() => void (questions.length === 0 ? pages.refetch() : fetchNextPage())}
        />
      )
    }
    if (pages.isPending || isFetchingNextPage) {
      return <LoadingState label="Préparation des questions…" shape="card" />
    }
    return questions.length === 0 ? (
      <EmptyState
        title="Aucune question pour ces sujets et ce poste."
        text="Essaie un autre poste, ou ajoute un sujet."
        pose="thinking"
      >
        <button type="button" onClick={onChangeSettings} className={button()}>
          Changer les réglages
        </button>
      </EmptyState>
    ) : (
      <EmptyState title="Il n’y a plus de question pour le moment." pose="neutral">
        <button type="button" onClick={() => end(false)} className={button()}>
          Voir le bilan
        </button>
      </EmptyState>
    )
  }

  return (
    <section className="flex min-h-[calc(100dvh-1rem)] flex-col gap-3 md:min-h-0 md:gap-4">
      <header className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Terminer et voir le bilan"
            title="Terminer et voir le bilan"
            onClick={() => end(false)}
            className="-ml-2.5 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-surface-muted"
          >
            <X weight="bold" aria-hidden className="size-6" />
          </button>
          <h1 className="flex-1 font-black">Question {position + 1}</h1>
          <p className="flex items-center gap-1.5 text-[0.9375rem] font-black text-success-strong">
            <CheckCircle weight="fill" aria-hidden className="size-5 text-success" />
            {right} juste{right > 1 ? 's' : ''}
          </p>
        </div>
        {remaining !== undefined && (
          <p className="text-[0.8125rem] font-bold text-ink-muted">
            {remaining === 0
              ? 'C’était ta dernière question gratuite d’aujourd’hui.'
              : `${remaining} question${remaining > 1 ? 's' : ''} gratuite${remaining > 1 ? 's' : ''} restante${remaining > 1 ? 's' : ''} aujourd’hui`}
          </p>
        )}
      </header>
      {body()}
    </section>
  )
}
