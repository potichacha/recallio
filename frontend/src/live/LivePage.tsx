import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { useSubjects } from '../api/content'
import { ApiError } from '../api/errors'
import { LIVE_CLOSE, useLiveGameSocket, useStartLiveGame, type LiveGame } from '../api/live'
import { useProfile } from '../api/profile'
import type { RicoPose } from '../components/Rico'
import { EmptyState } from '../components/states/EmptyState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { NEW_GAME_PATH, PLAY_PATH } from '../play/codeGameSettings'
import { CodeGameView } from './CodeGameView'
import { LiveRoundView } from './LiveRound'
import { LivePodium, LiveStandings, SharePodium } from './LiveStandings'

/** Entre deux questions, les premiers seulement (et soi-même) : la correction reste lisible. */
const STANDINGS_DURING_GAME = 5

/**
 * Une partie live (ADR 0021 et 0022) : la salle d'attente, puis les questions au rythme du serveur, mises à jour en
 * direct pour tous les joueurs. Une partie de groupe garde son écran ; une partie à code (ADR 0080), rejointe par six
 * chiffres hors de tout groupe, a les siens, ceux de la refonte « trois portes ».
 */
export function LivePage() {
  const { gameId = '' } = useParams()
  // Chaque tentative remonte la connexion : un état neuf, un nouveau WebSocket. Une autre partie aussi (« rejouer »).
  const [attempt, setAttempt] = useState(0)
  return (
    <LiveConnectionView
      key={`${gameId}:${attempt}`}
      gameId={gameId}
      onReconnect={() => setAttempt((count) => count + 1)}
    />
  )
}

function LiveConnectionView({ gameId, onReconnect }: { gameId: string; onReconnect: () => void }) {
  const connection = useLiveGameSocket(gameId)

  if (connection.status === 'connecting') return <LoadingState label="Connexion à la partie…" />
  if (connection.status === 'open') return <GameView game={connection.game} />

  const { code, game } = connection
  if (code === LIVE_CLOSE.NOT_FOUND) {
    return (
      <ClosedMessage
        title="Partie introuvable"
        detail="Elle est terminée, ou tu n’y as pas de place."
        game={game}
      />
    )
  }
  if (code === LIVE_CLOSE.CONFLICT) {
    return (
      <ClosedMessage
        title="Partie complète"
        detail={connection.reason || 'Il n’y reste plus de place.'}
        game={game}
      />
    )
  }
  if (code === LIVE_CLOSE.EXPIRED) {
    return (
      <ClosedMessage
        title="La salle d’attente a fermé"
        detail="La partie n’a pas démarré à temps. Crée-en une autre : il te faudra un nouveau code."
        pose="sleeping"
        game={game}
      >
        <Link to={NEW_GAME_PATH} className={button()}>
          Créer une partie
        </Link>
      </ClosedMessage>
    )
  }
  // Une partie finie reste à l'écran : son classement ne dépend plus de la connexion.
  if (game?.status === 'FINISHED') return <GameView game={game} />
  return (
    <ClosedMessage
      title="Connexion perdue"
      detail="La partie continue sans toi : reconnecte-toi pour la reprendre où elle en est."
      pose="surprised"
      game={game}
    >
      <button type="button" onClick={onReconnect} className={button()}>
        Se reconnecter
      </button>
    </ClosedMessage>
  )
}

/** L'écran d'une partie selon sa sorte : celle d'un groupe, ou une partie à code. */
function GameView({ game }: { game: LiveGame }) {
  return game.groupId == null ? <CodeGameView game={game} /> : <GroupGameView game={game} />
}

