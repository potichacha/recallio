import { Export } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError } from '../api/errors'
import { useRematchCodeGame, type LiveGame, type LiveStanding } from '../api/live'
import { useSession } from '../auth/session'
import { Celebration } from '../components/Celebration'
import { Rico } from '../components/Rico'
import { ShareButton } from '../components/ShareButton'
import { button } from '../components/ui/button'
import { eyebrow } from '../components/ui/typography'
import { gamePath, JOIN_GAME_PATH, PLAY_PATH } from '../play/codeGameSettings'
import { gameShareCard } from './gameShareCard'
import { points, rankLabel } from './liveText'
import { GuestMark, PlayerAvatar } from './PlayerAvatar'

const SECOND = 1000
const PODIUM_SIZE = 3

/** Les marches du podium, du premier au troisième : sa colonne (le premier au milieu), sa hauteur, sa couleur. */
const STEPS = [
  { column: 'col-start-2', step: 'h-[9.375rem] bg-sun', rank: 'text-[2.375rem]' },
  { column: 'col-start-1', step: 'h-[6.875rem] bg-white', rank: 'text-3xl' },
  { column: 'col-start-3', step: 'h-20 bg-on-hero-muted', rank: 'text-[1.625rem]' },
]

/** La couronne du premier, décorative : sa marche et son chiffre disent déjà sa place. */
function Crown() {
  return (
    <svg aria-hidden="true" viewBox="0 0 30 22" className="h-[1.375rem] w-[1.875rem]">
      <path
        d="M3 20L1 5l8 6 6-10 6 10 8-6-2 15z"
        strokeWidth="2"
        strokeLinejoin="round"
        className="fill-sun stroke-on-sun"
      />
    </svg>
  )
}

/** Les secondes par réponse d'un joueur, arrondies ; rien s'il n'a répondu à aucune question. */
const secondsPerAnswer = (standing: LiveStanding) =>
  standing.averageAnswerMs == null
    ? undefined
    : Math.max(1, Math.round(standing.averageAnswerMs / SECOND))

/**
 * La fin d'une partie à code (planches `Classement` et `Partage`, ADR 0080) : la place du joueur, le podium, le reste
 * du classement, l'image à partager, et « Rejouer avec les mêmes joueurs » pour l'hôte. Quand l'hôte rejoue, les
 * joueurs encore là suivent vers la nouvelle salle d'attente, où chacun a déjà sa place.
 *
 * Un invité (ADR 0082) voit le même classement et partage la même image. La partie suivante ne le reprend pas : son
 * jeton n'y vaut rien, et il la rejoint par son nouveau code. Son score n'est rattaché à aucun compte : l'écran
 * l'invite à en créer un pour la prochaine fois, sans rien promettre de cette partie.
 *
 * @param guest vrai si le joueur n'a pas de compte
 * @param celebrate vrai si le classement vient d'arriver sous les yeux du joueur : des confettis, une fois
 */
