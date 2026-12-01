import { Play } from '@phosphor-icons/react'
import { useState } from 'react'
import { ApiError } from '../api/errors'
import {
  useRecordReview,
  useRunExercise,
  type ExerciseFile,
  type QueuedCard,
  type ReviewResult,
} from '../api/review'
import { AnswerVerdict } from '../components/AnswerVerdict'
import { Markdown } from '../components/Markdown'
import { SourceFiles } from '../components/SourceFiles'
import { useFocusOnAppear } from '../components/useFocusOnAppear'
import { CARD_ACTION, CARD_FRAME } from './cardFrame'
import { CardHeader } from './CardHeader'
import { ExerciseEditor } from './ExerciseEditor'
import { ExerciseRunResult } from './ExerciseRunResult'
import { button } from '../components/ui/button'

/**
 * Un exercice de code (ADR 0029, 0030) : on modifie le code de départ dans l'éditeur, un onglet par fichier, on
 * l'essaie contre ses tests autant de fois qu'on veut, puis on le rend. Les tests le jugent, et la solution apparaît
 * avec la correction. C'est la planche « Exercice » (ADR 0077) : le code dans un panneau sombre, les tests dans leur
 * encart, « Essayer » et « Rendre » côte à côte.
 */
export function ExerciseCard({
  card,
  onReviewed,
}: {
  card: QueuedCard
  onReviewed: (result: ReviewResult) => void
}) {
  const [shownAt] = useState(() => Date.now())
  const [requestId] = useState(() => crypto.randomUUID())
  const [files, setFiles] = useState<ExerciseFile[]>(() => card.exercise?.starter ?? [])
  const run = useRunExercise()
  const record = useRecordReview()
  const result = record.data
  const correction = result?.correction
  const passed = result?.rating === 'GOOD'
  const busy = run.isPending || record.isPending
  const nextCard = useFocusOnAppear<HTMLButtonElement>(correction != null)

  const edit = (path: string, content: string) =>
    setFiles((current) => current.map((file) => (file.path === path ? { path, content } : file)))

  const submit = () =>
    record.mutate({
      requestId,
      cardId: card.cardId,
      submittedFiles: files,
      elapsedMs: Date.now() - shownAt,
    })

  const error = run.error ?? record.error

  return (
    <article className={CARD_FRAME}>
      <CardHeader card={card} />
      <Markdown>{card.prompt}</Markdown>

      <ExerciseEditor
        files={files}
        tests={card.exercise?.tests ?? []}
        readOnly={correction !== undefined}
        onEdit={edit}
        tone="code"
      />

      {error && (
        <p role="alert" className="text-sm font-bold text-danger">
          {error instanceof ApiError ? error.message : 'L’exécution a échoué.'}
        </p>
      )}

      {!correction && run.data && <ExerciseRunResult run={run.data} />}

      {!correction && (
        <div className="mt-auto grid grid-cols-2 gap-3 pb-4 md:mt-0 md:flex md:pb-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => run.mutate({ cardId: card.cardId, files })}
            className={`md:min-w-40 ${button({ variant: 'secondary', size: 'lg' })}`}
          >
            <Play weight="fill" aria-hidden className="size-4" />
            {run.isPending ? 'Exécution…' : 'Essayer'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={submit}
            className={`md:min-w-40 ${button({ size: 'lg' })}`}
          >
            {record.isPending ? 'Correction…' : 'Rendre'}
          </button>
        </div>
      )}

      {correction && (
        <>
          <div className={`rounded-2xl p-4.5 ${passed ? 'bg-success-soft' : 'bg-danger-soft'}`}>
            <AnswerVerdict
              correct={passed}
              detail={passed ? undefined : 'Compare ton code avec la solution.'}
            >
              {passed ? 'Exercice réussi !' : 'Pas encore.'}
            </AnswerVerdict>
          </div>
          {correction.exerciseRun && <ExerciseRunResult run={correction.exerciseRun} />}
          <SourceFiles title="Solution" files={correction.solution} />
          <Markdown>{correction.explanation}</Markdown>
          <button
            ref={nextCard}
            type="button"
            onClick={() => result && onReviewed(result)}
            className={`mb-4 md:mb-0 ${CARD_ACTION} ${button({ variant: passed ? 'success' : 'primary', size: 'lg' })}`}
          >
            Carte suivante
          </button>
        </>
      )}
    </article>
  )
}
