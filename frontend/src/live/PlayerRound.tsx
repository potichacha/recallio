import { Check, CheckCircle, XCircle } from '@phosphor-icons/react'
import { useState } from 'react'
import { ApiError } from '../api/errors'
import {
  useAnswerLiveQuestion,
  useRevealLiveQuestion,
  type LiveGame,
  type LiveRound,
  type LiveStanding,
} from '../api/live'
import { Celebration } from '../components/Celebration'
import { toggleChoice, type DisplayedChoice } from '../components/choices'
import { Markdown } from '../components/Markdown'
import { button } from '../components/ui/button'
import { eyebrow } from '../components/ui/typography'
import { letterOf, liveChoices, tileOf } from './liveChoices'
import { LiveStage, NextCountdown, StageHeader, StandingRows, TimerRing } from './liveParts'
import { ofName, playersOutOf, points, rankLabel } from './liveText'
import { PlayerAvatar } from './PlayerAvatar'

const SECOND = 1000
/** Entre deux questions, les premiers seulement (et soi-même) : le classement tient sur l'écran. */
const STANDINGS_SHOWN = 5
/** Sous la question, les pastilles des premiers à avoir répondu. */
const ANSWERED_SHOWN = 4
const UNAUTHORIZED = 401

/** Pourquoi la réponse n'est pas partie. Un 401 ne vient qu'à un invité dont la place n'existe plus (ADR 0082). */
function answerProblem(error: unknown): string {
  if (!(error instanceof ApiError)) return 'La réponse n’a pas pu être envoyée. Réessaie.'
  return error.status === UNAUTHORIZED
    ? 'Ta place dans cette partie n’existe plus : ta réponse n’a pas été comptée.'
    : error.message
}

/**
 * La question d'une partie à code sur l'écran d'un joueur (ADR 0077, 0080), de son chrono à sa correction. Le
 * composant vit le temps d'une question (une `key` par question) : ce qu'on a coché survit au passage à la correction.
 *
 * @param subjectTitle le titre d'un sujet d'après son slug, pour la ligne au-dessus de la question
 * @param questionSeconds la durée d'une question, pour la part de l'anneau qui reste
 */
