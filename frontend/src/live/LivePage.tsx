import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useSubjects } from '../api/content'
import { ApiError } from '../api/errors'
import { forgetGuestSeat, guestSeatOf } from '../api/guestSeat'
import {
  LIVE_CLOSE,
  useGuestSeatCheck,
  useLiveGameSocket,
  useStartLiveGame,
  type LiveGame,
} from '../api/live'
import { useProfile } from '../api/profile'
import { useSession } from '../auth/session'
import type { RicoPose } from '../components/Rico'
import { EmptyState } from '../components/states/EmptyState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { JOIN_GAME_PATH, NEW_GAME_PATH, PLAY_PATH } from '../play/codeGameSettings'
import { CodeGameView } from './CodeGameView'
import type { Viewer } from './viewer'
import { LiveRoundView } from './LiveRound'
import { LivePodium, LiveStandings, SharePodium } from './LiveStandings'
import { heading } from '../components/ui/typography'
import { PageHeader } from '../components/ui/PageHeader'

/** Entre deux questions, les premiers seulement (et soi-même) : la correction reste lisible. */
const STANDINGS_DURING_GAME = 5

/**
 * Une partie live (ADR 0021 et 0022) : la salle d'attente, puis les questions au rythme du serveur, mises à jour en
 * direct pour tous les joueurs. Une partie de groupe garde son écran ; une partie à code (ADR 0080), rejointe par six
 * chiffres hors de tout groupe, a les siens, ceux de la refonte « trois portes ».
 */
export function LivePage() {
  const { gameId = '' } = useParams()
  // Une autre partie (« rejouer ») repart d'un état neuf : sa place, sa connexion.
  return <LiveGate key={gameId} gameId={gameId} />
}

/**
 * Qui regarde la partie (ADR 0082) : un compte, ou l'invité qui y a pris une place dans cet onglet. Sans l'un ni
 * l'autre, rien n'est demandé au serveur : l'écran propose de rejoindre par un code, ou de se connecter.
 */
function LiveGate({ gameId }: { gameId: string }) {
  const session = useSession()
  const authenticated = session.status === 'authenticated'
  const profile = useProfile(authenticated)
  // Lue une fois : l'écran garde la ligne de l'invité quand la partie finie efface son jeton.
  const [guestPlayerId] = useState(() => guestSeatOf(gameId)?.playerId)
  // Chaque tentative remonte la connexion : un état neuf, un nouveau WebSocket.
  const [attempt, setAttempt] = useState(0)

  if (session.status === 'loading') return <LoadingState label="Connexion à la partie…" />
  if (!authenticated && guestPlayerId === undefined) return <NoSeat />

  const viewer: Viewer = authenticated
    ? { id: profile.data?.id, guest: false, pending: profile.isPending }
    : { id: guestPlayerId, guest: true, pending: false }
  return (
    <LiveConnectionView
      key={attempt}
      gameId={gameId}
      viewer={viewer}
      onReconnect={() => setAttempt((count) => count + 1)}
    />
  )
}

/** Un visiteur qui ouvre l'adresse d'une partie sans y avoir de place : deux façons d'y entrer. */
function NoSeat() {
  const session = useSession()
  const location = useLocation()
  return (
    <section className="flex flex-col gap-3">
      <PageHeader title="Une partie se joue ici" eyebrow="Jouer" />
      <EmptyState
        title="Pour y entrer, il te faut son code à six chiffres."
        text="Demande-le à la personne qui l’a créée. Si tu y jouais avec ton compte, connecte-toi pour retrouver ta place."
        pose="pointing"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link to={JOIN_GAME_PATH} className={button()}>
            Rejoindre avec un code
          </Link>
          <button
            type="button"
            onClick={() => session.login(location.pathname)}
            className="py-2 font-bold text-brand-strong underline"
          >
            Me connecter
          </button>
        </div>
      </EmptyState>
    </section>
  )
}

