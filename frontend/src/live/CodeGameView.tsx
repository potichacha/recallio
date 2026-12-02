import { useState } from 'react'
import { useSubjects } from '../api/content'
import type { LiveGame } from '../api/live'
import { useProfile } from '../api/profile'
import { useLayoutMode } from '../components/layoutMode'
import { LoadingState } from '../components/states/LoadingState'
import { DEFAULT_QUESTION_SECONDS } from '../play/codeGameSettings'
import { CodeGameLobby } from './CodeGameLobby'
import { CodeGameResults } from './CodeGameResults'
import { HostRound } from './HostRound'
import { PlayerRound } from './PlayerRound'

/**
 * Une partie à code (ADR 0077, 0080), de sa salle d'attente à son classement : le même état, diffusé à tous, montré
 * selon le rôle de chacun. Un joueur répond sur son écran ; l'hôte qui présente montre la question à la salle, sans
 * choix à cocher. Une fois la partie partie, la navigation s'efface sur un téléphone, comme pendant une leçon.
 */
export function CodeGameView({ game }: { game: LiveGame }) {
  const profile = useProfile()
  const subjects = useSubjects()
  // Le classement fête son arrivée une fois, pour qui a vu la partie se finir : pas pour qui rouvre une partie finie.
  const [watchedLive] = useState(game.status !== 'FINISHED')
  const me = profile.data?.id
  const presenting = me !== undefined && me === game.hostId && game.settings?.hostPlays === false
  const playing = game.status === 'QUESTION' || game.status === 'REVEAL'
  useLayoutMode({ focus: game.status !== 'LOBBY', wide: playing && presenting })

  if (profile.isPending) return <LoadingState label="Connexion à la partie…" />

  const subjectTitle = (slug: string) =>
    subjects.data?.find((subject) => subject.slug === slug)?.title ?? slug

  if (game.status === 'LOBBY') return <CodeGameLobby game={game} me={me} />
  if (game.status === 'FINISHED' || !game.round) {
    return (
      <CodeGameResults game={game} me={me} subjectTitle={subjectTitle} celebrate={watchedLive} />
    )
  }
  const Round = presenting ? HostRound : PlayerRound
  return (
    <Round
      // Une question, un composant : ce qu'on a coché survit à la correction, pas à la question suivante.
      key={game.round.index}
      game={game}
      round={game.round}
      me={me}
      subjectTitle={subjectTitle}
      questionSeconds={game.settings?.questionSeconds ?? DEFAULT_QUESTION_SECONDS}
    />
  )
}
