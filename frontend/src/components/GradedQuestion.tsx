import { numberBlanks } from '../review/blanks'
import { AnswerVerdict } from './AnswerVerdict'
import { BlankVerdict } from './BlankVerdict'
import { ChoiceOption } from './ChoiceOption'
import { choiceOutcome, toggleChoice } from './choices'
import type { AnswerDraft, GradedCorrection, GradedQuestionData } from './gradedAnswers'
import { Markdown } from './Markdown'
import { useShuffledChoices } from './useShuffledChoices'

/** Une question à répondre, puis sa correction : le verdict de chaque choix ou de chaque trou, et l'explication. */
export function GradedQuestion({
  question,
  label,
  draft,
  correction,
  onChange,
  inlineVerdict = true,
}: {
  question: GradedQuestionData
  label: string
  draft: AnswerDraft
  correction: GradedCorrection | undefined
  onChange: (draft: AnswerDraft) => void
  /** Faux quand le verdict et l'explication sont montrés ailleurs : le panneau d'une leçon. */
  inlineVerdict?: boolean
}) {
  const choices = useShuffledChoices(question.cardId, question.choices)
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-bold text-ink-muted">{label}</legend>
      {question.type === 'FILL_IN' ? (
        <>
          <Markdown>{numberBlanks(question.prompt)}</Markdown>
          {draft.blanks.map((value, index) => (
            <label key={index} className="flex flex-col gap-1">
              <span className="text-sm font-extrabold">Trou {index + 1}</span>

              <input
                value={value}
                onChange={(event) =>
                  onChange({
                    ...draft,
                    blanks: draft.blanks.map((other, at) =>
                      at === index ? event.target.value : other,
                    ),
                  })
                }
                readOnly={correction !== undefined}
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                className="min-h-11 rounded-xl border-2 border-line-strong bg-surface px-3 py-2 font-mono text-sm"
              />
              {correction?.blanks[index] && (
                <BlankVerdict
                  correct={correction.blanks[index].correct}
                  expected={correction.blanks[index].expected}
                />
              )}
            </label>
          ))}
        </>
      ) : (
        <>
          <Markdown tone="prompt">{question.prompt}</Markdown>
          {choices.map(({ index, text }) => (
            <ChoiceOption
              key={index}
              name={question.cardId}
              text={text}
              type={question.multipleAnswers ? 'checkbox' : 'radio'}
              checked={draft.choices.includes(index)}
              onChange={() =>
                onChange({
                  ...draft,
                  choices: toggleChoice(draft.choices, index, question.multipleAnswers),
                })
              }
              outcome={
                correction
                  ? choiceOutcome(correction.correctChoices, index, draft.choices.includes(index))
                  : undefined
              }
            />
          ))}
        </>
      )}
      {correction && inlineVerdict && (
        <div
          className={`flex flex-col gap-2 rounded-xl border-2 p-3 text-sm ${correction.correct ? 'border-success-line bg-success-soft' : 'border-danger-line bg-danger-soft'}`}
        >
          <AnswerVerdict correct={correction.correct} announce={false}>
            {correction.correct ? 'Juste !' : 'Pas tout à fait.'}
          </AnswerVerdict>
          <Markdown>{correction.explanation}</Markdown>
        </div>
      )}
    </fieldset>
  )
}
