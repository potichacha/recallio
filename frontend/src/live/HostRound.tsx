import { CheckCircle } from '@phosphor-icons/react'
import type { LiveGame, LiveRound } from '../api/live'
import { Markdown } from '../components/Markdown'
import { eyebrow, heading } from '../components/ui/typography'
import { letterOf, liveChoices, tileOf } from './liveChoices'
import { LiveStage, NextCountdown, StageHeader, StandingRows, TimerRing } from './liveParts'
import { playersOutOf } from './liveText'
import { GuestMark, PlayerAvatar } from './PlayerAvatar'
import { SkipToAnswer } from './PlayerRound'

const SECOND = 1000
/** Le classement de l'écran de l'hôte : les premiers, lisibles de loin. */
const STANDINGS_SHOWN = 8

/**
 * L'écran de l'hôte qui présente (planche `HoteBureau`, ADR 0080) : la question en grand, sans choix à cocher, le
 * chrono, qui a répondu, et « Passer à la réponse » ; puis, à la correction, la répartition des réponses et le
 * classement. La question suivante vient seule : le serveur fait avancer la partie. Pensé pour un grand écran, il
 * s'empile sur un téléphone. Le code n'y est pas : il ne vaut plus une fois la partie partie.
 */
export function HostRound({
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
  const reveal = round.reveal
  const topic = [round.subject ? subjectTitle(round.subject) : undefined, round.topic]
    .filter(Boolean)
    .join(' · ')
  const most = Math.max(1, ...(reveal?.choiceCounts ?? []))

  return (
    <LiveStage>
      <StageHeader index={round.index} total={round.total} corrected={reveal != null} />
      <div className="flex flex-1 flex-col gap-6 lg:flex-row lg:gap-7">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <section
            data-stage="paper"
            className="flex flex-1 flex-col justify-center gap-3 rounded-[2rem] bg-surface p-6 text-ink shadow-live-question lg:p-9"
          >
            {topic && <p className={`text-brand-strong ${eyebrow()}`}>{topic}</p>}
            <div className="lg:[&_p]:text-[2.25rem] lg:[&_p]:leading-[1.15]">
              <Markdown tone="question">{round.prompt}</Markdown>
            </div>
          </section>
          <ul aria-label="Les réponses" className="grid gap-4 sm:grid-cols-2">
            {choices.map(({ index, text }, position) => {
              const right = reveal?.correctChoices.includes(index) === true
              const count = reveal?.choiceCounts[index] ?? 0
              return (
                <li
                  key={index}
                  data-stage="paper"
                  className={`flex min-h-24 flex-col justify-center gap-2 rounded-[1.75rem] px-5 py-4 text-ink lg:min-h-32 ${tileOf(position).tile} ${right ? 'outline-4 outline-offset-2 outline-sun' : ''}`}
                >
                  <div className="flex items-center gap-4">
                    <span
                      aria-hidden="true"
                      className={`flex size-11 shrink-0 items-center justify-center rounded-[0.875rem] bg-on-live text-xl font-black lg:size-14 lg:text-[1.625rem] ${tileOf(position).letter}`}
                    >
                      {letterOf(position)}
                    </span>
                    <span className="sr-only">Réponse {letterOf(position)} :</span>
                    <span className="min-w-0 flex-1 font-black [&_p]:text-xl lg:[&_p]:text-[1.625rem] lg:[&_p]:leading-tight">
                      <Markdown tone="choice">{text}</Markdown>
                    </span>
                  </div>
                  {reveal && (
                    <div className="flex items-center gap-3">
                      {right && (
                        <span className="flex shrink-0 items-center gap-1 text-sm font-black">
                          <CheckCircle weight="fill" aria-hidden className="size-7" />
                          Bonne réponse
                        </span>
                      )}
                      <span aria-hidden="true" className="h-3 flex-1 rounded-full bg-white/60">
                        <span
                          className="block h-3 origin-left rounded-full bg-on-live motion-safe:animate-fill"
                          style={{ width: `${(count / most) * 100}%` }}
                        />
                      </span>
                      <span className="font-mono text-lg font-medium">
                        {count}
                        <span className="sr-only"> joueur{count > 1 ? 's' : ''}</span>
                      </span>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>

        <aside className="flex flex-col gap-5 lg:w-80 lg:shrink-0">
          {reveal ? (
            <>
              <p role="status" className="text-center text-lg font-black text-sun">
                {playersOutOf(reveal.correctCount, game.players.length)}{' '}
                {reveal.correctCount > 1 ? 'ont' : 'a'} trouvé.
              </p>
              <StandingRows standings={game.standings} me={me} limit={STANDINGS_SHOWN} />
              <NextCountdown
                key={`reveal-${round.index}`}
                remainingMs={round.remainingMs}
                last={round.index + 1 === round.total}
              />
            </>
          ) : (
            <>
              <div className="self-center">
                <TimerRing
                  key={`question-${round.index}`}
                  remainingMs={round.remainingMs}
                  totalMs={questionSeconds * SECOND}
                  size="lg"
                />
              </div>
              <section
                aria-labelledby="host-players-title"
                className="flex flex-col rounded-[1.75rem] bg-surface px-5 py-4.5"
              >
                <div className="mb-1.5 flex items-baseline gap-2">
                  <h2 id="host-players-title" className={`flex-1 ${heading({ size: 'md' })}`}>
                    Les joueurs
                  </h2>
                  <p role="status" className="text-[0.9375rem] font-black text-sun">
                    {round.answeredCount} sur {game.players.length}{' '}
                    {round.answeredCount > 1 ? 'ont' : 'a'} répondu
                  </p>
                </div>
                <ul>
                  {game.players.map((player) => (
                    <li
                      key={player.userId}
                      className="flex items-center gap-3 py-2 text-[1.0625rem] font-extrabold"
                    >
                      <PlayerAvatar name={player.displayName} color={player.color} />
                      <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
                        <span className="truncate">{player.displayName}</span>
                        <GuestMark guest={player.guest} />
                      </span>
                      {player.answered ? (
                        <>
                          <CheckCircle weight="fill" aria-hidden className="size-6 text-success" />
                          <span className="sr-only">a répondu</span>
                        </>
                      ) : (
                        <span className="text-sm font-bold text-ink-muted">réfléchit…</span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
              <div className="mt-auto flex flex-col gap-2">
                <SkipToAnswer gameId={game.id} />
              </div>
            </>
          )}
        </aside>
      </div>
    </LiveStage>
  )
}
