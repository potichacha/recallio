import { Lock } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import {
  checkDrillAnswer,
  DRILL_DAILY_LIMIT_REACHED,
  type DrillCorrection,
  type DrillQuestion,
} from '../api/drill'
import { ApiError } from '../api/errors'
import { ChoiceOption } from '../components/ChoiceOption'
import { choiceOutcome, toggleChoice } from '../components/choices'
import { LessonLink } from '../components/LessonLink'
import { Markdown } from '../components/Markdown'
import { ReportButton } from '../components/ReportButton'
import { Rico } from '../components/Rico'
import { button } from '../components/ui/button'
import { eyebrow } from '../components/ui/typography'
import { useFocusOnAppear } from '../components/useFocusOnAppear'
import { useShuffledChoices } from '../components/useShuffledChoices'
import { CARD_ACTION, CARD_FRAME } from '../review/cardFrame'
import { VerdictPanel } from '../review/VerdictPanel'

const isLimitReached = (error: unknown) =>
  error instanceof ApiError && error.code === DRILL_DAILY_LIMIT_REACHED

/** Un encart du verdict : ce que l'utilisateur avait formulé, ou la bonne réponse. */
const COMPARED = 'flex flex-col gap-1 rounded-xl bg-surface p-3'
const COMPARED_LABEL = 'text-xs font-black tracking-[0.05rem] text-ink-muted uppercase'

/**
 * « Formuler d'abord » (ADR 0077) : la question sans ses choix, et une zone où écrire sa réponse avec ses mots. Ce
 * texte reste dans la page : il n'est envoyé nulle part, ni noté. Les choix attendent derrière leur silhouette.
 */
function Formulate({
  choiceCount,
  formulation,
  onChange,
  onReveal,
}: {
  choiceCount: number
  formulation: string
  onChange: (formulation: string) => void
  onReveal: () => void
}) {
  const id = useId()
  const hidden = `${choiceCount} choix cachés`
  const reveal = (event: FormEvent) => {
    event.preventDefault()
    onReveal()
  }
  return (
    <form onSubmit={reveal} className="flex flex-1 flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="text-[0.9375rem] font-black">
          Ta réponse, avec tes mots
        </label>
        <textarea
          id={id}
          rows={4}
          value={formulation}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Écris-la ici, ou dis-la à voix haute."
          aria-describedby={`${id}-hint`}
          autoComplete="off"
          className="w-full resize-none rounded-xl border-2 border-line-strong bg-surface p-4 font-semibold text-ink shadow-press-soft placeholder:text-ink-muted"
        />
        <p id={`${id}-hint`} className="text-[0.8125rem] leading-[1.4] font-bold text-ink-muted">
          Personne ne la lit et elle n’est pas notée : elle sert à te faire formuler.
        </p>
      </div>
      <div role="img" aria-label={hidden} className="relative">
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: choiceCount }, (_, index) => (
            <span
              key={index}
              className="h-[3.875rem] rounded-[1.125rem] bg-surface-sunken shadow-press-soft"
            />
          ))}
        </div>
        <span className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-black whitespace-nowrap text-surface">
          <Lock weight="fill" aria-hidden className="size-[1.125rem]" />
          {hidden}
        </span>
      </div>
      <div className="mt-auto flex items-end gap-2.5 pb-4 md:mt-2 md:pb-0">
        <Rico pose="thinking" size={78} decorative />
        <button
          type="submit"
          className={`flex-1 md:min-w-56 md:flex-none ${button({ variant: 'practice', size: 'lg' })}`}
        >
          Montrer les choix
        </button>
      </div>
    </form>
  )
}

/**
 * Une question de la révision intensive (ADR 0078) : son sujet et sa notion, la question, puis ses choix, mélangés. On
 * coche, on valide, le serveur corrige, et le verdict arrive dans le panneau de la révision, avec « Revoir la leçon »
 * sous une réponse fausse. Avec « formuler d'abord », les choix n'apparaissent qu'après qu'on a formulé sa réponse, et
 * cette formulation reste affichée à côté de la bonne réponse. Rien n'est enregistré dans la répétition espacée.
 *
 * La réponse part avec un identifiant tiré une fois pour la question : renvoyée après une coupure, elle n'est pas
 * comptée deux fois dans l'usage du jour (ADR 0079).
 *
 * @param lastFree vrai quand cette réponse était la dernière gratuite du jour : la suite est le bilan
 * @param onLimit la limite du jour est atteinte : le serveur a refusé de corriger la réponse
 */
