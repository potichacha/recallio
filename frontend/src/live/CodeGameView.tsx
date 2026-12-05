import { useState } from 'react'
import { useSubjects } from '../api/content'
import type { LiveGame } from '../api/live'
import { useLayoutMode } from '../components/layoutMode'
import { LoadingState } from '../components/states/LoadingState'
import { DEFAULT_QUESTION_SECONDS, subjectTitles } from '../play/codeGameSettings'
import { CodeGameLobby } from './CodeGameLobby'
import { CodeGameResults } from './CodeGameResults'
import { HostRound } from './HostRound'
import { PlayerRound } from './PlayerRound'
import type { Viewer } from './viewer'

/**
 * Une partie à code (ADR 0077, 0080), de sa salle d'attente à son classement : le même état, diffusé à tous, montré
 * selon le rôle de chacun. Un joueur répond sur son écran ; l'hôte qui présente montre la question à la salle, sans
 * choix à cocher. Une fois la partie partie, la navigation s'efface sur un téléphone, comme pendant une leçon.
 *
 * @param viewer qui regarde : un compte, ou un invité (ADR 0082), qui joue comme les autres sans jamais être l'hôte
 */
export function CodeGameView({ game, viewer }: { game: LiveGame; viewer: Viewer }) {
  const subjects = useSubjects()
  // Le classement fête son arrivée une fois, pour qui a vu la partie se finir : pas pour qui rouvre une partie finie.
  const [watchedLive] = useState(game.status !== 'FINISHED')
  const me = viewer.id
  const presenting = me !== undefined && me === game.hostId && game.settings?.hostPlays === false
  const playing = game.status === 'QUESTION' || game.status === 'REVEAL'
  useLayoutMode({ focus: game.status !== 'LOBBY', wide: playing && presenting })

  if (viewer.pending) return <LoadingState label="Connexion à la partie…" />

  // Le serveur ne donne que l'identifiant d'un sujet (« java ») : sans son titre au catalogue, qui charge encore ou ne
  // montre pas un brouillon à ce joueur, la ligne au-dessus de la question s'en passe.
  const subjectTitle = (slug: string) =>
    subjects.data?.find((subject) => subject.slug === slug)?.title ?? ''

  if (game.status === 'LOBBY') return <CodeGameLobby game={game} me={me} />
  if (game.status === 'FINISHED' || !game.round) {
    return (
      <CodeGameResults
        game={game}
        me={me}
        guest={viewer.guest}
        subjects={subjectTitles(game.subjects, subjects.data) ?? ''}
        celebrate={watchedLive}
      />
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