export function PlayerRound({
  game,
  round,
  me,
  subjectTitle,
  questionSeconds,
}: {
  game: LiveGame
  round: LiveRound
  me: string | undefined
  subjectTitle: (slug: string) => string
  questionSeconds: number
}) {
  const choices = liveChoices(game.id, round.index, round.choices)
  const mine = game.standings.find((standing) => standing.userId === me)
  const [selected, setSelected] = useState<number[]>([])
  const answer = useAnswerLiveQuestion(game.id)
  const last = round.index + 1 === round.total
  const topic = [round.subject ? subjectTitle(round.subject) : undefined, round.topic]
    .filter(Boolean)
    .join(' · ')

  if (round.reveal) {
    return (
      <LiveStage>
        <StageHeader index={round.index} total={round.total} corrected />
        <Verdict game={game} round={round} mine={mine} choices={choices} />
        <StandingRows standings={game.standings} me={me} limit={STANDINGS_SHOWN} />
        <NextCountdown key={`reveal-${round.index}`} remainingMs={round.remainingMs} last={last} />
      </LiveStage>
    )
  }

  // Après une reconnexion, ce qu'on avait coché est perdu, mais le serveur sait que l'on a répondu.
  const player = game.players.find((candidate) => candidate.userId === me)
  const answered = answer.isSuccess || player?.answered === true
  const locked = answered || answer.isPending
  const send = (selectedChoices: number[]) =>
    answer.mutate({
      question: round.index,
      selectedChoices: [...selectedChoices].sort((a, b) => a - b),
    })
  const pick = (index: number) => {
    const next = toggleChoice(selected, index, round.multipleAnswers)
    setSelected(next)
    // Une seule réponse possible : la toucher, c'est répondre, comme sur la planche.
    if (!round.multipleAnswers) send(next)
  }
  const answeredPlayers = game.players.filter((candidate) => candidate.answered)

  return (
    <LiveStage>
      <StageHeader index={round.index} total={round.total} corrected={false} />
      <div className="flex items-center gap-4">
        <TimerRing
          key={`question-${round.index}`}
          remainingMs={round.remainingMs}
          totalMs={questionSeconds * SECOND}
        />
        <Score standings={game.standings} mine={mine} />
      </div>

      <section
        data-stage="paper"
        className="rounded-3xl bg-surface p-5 text-ink shadow-live-question"
      >
        {topic && <p className={`mb-2 text-brand-strong ${eyebrow()}`}>{topic}</p>}
        <Markdown tone="question">{round.prompt}</Markdown>
      </section>

      <fieldset>
        <legend className={round.multipleAnswers ? 'mb-2 text-sm font-extrabold' : 'sr-only'}>
          {round.multipleAnswers ? 'Plusieurs réponses possibles' : 'Choisis une réponse'}
        </legend>
        <div className="grid grid-cols-2 gap-3">
          {choices.map(({ index, text }, position) => {
            const on = selected.includes(index)
            return (
              <button
                key={index}
                type="button"
                data-stage="paper"
                aria-pressed={on}
                disabled={locked}
                onClick={() => pick(index)}
                className={`relative flex min-h-28 flex-col gap-2.5 rounded-[1.375rem] p-3.5 text-left text-[1.0625rem] leading-tight font-black text-ink motion-safe:transition-transform motion-safe:duration-75 motion-safe:active:translate-y-1 ${tileOf(position).tile} ${locked && !on ? 'opacity-60' : ''}`}
              >
                <span
                  aria-hidden="true"
                  className={`flex size-[2.125rem] items-center justify-center rounded-[0.6875rem] bg-on-live ${tileOf(position).letter}`}
                >
                  {letterOf(position)}
                </span>
                <span className="sr-only">Réponse {letterOf(position)} :</span>
                <Markdown tone="choice">{text}</Markdown>
                {on && (
                  <span
                    aria-hidden="true"
                    className="absolute top-3 right-3 flex size-7 items-center justify-center rounded-full bg-on-live text-white"
                  >
                    <Check weight="bold" className="size-4" />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </fieldset>

      {round.multipleAnswers && !answered && (
        <button
          type="button"
          disabled={selected.length === 0 || answer.isPending}
          onClick={() => send(selected)}
          className={`w-full ${button({ variant: 'sun', size: 'lg' })}`}
        >
          Valider
        </button>
      )}
      {answer.isError && (
        <p role="alert" className="font-bold text-danger-strong">
          {answerProblem(answer.error)}
        </p>
      )}

      <div className="mt-auto flex flex-col gap-3">
        <div className="flex items-center gap-3 rounded-[1.25rem] bg-surface px-4 py-3">
          {answeredPlayers.length > 0 && (
            <span className="flex">
              {answeredPlayers.slice(0, ANSWERED_SHOWN).map((candidate, position) => (
                <PlayerAvatar
                  key={candidate.userId}
                  name={candidate.displayName}
                  color={candidate.color}
                  size="sm"
                  className={`border-[3px] border-surface ${position > 0 ? '-ml-2' : ''}`}
                />
              ))}
            </span>
          )}
          <p role="status" className="text-sm font-extrabold text-ink-soft">
            {answered && 'Réponse envoyée. '}
            {playersOutOf(round.answeredCount, game.players.length)}{' '}
            {round.answeredCount > 1 ? 'ont' : 'a'} répondu.
            {!answered && ' Plus tu es rapide, plus tu marques.'}
          </p>
        </div>
        {me !== undefined && me === game.hostId && <SkipToAnswer gameId={game.id} />}
      </div>
    </LiveStage>
  )
}

/** Le score du joueur, sa place et l'écart avec celui qui le précède : ce que disait la dernière correction. */
function Score({ standings, mine }: { standings: LiveStanding[]; mine: LiveStanding | undefined }) {
  const position = mine ? standings.indexOf(mine) : -1
  const ahead = position > 0 ? standings[position - 1] : undefined
  const gap = mine && ahead ? ahead.score - mine.score : 0
  const place = () => {
    if (!mine) return 'La partie commence'
    if (!ahead || gap === 0) {
      return `${rankLabel(mine.rank)}${mine.rank === 1 ? ' · en tête' : ''}`
    }
    return `${rankLabel(mine.rank)} · à ${points(gap)} point${gap > 1 ? 's' : ''} ${ofName(ahead.displayName)}`
  }
  return (
    <div className="min-w-0 flex-1">
      <p className={`text-ink-muted ${eyebrow()}`}>Ton score</p>
      <p className="text-[2.125rem] leading-[1.1] font-black tracking-tight">
        {points(mine?.score ?? 0)}
      </p>
      <p className="mt-0.5 text-sm font-extrabold text-sun">{place()}</p>
    </div>
  )
}

/** L'hôte passe à la réponse sans attendre la fin du chrono (ADR 0080) : qui n'a pas répondu ne marque rien. */
export function SkipToAnswer({ gameId }: { gameId: string }) {
  const reveal = useRevealLiveQuestion(gameId)
  return (
    <>
      <button
        type="button"
        disabled={reveal.isPending}
        onClick={() => reveal.mutate()}
        className="min-h-13 rounded-[1.125rem] border-2 border-line-strong px-4 font-black text-ink hover:bg-surface-muted disabled:opacity-50"
      >
        Passer à la réponse
      </button>
      {reveal.isError && (
        <p role="alert" className="font-bold text-danger-strong">
          {reveal.error instanceof ApiError
            ? reveal.error.message
            : 'La réponse n’a pas pu être montrée. Réessaie.'}
        </p>
      )}
    </>
  )
}

/**
 * Après chaque réponse (planche `LiveVerdict`) : juste ou faux, les points gagnés et leur détail, la bonne réponse et
 * combien l'ont trouvée. Tout se lit sur la ligne du joueur au classement (ADR 0080) : un seul état pour tous.
 */
function Verdict({
  game,
  round,
  mine,
  choices,
}: {
  game: LiveGame
  round: LiveRound
  mine: LiveStanding | undefined
  choices: DisplayedChoice[]
}) {
  const reveal = round.reveal
  if (!reveal) return null
  const gained = mine?.lastPoints ?? 0
  const right = gained > 0
  const unanswered = mine?.lastAnswerMs == null
  const speed = mine?.lastSpeedPoints ?? 0
  const seconds = Math.max(1, Math.round((mine?.lastAnswerMs ?? 0) / SECOND))
  const title = () => {
    if (right) return 'Bonne réponse'
    return unanswered ? 'Pas de réponse' : 'Mauvaise réponse'
  }
  const Icon = right ? CheckCircle : XCircle
  return (
    <>
      {mine && (
        <section role="status" className="relative flex flex-col items-center gap-1 text-center">
          {right && <Celebration />}
          <Icon
            weight="fill"
            aria-hidden
            className={`size-[4.5rem] motion-safe:animate-pop ${right ? 'text-success' : 'text-danger'}`}
          />
          <p
            className={`mt-1 ${eyebrow()} ${right ? 'text-success-strong' : 'text-danger-strong'}`}
          >
            {title()}
          </p>
          <p className="text-[4.5rem] leading-none font-black tracking-[-0.15rem] text-sun">
            + {points(gained)}
          </p>
          <p className="mt-1 min-h-6 text-[0.9375rem] font-extrabold text-ink-soft">
            {right
              ? `${points(gained - speed)} pour la réponse · ${points(speed)} pour tes ${seconds} seconde${seconds > 1 ? 's' : ''}`
              : 'Aucun point sur cette question.'}
          </p>
        </section>
      )}
      <ul aria-label="La bonne réponse" className="flex flex-col gap-2">
        {choices.map(({ index, text }, position) =>
          reveal.correctChoices.includes(index) ? (
            <li
              key={index}
              data-stage="paper"
              className={`flex items-center gap-3 rounded-[1.25rem] px-3.5 py-3 text-ink ${tileOf(position).bar}`}
            >
              <span
                aria-hidden="true"
                className={`flex size-[2.125rem] shrink-0 items-center justify-center rounded-[0.6875rem] bg-on-live font-black ${tileOf(position).letter}`}
              >
                {letterOf(position)}
              </span>
              <span className="sr-only">Réponse {letterOf(position)} :</span>
              <span className="min-w-0 flex-1 text-[1.0625rem] font-black">
                <Markdown tone="choice">{text}</Markdown>
              </span>
            </li>
          ) : null,
        )}
      </ul>
      <p className="-mt-2 text-center text-sm font-extrabold text-ink-soft">
        {playersOutOf(reveal.correctCount, game.players.length)}{' '}
        {reveal.correctCount > 1 ? 'ont' : 'a'} trouvé.
      </p>
    </>
  )
}
