import { useRef, useState, useEffect } from 'react'
import { ApiError } from '../api/errors'
import {
  useCheckLevelCheckDomain,
  type LevelCheckAnswer,
  type LevelCheckDomain,
  type LevelCheckDomainResult,
  type LevelCheckQuestion,
} from '../api/levelChecks'
import { CARD_TYPE_LABELS } from '../components/cardTypeLabels'
import { GradedQuestion } from '../components/GradedQuestion'
import { emptyDraft, isDraftComplete, type AnswerDraft } from '../components/gradedAnswers'
import { ReportButton } from '../components/ReportButton'
import { button } from '../components/ui/button'
import { eyebrow } from '../components/ui/typography'
import { VerdictPanel } from '../review/VerdictPanel'
import { notionCount } from './levelCheckRun'

/**
 * Un domaine des bases (ADR 0068, 0077) : ses questions, une ou deux, posées une à la fois. Le serveur corrige un
 * domaine entier : à sa dernière question, toutes les réponses partent ensemble, puis l'écran montre la correction de
 * chacune et le verdict du domaine dans le panneau d'une leçon. Réussi, il est sauté dans le Tour ; raté, il est à voir
 * dans le Tour. « Je ne sais pas encore » passe une question sans y répondre : elle compte fausse, sans deviner.
 *
 * @param isLast vrai si ce domaine, avec ce verdict, finit le test : le bouton mène alors au résultat
 */
export function LevelCheckDomainStep({
  subject,
  domain,
  rank,
  domainCount,
  isLast,
  onNext,
}: {
  subject: string
  domain: LevelCheckDomain
  rank: number
  domainCount: number
  isLast: (passed: boolean) => boolean
  onNext: (result: LevelCheckDomainResult) => void
}) {
  const check = useCheckLevelCheckDomain(subject)
  const [step, setStep] = useState(0)
  const [drafts, setDrafts] = useState<Record<string, AnswerDraft>>({})
  const result = check.data
  const next = useRef<HTMLButtonElement>(null)
  // Le verdict arrivé, le focus passe sur le bouton qui mène à la suite, comme en révision.
  useEffect(() => {
    if (result) next.current?.focus()
  }, [result])

  const { questions } = domain
  const question = questions[step]
  const draftOf = (asked: LevelCheckQuestion, from = drafts) =>
    from[asked.cardId] ?? emptyDraft(asked)
  const lastQuestion = step === questions.length - 1

  /** Passe à la question suivante du domaine ; à la dernière, envoie toutes ses réponses. */
  const goOn = (answers: Record<string, AnswerDraft>) => {
    setDrafts(answers)
    if (!lastQuestion) {
      setStep(step + 1)
      return
    }
    check.mutate({
      domain: domain.id,
      answers: questions.map((asked) => toAnswer(asked, draftOf(asked, answers))),
    })
  }

  // Une section, pas un formulaire : chaque question a son « Signaler une erreur », dont le formulaire ne doit pas être
  // imbriqué dans un autre (l'envoi d'un signalement remonterait jusqu'ici et validerait le domaine). Les réponses
  // vivent dans l'état, pas dans les champs : « Valider » n'a pas besoin d'un formulaire.
  return (
    <section aria-labelledby="level-check-domain" className="flex flex-1 flex-col gap-4">
      <h2 id="level-check-domain" className={`${eyebrow()} text-ink-muted`}>
        Domaine {rank} sur {domainCount} : {domain.title}
      </h2>
      {result ? (
        <>
          {questions.map((asked, index) => (
            <div key={asked.cardId} className="flex flex-col gap-1">
              <GradedQuestion
                question={asked}
                label={labelOf(asked, index, questions.length)}
                draft={draftOf(asked)}
                correction={result.corrections.find(
                  (correction) => correction.cardId === asked.cardId,
                )}
                onChange={() => undefined}
              />
              <ReportButton target={{ cardId: asked.cardId }} />
            </div>
          ))}
          <VerdictPanel
            correct={result.passed}
            title={
              result.passed
                ? `Domaine réussi : tu sautes ${notionCount(domain.beginnerNotions)}`
                : 'À voir dans le Tour'
            }
            nextRef={next}
            onNext={() => onNext(result)}
            nextLabel={isLast(result.passed) ? 'Voir le résultat' : 'Domaine suivant'}
          >
            {result.passed
              ? 'Ses notions débutantes sont sautées dans le Tour, et passent après le reste en révision.'
              : 'Rien de grave : ce domaine reste au programme, et le Tour te le fera découvrir pas à pas.'}
          </VerdictPanel>
        </>
      ) : (
        <>
          {/* La clé repart d'une question et d'un signalement neufs à chaque question. */}
          <div key={question.cardId} className="flex flex-col gap-1">
            <GradedQuestion
              question={question}
              label={labelOf(question, step, questions.length)}
              draft={draftOf(question)}
              correction={undefined}
              onChange={(draft) => setDrafts({ ...drafts, [question.cardId]: draft })}
            />
            <ReportButton target={{ cardId: question.cardId }} />
          </div>
          {check.error && (
            <p role="alert" className="text-sm font-bold text-danger-strong">
              {check.error instanceof ApiError
                ? check.error.message
                : 'Tes réponses ne sont pas parties : réessaie.'}
            </p>
          )}
          <div className="mt-auto flex flex-col gap-2 pb-4 md:mt-2 md:max-w-sm">
            <button
              type="button"
              onClick={() => goOn(drafts)}
              disabled={!isDraftComplete(question, draftOf(question)) || check.isPending}
              className={`w-full ${button({ size: 'lg' })}`}
            >
              {check.isPending ? 'Vérification…' : lastQuestion ? 'Valider' : 'Continuer'}
            </button>
            <button
              type="button"
              // La question est passée sans réponse, même si un choix était coché.
              onClick={() => goOn({ ...drafts, [question.cardId]: emptyDraft(question) })}
              disabled={check.isPending}
              className={`w-full ${button({ variant: 'secondary' })}`}
            >
              Je ne sais pas encore
            </button>
            <p className="text-center text-[0.8125rem] font-bold text-ink-muted">
              Deux questions par domaine. On s’arrête dès que ça coince, et tu sautes ce que tu sais
              déjà.
            </p>
          </div>
        </>
      )}
    </section>
  )
}

/** « Question 1 sur 2 · QCM ». */
function labelOf(question: LevelCheckQuestion, index: number, total: number): string {
  return `Question ${index + 1} sur ${total} · ${CARD_TYPE_LABELS[question.type]}`
}

/** La réponse telle que le serveur l'attend : les choix cochés, ou les trous remplis. */
function toAnswer(question: LevelCheckQuestion, draft: AnswerDraft): LevelCheckAnswer {
  return {
    cardId: question.cardId,
    answer:
      question.type === 'FILL_IN'
        ? { filledBlanks: draft.blanks }
        : { selectedChoices: draft.choices },
  }
}
