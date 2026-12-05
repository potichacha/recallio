import { Copy, Export } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useSubjects } from '../api/content'
import { ApiError } from '../api/errors'
import { useStartLiveGame, useUpdateCodeGameSettings, type LiveGame } from '../api/live'
import { button } from '../components/ui/button'
import { DoorBanner } from '../components/ui/DoorBanner'
import { eyebrow } from '../components/ui/typography'
import {
  DEFAULT_GUESTS_ALLOWED,
  formatCode,
  JOIN_GAME_PATH,
  joinPathWithCode,
  listTitles,
  PLAY_PATH,
  saveGameSettings,
  type GameSettings,
} from '../play/codeGameSettings'
import { GameSettingsFields } from '../play/GameSettingsFields'
import { Cup } from '../play/PlayIllustrations'
import { GuestMark, PlayerAvatar } from './PlayerAvatar'

type Feedback = 'copied' | 'copy-failed'

const FEEDBACK: Record<Feedback, string> = {
  copied: 'Code copié.',
  'copy-failed': 'La copie n’a pas fonctionné : dicte le code.',
}

/**
 * Le code de la partie, lisible de loin, avec « Copier » et, sur un téléphone qui le propose, son partage. Sa carte est
 * sombre dans les deux thèmes, comme l'écran d'une partie. Dessous, les joueurs présents, qui arrivent en direct, et
 * qui peut encore entrer : tout le monde, ou les comptes seulement (ADR 0082).
 */
function CodeCard({
  game,
  me,
  guestsAllowed,
}: {
  game: LiveGame
  me: string | undefined
  guestsAllowed: boolean
}) {
  const [feedback, setFeedback] = useState<Feedback>()
  const code = game.code ?? ''
  const count = game.players.length

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setFeedback('copied')
    } catch {
      setFeedback('copy-failed')
    }
  }
  const share = () => {
    // Fermer la fenêtre de partage n'est pas une erreur : rien à dire.
    void navigator
      .share({
        title: 'Une partie Recallio',
        text: `Rejoins ma partie Recallio avec le code ${formatCode(code)}.`,
        url: new URL(joinPathWithCode(code), window.location.origin).href,
      })
      .catch(() => {})
  }

  return (
    <section
      data-stage="live"
      aria-labelledby="game-code-title"
      className="flex flex-col gap-2.5 rounded-3xl bg-surface px-4.5 py-4 text-ink shadow-relief"
    >
      <div className="flex items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <h2 id="game-code-title" className={`text-xs text-brand-strong ${eyebrow()}`}>
            Le code de la partie
          </h2>
          <p className="mt-0.5 font-mono text-4xl leading-[1.1] tracking-[0.1875rem]">
            {formatCode(code)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void copy()}
          className={button({ variant: 'sun', size: 'md' })}
        >
          <Copy weight="bold" aria-hidden className="size-5" />
          Copier
        </button>
        {typeof navigator.share === 'function' && (
          <button
            type="button"
            aria-label="Partager le lien de la partie"
            title="Partager le lien de la partie"
            onClick={share}
            className={`px-3 ${button({ variant: 'sun', size: 'md' })}`}
          >
            <Export weight="bold" aria-hidden className="size-5" />
          </button>
        )}
      </div>
      <p role="status" className="min-h-5 text-sm font-bold text-ink-soft">
        {feedback && FEEDBACK[feedback]}
      </p>
      <div className="flex flex-col gap-2.5 border-t-2 border-line pt-2.5">
        <h3 className="text-sm font-extrabold">
          {count === 0 && 'En attente des joueurs…'}
          {count === 1 && '1 joueur est là'}
          {count > 1 && `${count} joueurs sont là`}
        </h3>
        <ul aria-label="Les joueurs présents" className="flex flex-wrap gap-2">
          {game.players.map((player) => (
            <li
              key={player.userId}
              className="flex items-center gap-2 rounded-full bg-surface-muted py-1 pr-3 pl-1 text-sm font-extrabold"
            >
              <PlayerAvatar name={player.displayName} color={player.color} size="sm" />
              {player.displayName}
              {player.userId === me && <span className="text-ink-muted">(toi)</span>}
              {player.host && <span className="text-ink-muted">· hôte</span>}
              <GuestMark guest={player.guest} />
            </li>
          ))}
        </ul>
        <p className="text-[0.8125rem] font-bold text-ink-soft">
          {guestsAllowed
            ? 'Pas besoin de compte pour rejoindre : le code et un pseudo suffisent.'
            : 'Il faut un compte pour rejoindre cette partie.'}
        </p>
      </div>
    </section>
  )
}

