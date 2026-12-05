import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useSubjects } from '../api/content'
import { ApiError } from '../api/errors'
import { useOpenCodeGame } from '../api/live'
import { useProfile } from '../api/profile'
import { EmptyState } from '../components/states/EmptyState'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { DoorBanner } from '../components/ui/DoorBanner'
import {
  DEFAULT_GUESTS_ALLOWED,
  DEFAULT_HOST_PLAYS,
  DEFAULT_QUESTION_COUNT,
  DEFAULT_QUESTION_SECONDS,
  gamePath,
  initialGameSubjects,
  JOIN_GAME_PATH,
  loadGameSettings,
  saveGameSettings,
  validGameSettings,
  type GameSettings,
} from './codeGameSettings'
import { GameSettingsFields } from './GameSettingsFields'
import { Cup } from './PlayIllustrations'

/** Ce que l'écran dit quand le serveur refuse d'ouvrir la partie ; sinon, le message du serveur. */
function openingError(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return navigator.onLine
    ? 'La partie n’a pas pu être créée. Réessaie dans un instant.'
    : 'Tu es hors ligne : il faut le réseau pour créer une partie.'
}

/**
 * Créer une partie à code (ADR 0077, 0080), sous la porte « Jouer » : les réglages, puis la salle d'attente, où le code
 * à six chiffres s'affiche. La partie n'est ouverte qu'au clic : la planche montre le code et les réglages sur le même
 * écran, mais ouvrir une partie en arrivant sur la page en laisserait une à chaque visite.
 */
export function NewCodeGamePage() {
  const subjects = useSubjects()
  const profile = useProfile()
  const open = useOpenCodeGame()
  const navigate = useNavigate()
  const [remembered] = useState(loadGameSettings)
  const [chosen, setChosen] = useState<GameSettings>()

  const banner = (
    <DoorBanner door="play" eyebrow="Jouer" title="Nouvelle partie" illustration={<Cup />}>
      <Link to={JOIN_GAME_PATH} className="inline-block py-2 text-[0.9375rem] font-black underline">
        J’ai un code, je rejoins
      </Link>
    </DoorBanner>
  )

  if (subjects.isError) {
    return (
      <section className="flex flex-col gap-5">
        {banner}
        <ErrorState
          message="Impossible de charger les sujets."
          onRetry={() => void subjects.refetch()}
        />
      </section>
    )
  }
  if (subjects.isPending || profile.isPending) {
    return (
      <section className="flex flex-col gap-5">
        {banner}
        <LoadingState label="Chargement des réglages…" shape="tiles" />
      </section>
    )
  }

  // Une partie ne prend que des sujets publiés (ADR 0080) ; les sujets suivis d'abord, puis l'ordre du catalogue.
  const followed = profile.data?.followedSubjects ?? []
  const rank = (slug: string) =>
    followed.includes(slug) ? followed.indexOf(slug) : followed.length
  const offered = subjects.data
    .filter((subject) => subject.status === 'PUBLISHED')
    .sort((a, b) => rank(a.slug) - rank(b.slug))

  if (offered.length === 0) {
    return (
      <section className="flex flex-col gap-5">
        {banner}
        <EmptyState
          title="Aucun sujet n’est encore publié."
          text="Une partie pose les questions des sujets publiés : reviens bientôt."
          pose="thinking"
        />
      </section>
    )
  }

  const settings: GameSettings = chosen ?? {
    subjects: initialGameSubjects(
      remembered.subjects,
      followed,
      offered.map((subject) => subject.slug),
    ),
    questionCount: remembered.questionCount ?? DEFAULT_QUESTION_COUNT,
    questionSeconds: remembered.questionSeconds ?? DEFAULT_QUESTION_SECONDS,
    hostPlays: remembered.hostPlays ?? DEFAULT_HOST_PLAYS,
    guestsAllowed: remembered.guestsAllowed ?? DEFAULT_GUESTS_ALLOWED,
  }

  const create = (event: FormEvent) => {
    event.preventDefault()
    if (!validGameSettings(settings) || open.isPending) return
    saveGameSettings(settings)
    open.mutate(settings, { onSuccess: (game) => void navigate(gamePath(game.id)) })
  }

  return (
    <section className="flex flex-col gap-5">
      {banner}
      <form onSubmit={create} className="flex flex-col gap-4">
        <GameSettingsFields subjects={offered} value={settings} onChange={setChosen} />
        <button
          type="submit"
          disabled={!validGameSettings(settings) || open.isPending}
          className={`w-full md:w-auto md:min-w-56 md:self-start ${button({ variant: 'ink', size: 'lg' })}`}
        >
          Créer la partie
        </button>
        <p className="text-center text-sm font-bold text-ink-soft md:text-left">
          Tu recevras un code à six chiffres à donner aux joueurs.
        </p>
        {open.isError && (
          <p role="alert" className="font-bold text-danger-strong">
            {openingError(open.error)}
          </p>
        )}
      </form>
    </section>
  )
}