export function DrillQuestionCard({
  question,
  formulateFirst,
  lastFree,
  onCorrected,
  onNext,
  onLimit,
}: {
  question: DrillQuestion
  formulateFirst: boolean
  lastFree: boolean
  onCorrected: (correction: DrillCorrection) => void
  onNext: () => void
  onLimit: () => void
}) {
  const [requestId] = useState(() => crypto.randomUUID())
  const [formulation, setFormulation] = useState('')
  const [revealed, setRevealed] = useState(!formulateFirst)
  const [selected, setSelected] = useState<number[]>([])
  const choices = useShuffledChoices(question.cardId, question.choices)
  const check = useMutation({
    mutationFn: checkDrillAnswer,
    onSuccess: onCorrected,
    onError: (error) => {
      if (isLimitReached(error)) onLimit()
    },
  })
  const correction = check.data
  // Les choix montrés, le focus passe sur eux ; le verdict arrivé, sur le bouton qui mène à la suite.
  const shown = useFocusOnAppear<HTMLFieldSetElement>(formulateFirst && revealed)
  const next = useFocusOnAppear<HTMLButtonElement>(correction !== undefined)
  const said = formulation.trim()

  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    check.mutate({
      requestId,
      cardId: question.cardId,
      selectedChoices: [...selected].sort((a, b) => a - b),
    })
  }

  return (
    <article className={CARD_FRAME}>
      <p className={`${eyebrow()} text-info`}>
        {question.subjectTitle} · {question.notionTitle}
      </p>
      <Markdown tone="question">{question.prompt}</Markdown>
      {!revealed ? (
        <Formulate
          choiceCount={question.choices.length}
          formulation={formulation}
          onChange={setFormulation}
          onReveal={() => setRevealed(true)}
        />
      ) : (
        <form onSubmit={submit} className="flex flex-1 flex-col gap-4">
          {said && !correction && (
            <div className="flex flex-col gap-1 rounded-xl bg-surface-muted p-3">
              <p className={COMPARED_LABEL}>Ta formulation</p>
              <p className="text-[0.9375rem] font-semibold whitespace-pre-wrap">{said}</p>
            </div>
          )}
          <fieldset ref={shown} tabIndex={-1} className="flex flex-col gap-2.5 outline-none">
            <legend className="mb-2 text-sm font-bold text-ink-soft">
              {question.multipleAnswers ? 'Plusieurs réponses possibles' : 'Une seule réponse'}
            </legend>
            {choices.map(({ index, text }) => (
              <ChoiceOption
                key={index}
                text={text}
                type={question.multipleAnswers ? 'checkbox' : 'radio'}
                checked={selected.includes(index)}
                onChange={() =>
                  setSelected((current) => toggleChoice(current, index, question.multipleAnswers))
                }
                outcome={
                  correction
                    ? choiceOutcome(correction.correctChoices, index, selected.includes(index))
                    : undefined
                }
              />
            ))}
          </fieldset>
          {!correction && (
            <button
              type="submit"
              disabled={selected.length === 0 || check.isPending}
              className={`mt-auto ${CARD_ACTION} ${button({ variant: 'practice', size: 'lg' })}`}
            >
              Valider
            </button>
          )}
        </form>
      )}

      {check.isError && !isLimitReached(check.error) && (
        <div role="alert" className="flex items-center gap-3 text-sm font-bold text-danger">
          <span>
            {check.error instanceof ApiError && check.error.code !== 'unknown'
              ? check.error.message
              : 'La réponse n’a pas pu être corrigée.'}
          </span>
          <button type="button" onClick={() => submit()} className="font-extrabold underline">
            Réessayer
          </button>
        </div>
      )}

      {revealed && !correction && (
        <div className="flex justify-center pb-3 md:pb-0">
          <ReportButton target={{ cardId: question.cardId }} />
        </div>
      )}

      {correction && (
        <VerdictPanel
          correct={correction.correct}
          title={correction.correct ? 'Bien joué !' : 'Pas tout à fait'}
          detail={correction.correct ? undefined : 'Les bonnes réponses sont marquées.'}
          nextRef={next}
          onNext={onNext}
          nextLabel={lastFree ? 'Voir le bilan' : 'Question suivante'}
          links={
            <>
              <ReportButton target={{ cardId: question.cardId }} />
              {!correction.correct && (
                <LessonLink subject={correction.subjectSlug} notion={correction.notionSlug} />
              )}
            </>
          }
        >
          {said && (
            <div className="mb-3 grid gap-2 md:grid-cols-2">
              <div className={COMPARED}>
                <p className={COMPARED_LABEL}>Ta formulation</p>
                <p className="font-semibold whitespace-pre-wrap">{said}</p>
              </div>
              <div className={COMPARED}>
                <p className={COMPARED_LABEL}>
                  {correction.correctChoices.length > 1
                    ? 'Les bonnes réponses'
                    : 'La bonne réponse'}
                </p>
                {correction.correctChoices.map((index) => (
                  <Markdown key={index} tone="choice">
                    {question.choices[index] ?? ''}
                  </Markdown>
                ))}
              </div>
            </div>
          )}
          <Markdown>{correction.explanation}</Markdown>
        </VerdictPanel>
      )}
    </article>
  )
}