/** Les réglages de la partie, pour qui ne les règle pas : une phrase. */
function SettingsSummary({ game, titles }: { game: LiveGame; titles: string }) {
  return (
    <p className="font-bold text-ink-soft">
      {titles}
      {game.settings &&
        ` · ${game.settings.questionCount} questions · ${game.settings.questionSeconds} s par question`}
    </p>
  )
}

/**
 * La salle d'attente d'une partie à code (planche `Partie`, ADR 0080). L'hôte y lit le code à donner, voit arriver les
 * joueurs, change les réglages jusqu'au départ, et lance la partie. Les autres attendent, avec les réglages sous les
 * yeux.
 */
export function CodeGameLobby({ game, me }: { game: LiveGame; me: string | undefined }) {
  const subjects = useSubjects()
  const update = useUpdateCodeGameSettings(game.id)
  const start = useStartLiveGame(game.id)
  const [pending, setPending] = useState<GameSettings>()
  const isHost = me !== undefined && me === game.hostId
  const titleOf = (slug: string) =>
    subjects.data?.find((subject) => subject.slug === slug)?.title ?? slug
  const titles = listTitles(game.subjects.map(titleOf))

  // Ce que l'hôte vient de choisir s'affiche sans attendre le serveur, qui le confirme à tous par le WebSocket.
  const current: GameSettings = {
    subjects: game.subjects,
    questionCount: game.settings?.questionCount ?? 0,
    questionSeconds: game.settings?.questionSeconds ?? 0,
    hostPlays: game.settings?.hostPlays ?? true,
    guestsAllowed: game.settings?.guestsAllowed ?? DEFAULT_GUESTS_ALLOWED,
  }
  const shown = pending ?? current
  const change = (settings: GameSettings) => {
    saveGameSettings(settings)
    setPending(settings)
    update.mutate(settings, { onSettled: () => setPending(undefined) })
  }
  const offered = (subjects.data ?? []).filter((subject) => subject.status === 'PUBLISHED')
  const error = start.error ?? update.error

  return (
    <section className="flex flex-col gap-4">
      <DoorBanner
        door="play"
        eyebrow="Jouer"
        title={isHost ? 'Ta partie' : 'Salle d’attente'}
        illustration={<Cup />}
      >
        <Link
          to={isHost ? JOIN_GAME_PATH : PLAY_PATH}
          className="inline-block py-2 text-[0.9375rem] font-black underline"
        >
          {isHost ? 'J’ai un code, je rejoins' : 'Quitter la salle'}
        </Link>
      </DoorBanner>

      {game.code != null && <CodeCard game={game} me={me} guestsAllowed={shown.guestsAllowed} />}

      {isHost ? (
        <>
          <GameSettingsFields subjects={offered} value={shown} onChange={change} keepOne />
          <button
            type="button"
            disabled={start.isPending}
            onClick={() => start.mutate()}
            className={`w-full md:w-auto md:min-w-56 md:self-start ${button({ variant: 'ink', size: 'lg' })}`}
          >
            Lancer la partie
          </button>
        </>
      ) : (
        <div className="flex flex-col gap-1">
          <SettingsSummary game={game} titles={titles} />
          <p role="status" className="font-black">
            En attente du lancement par l’hôte.
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="font-bold text-danger-strong">
          {error instanceof ApiError
            ? error.message
            : 'Le serveur ne répond pas. Réessaie dans un instant.'}
        </p>
      )}
    </section>
  )
}