function GroupGameView({ game }: { game: LiveGame }) {
  const profile = useProfile()
  const subjects = useSubjects()
  const subjectTitle =
    subjects.data?.find((subject) => subject.slug === game.subject)?.title ?? game.subject
  const me = profile.data?.id

  return (
    <section className="flex flex-col gap-4">
      <Link to={`/groups/${game.groupId}`} className="text-sm text-brand hover:underline">
        ← Le groupe
      </Link>
      <h1 className="text-2xl font-bold">Partie live : {subjectTitle}</h1>
      {game.status === 'LOBBY' && <Lobby game={game} me={me} />}
      {(game.status === 'QUESTION' || game.status === 'REVEAL') && game.round && (
        <LiveRoundView key={game.round.index} game={game} round={game.round} me={me} />
      )}
      {game.status === 'REVEAL' && (
        <LiveStandings
          standings={game.standings}
          me={me}
          title="Classement"
          limit={STANDINGS_DURING_GAME}
        />
      )}
      {game.status === 'FINISHED' && (
        <>
          <p role="status" className="font-medium">
            Partie terminée : merci d’avoir joué !
          </p>
          <LivePodium standings={game.standings} me={me} />
          <SharePodium standings={game.standings} me={me} />
          <LiveStandings standings={game.standings} me={me} title="Classement final" />
        </>
      )}
      {game.status !== 'FINISHED' && <Players game={game} me={me} />}
    </section>
  )
}

/**
 * Une partie qu'on ne peut pas, ou plus, suivre : Rico dit pourquoi, avec de quoi repartir. Le retour mène au groupe
 * d'une partie de groupe, à « Jouer » pour une partie à code ; aux deux quand on ne sait pas laquelle c'était.
 */
function ClosedMessage({
  title,
  detail,
  pose = 'thinking',
  game,
  children,
}: {
  title: string
  detail: string
  pose?: RicoPose
  game: LiveGame | undefined
  children?: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-2xl font-black">{title}</h1>
      <EmptyState title={detail} pose={pose}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {children}
          {game?.groupId == null && (
            <Link to={PLAY_PATH} className="py-2 font-bold text-brand-strong underline">
              Retour à Jouer
            </Link>
          )}
          {(game === undefined || game.groupId != null) && (
            <Link
              to={game?.groupId != null ? `/groups/${game.groupId}` : '/groups'}
              className="py-2 font-bold text-brand-strong underline"
            >
              {game?.groupId != null ? 'Le groupe' : 'Mes groupes'}
            </Link>
          )}
        </div>
      </EmptyState>
    </section>
  )
}

function Lobby({ game, me }: { game: LiveGame; me: string | undefined }) {
  const start = useStartLiveGame(game.id)
  if (me === undefined || me !== game.hostId) {
    return <p className="text-ink-muted">En attente du lancement par l’hôte.</p>
  }
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-ink-muted">
        Tu es l’hôte : démarre la partie quand tout le monde est là. Chaque question dure quelques
        secondes, la même pour tous.
      </p>
      <button
        type="button"
        onClick={() => start.mutate()}
        disabled={start.isPending}
        className={button()}
      >
        Démarrer la partie
      </button>
      {start.isError && (
        <p role="alert">
          {start.error instanceof ApiError ? start.error.message : 'La partie n’a pas pu démarrer.'}
        </p>
      )}
    </div>
  )
}

function Players({ game, me }: { game: LiveGame; me: string | undefined }) {
  const playing = game.status === 'QUESTION'
  return (
    <section
      aria-labelledby="players-title"
      className="flex flex-col gap-2 rounded-xl bg-surface p-4 shadow-sm"
    >
      <h2 id="players-title" className="text-lg font-semibold">
        Joueurs ({game.players.length})
      </h2>
      <ul className="flex flex-col gap-2">
        {game.players.map((player) => (
          <li
            key={player.userId}
            className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2"
          >
            {player.displayName}
            {player.userId === me && <span className="text-ink-muted">(toi)</span>}
            {player.host && (
              <span className="rounded bg-brand-soft px-1.5 py-0.5 text-xs font-medium text-brand-strong">
                Hôte
              </span>
            )}
            {playing && player.answered && (
              <span className="ml-auto text-xs font-medium text-success">A répondu</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