export function CodeGameResults({
  game,
  me,
  guest = false,
  subjects,
  celebrate,
}: {
  game: LiveGame
  me: string | undefined
  guest?: boolean
  /** Les sujets de la partie, en une phrase (« Java et Go ») ; vide tant que le catalogue charge. */
  subjects: string
  celebrate: boolean
}) {
  const navigate = useNavigate()
  const session = useSession()
  const rematch = useRematchCodeGame(game.id)
  // Une partie déjà relancée à l'ouverture de l'écran : un lien y mène. Relancée sous ses yeux, on suit.
  const [alreadyReplayed] = useState(game.rematchGameId ?? undefined)
  const next = game.rematchGameId ?? undefined
  useEffect(() => {
    if (!guest && next !== undefined && next !== alreadyReplayed) void navigate(gamePath(next))
  }, [guest, next, alreadyReplayed, navigate])

  const standings = game.standings
  const mine = standings.find((standing) => standing.userId === me)
  const total = game.round?.total ?? 0
  const podium = standings.slice(0, PODIUM_SIZE)
  const others = standings.slice(PODIUM_SIZE)
  const isHost = me !== undefined && me === game.hostId

  const title = () => {
    if (mine) return `Tu finis ${rankLabel(mine.rank)} !`
    return standings.length > 0 ? `${standings[0].displayName} l’emporte !` : 'Merci d’avoir joué !'
  }
  const summary = () => {
    if (!mine) return subjects
    const seconds = secondsPerAnswer(mine)
    const right = `${mine.correctCount} juste${mine.correctCount > 1 ? 's' : ''} sur ${total}`
    return seconds === undefined ? right : `${right} · ${seconds} s par réponse`
  }

  return (
    <section className="relative -mx-4 -mt-4 flex min-h-dvh flex-col gap-4 overflow-x-clip bg-hero px-5 pt-5 pb-6 text-on-hero md:mx-0 md:mt-0 md:min-h-0 md:rounded-3xl md:p-7">
      <div className="relative flex items-center gap-3.5">
        {celebrate && <Celebration />}
        <span className="flex size-28 shrink-0 items-center justify-center rounded-full bg-white">
          <Rico pose="trophy" size={92} decorative />
        </span>
        <div className="min-w-0">
          <p className={`text-on-hero-muted ${eyebrow()}`}>Partie terminée</p>
          <h1 className="mt-1 text-4xl leading-[1.05] font-black tracking-tight">{title()}</h1>
          <p className="mt-1.5 text-sm font-extrabold text-on-hero-muted">{summary()}</p>
        </div>
      </div>

      <ol aria-label="Podium" className="mt-1.5 grid grid-cols-3 items-end gap-2.5">
        {podium.map((standing, position) => {
          const { column, step, rank } = STEPS[position]
          const isMine = standing.userId === me
          return (
            <li
              key={standing.userId}
              className={`row-start-1 flex min-w-0 flex-col items-center gap-1.5 ${column}`}
            >
              {position === 0 && <Crown />}
              <PlayerAvatar
                name={standing.displayName}
                color={standing.color}
                size={position === 0 ? 'xl' : 'lg'}
                className={isMine ? 'border-[3px] border-sun' : ''}
              />
              <span className="max-w-full truncate text-[0.9375rem] font-black">
                {isMine ? 'Toi' : standing.displayName}
              </span>
              <GuestMark guest={standing.guest && !isMine} className="-mt-1.5 text-on-hero-muted" />
              <div
                className={`flex w-full flex-col items-center justify-center rounded-t-[1.125rem] text-on-sun ${step}`}
              >
                <span className={`leading-none font-black ${rank}`}>
                  <span className="sr-only">Place </span>
                  {standing.rank}
                </span>
                <span className="font-mono text-sm">{points(standing.score)}</span>
              </div>
            </li>
          )
        })}
      </ol>

      {others.length > 0 && (
        <ol aria-label="Suite du classement" className="-mt-4 flex flex-col gap-1.5">
          {others.map((standing) => (
            <li
              key={standing.userId}
              className="flex items-center gap-3 rounded-[1.125rem] bg-hero-press px-4 py-2.5"
            >
              <span className="w-5 font-black">{standing.rank}</span>
              <PlayerAvatar name={standing.displayName} color={standing.color} />
              <span className="flex min-w-0 flex-1 items-baseline gap-1.5 font-extrabold">
                <span className="truncate">
                  {standing.userId === me ? 'Toi' : standing.displayName}
                </span>
                <GuestMark
                  guest={standing.guest && standing.userId !== me}
                  className="text-on-hero-muted"
                />
              </span>
              <span className="font-mono text-[0.9375rem]">{points(standing.score)}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-auto flex flex-col gap-3.5 pt-2 md:max-w-sm">
        {mine && (
          <ShareButton
            label="Partager le classement"
            variant="sun"
            size="lg"
            block
            icon={<Export weight="bold" aria-hidden className="size-5" />}
            card={gameShareCard({
              subjects,
              rank: rankLabel(mine.rank),
              playerCount: standings.length,
              score: points(mine.score),
              correct: mine.correctCount,
              total,
              secondsPerAnswer: secondsPerAnswer(mine),
              url: window.location.origin,
            })}
          />
        )}
        {isHost && next === undefined && (
          <button
            type="button"
            disabled={rematch.isPending}
            onClick={() =>
              rematch.mutate(undefined, { onSuccess: (game) => void navigate(gamePath(game.id)) })
            }
            className={button({ variant: 'onHero', size: 'lg' })}
          >
            Rejouer avec les mêmes joueurs
          </button>
        )}
        {!guest && next !== undefined && (
          <Link to={gamePath(next)} className={button({ variant: 'onHero', size: 'lg' })}>
            Rejoindre la nouvelle partie
          </Link>
        )}
        {!guest && !isHost && next === undefined && (
          <p className="text-center text-sm font-bold text-on-hero-muted">
            Si l’hôte relance une partie, tu la suivras : ta place y est gardée.
          </p>
        )}
        {guest && (
          <>
            {/* Toujours là : un lecteur d'écran annonce la nouvelle partie quand l'hôte la relance. */}
            <p role="status" className="text-center text-sm font-bold text-on-hero-muted">
              {next === undefined
                ? 'Si l’hôte relance une partie, demande-lui son nouveau code pour la rejoindre.'
                : 'L’hôte a relancé une partie. Demande-lui son nouveau code pour la rejoindre.'}
            </p>
            {next !== undefined && (
              <Link to={JOIN_GAME_PATH} className={button({ variant: 'onHero', size: 'lg' })}>
                Rejoindre avec un code
              </Link>
            )}
            <div className="flex flex-col gap-2 rounded-[1.125rem] bg-hero-press px-4 py-3.5">
              <p className="text-sm leading-[1.4] font-bold">
                Tu as joué en invité : ton score de cette partie n’est rattaché à aucun compte. Crée
                le tien pour garder tes scores la prochaine fois.
              </p>
              <button
                type="button"
                onClick={() => session.login(PLAY_PATH)}
                className="self-start py-1 text-[0.9375rem] font-black underline focus-visible:outline-on-hero"
              >
                Créer un compte
              </button>
            </div>
          </>
        )}
        {rematch.isError && (
          <p role="alert" className="text-center font-bold">
            {rematch.error instanceof ApiError
              ? rematch.error.message
              : 'La nouvelle partie n’a pas pu être ouverte. Réessaie.'}
          </p>
        )}
        <Link
          to={PLAY_PATH}
          className="self-center py-2 text-[0.9375rem] font-black underline focus-visible:outline-on-hero"
        >
          Retour à Jouer
        </Link>
      </div>
    </section>
  )
}