function LiveConnectionView({
  gameId,
  viewer,
  onReconnect,
}: {
  gameId: string
  viewer: Viewer
  onReconnect: () => void
}) {
  const connection = useLiveGameSocket(gameId)
  const game = connection.status === 'connecting' ? undefined : connection.game
  const code = connection.status === 'closed' ? connection.code : undefined
  // Le jeton d'un invité ne sert plus : la partie est finie, ou n'existe plus pour lui (ADR 0082).
  const over =
    game?.status === 'FINISHED' || code === LIVE_CLOSE.NOT_FOUND || code === LIVE_CLOSE.EXPIRED
  useEffect(() => {
    if (viewer.guest && over) forgetGuestSeat(gameId)
  }, [viewer.guest, over, gameId])

  if (connection.status === 'connecting') return <LoadingState label="Connexion à la partie…" />
  if (connection.status === 'open') return <GameView game={connection.game} viewer={viewer} />

  if (code === LIVE_CLOSE.NOT_FOUND) {
    return (
      <ClosedMessage
        title="Partie introuvable"
        detail={
          viewer.guest
            ? 'Elle est terminée, ou ta place n’y est plus.'
            : 'Elle est terminée, ou tu n’y as pas de place.'
        }
        game={game}
        guest={viewer.guest}
      />
    )
  }
  if (code === LIVE_CLOSE.CONFLICT) {
    return (
      <ClosedMessage
        title="Partie complète"
        detail={connection.reason || 'Il n’y reste plus de place.'}
        game={game}
        guest={viewer.guest}
      />
    )
  }
  if (code === LIVE_CLOSE.EXPIRED) {
    return viewer.guest ? (
      <ClosedMessage
        title="La salle d’attente a fermé"
        detail="La partie n’a pas démarré : elle a attendu trop longtemps, ou la personne qui l’a créée est partie."
        pose="sleeping"
        game={game}
        guest
      />
    ) : (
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
  if (game?.status === 'FINISHED') return <GameView game={game} viewer={viewer} />
  if (viewer.guest)
    return <GuestConnectionLost gameId={gameId} game={game} onReconnect={onReconnect} />
  return <ConnectionLost game={game} onReconnect={onReconnect} />
}

function ConnectionLost({
  game,
  guest = false,
  onReconnect,
}: {
  game: LiveGame | undefined
  guest?: boolean
  onReconnect: () => void
}) {
  return (
    <ClosedMessage
      title="Connexion perdue"
      detail="La partie continue sans toi : reconnecte-toi pour la reprendre où elle en est."
      pose="surprised"
      game={game}
      guest={guest}
      reconnecting
    >
      <button type="button" onClick={onReconnect} className={button()}>
        Se reconnecter
      </button>
    </ClosedMessage>
  )
}

const GONE = [401, 404]

/**
 * La connexion d'un invité s'est fermée sans dire pourquoi : un WebSocket refusé ressemble à un réseau qui tombe. Le
 * serveur dit si sa place existe encore (ADR 0082) ; sinon, se reconnecter échouerait sans fin, et l'écran le dit.
 */
function GuestConnectionLost({
  gameId,
  game,
  onReconnect,
}: {
  gameId: string
  game: LiveGame | undefined
  onReconnect: () => void
}) {
  const seat = useGuestSeatCheck(gameId, true)
  if (seat.isPending) return <LoadingState label="Connexion à la partie…" />
  if (seat.error instanceof ApiError && GONE.includes(seat.error.status)) {
    return (
      <ClosedMessage
        title="Cette partie n’existe plus"
        detail="Elle est terminée, ou ta place n’y est plus."
        game={game}
        guest
      />
    )
  }
  return <ConnectionLost game={game} guest onReconnect={onReconnect} />
}

/** L'écran d'une partie selon sa sorte : celle d'un groupe, ou une partie à code. */
function GameView({ game, viewer }: { game: LiveGame; viewer: Viewer }) {
  return game.groupId == null ? (
    <CodeGameView game={game} viewer={viewer} />
  ) : (
    <GroupGameView game={game} me={viewer.id} />
  )
}

function GroupGameView({ game, me }: { game: LiveGame; me: string | undefined }) {
  const subjects = useSubjects()
  const subjectTitle =
    subjects.data?.find((subject) => subject.slug === game.subject)?.title ?? game.subject

  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        back={{ to: `/groups/${game.groupId}`, label: 'Le groupe' }}
        eyebrow="Partie live"
        title={`Partie live : ${subjectTitle}`}
      />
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
 * d'une partie de groupe, à « Jouer » pour une partie à code ; aux deux quand on ne sait pas laquelle c'était. Un invité
 * n'a pas de groupe, et ne crée pas de partie : il en rejoint une autre par son code.
 *
 * @param reconnecting vrai si l'écran propose de se reconnecter : rejoindre par un code prendrait une autre place
 */
function ClosedMessage({
  title,
  detail,
  pose = 'thinking',
  game,
  guest = false,
  reconnecting = false,
  children,
}: {
  title: string
  detail: string
  pose?: RicoPose
  game: LiveGame | undefined
  guest?: boolean
  reconnecting?: boolean
  children?: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <PageHeader title={title} eyebrow="Jouer" />
      <EmptyState title={detail} pose={pose}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {children}
          {guest && !reconnecting && (
            <Link to={JOIN_GAME_PATH} className={button()}>
              Rejoindre avec un code
            </Link>
          )}
          {game?.groupId == null && (
            <Link to={PLAY_PATH} className="py-2 font-bold text-brand-strong underline">
              Retour à Jouer
            </Link>
          )}
          {!guest && (game === undefined || game.groupId != null) && (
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
        <p role="alert" className="text-sm font-bold text-danger-strong">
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
      className="flex flex-col gap-2 rounded-2xl bg-surface p-4 shadow-relief"
    >
      <h2 id="players-title" className={heading({ size: 'md' })}>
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
