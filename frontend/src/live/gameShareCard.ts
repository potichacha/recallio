import type { ShareCard } from '../components/shareCard'
import {
  disc,
  drawRicoWithTrophy,
  MONO,
  roundedRect,
  SANS,
  SHARE_COLORS as COLORS,
} from '../components/shareDrawing'

/**
 * L'image d'une partie finie (planche `Partage`, ADR 0045 et 0080) : la place du joueur, en grand, ses points, ses
 * réponses justes et son temps par réponse. Dessinée dans le navigateur, au format portrait des réseaux (4 × 5).
 */
export type GameShare = {
  subjects: string
  rank: string
  playerCount: number
  score: string
  correct: number
  total: number
  /** Les secondes par réponse, ou rien si le joueur n'a répondu à aucune question. */
  secondsPerAnswer?: number
  url: string
}

export const GAME_SHARE_WIDTH = 1080
export const GAME_SHARE_HEIGHT = 1350

/** La planche fait 540 px de large : l'image est dessinée au double, pour rester nette sur un téléphone. */
const SCALE = 2
const WIDTH = GAME_SHARE_WIDTH / SCALE
const HEIGHT = GAME_SHARE_HEIGHT / SCALE
const MARGIN = 40

const TILE_TOP = 492
const TILE_HEIGHT = 96
const TILE_GAP = 12
const TILE_RADIUS = 22
const TILE_PRESS = 6

/** Le texte qui accompagne l'image, ou la remplace quand le navigateur ne partage pas de fichier. */
export function gameShareText(share: GameShare): string {
  return `${share.rank} sur ${share.playerCount} joueur${share.playerCount > 1 ? 's' : ''} à une partie Recallio : ${share.subjects}. À toi de jouer !`
}

/** La carte à confier à `ShareButton` : son texte, et l'image de la planche à la place de la carte ordinaire. */
export function gameShareCard(share: GameShare): ShareCard {
  return {
    kicker: 'Partie à code',
    title: `${share.rank} sur ${share.playerCount} joueur${share.playerCount > 1 ? 's' : ''}`,
    detail: share.subjects,
    url: share.url,
    text: gameShareText(share),
    image: {
      width: GAME_SHARE_WIDTH,
      height: GAME_SHARE_HEIGHT,
      draw: (context) => drawGameShare(context, share),
    },
  }
}

/** Une tuile de chiffre : sa valeur, en chasse fixe, et ce qu'elle compte. */
function tile(
  context: CanvasRenderingContext2D,
  column: number,
  value: string,
  label: string,
  sun = false,
) {
  const width = (WIDTH - 2 * MARGIN - 2 * TILE_GAP) / 3
  const x = MARGIN + column * (width + TILE_GAP)
  context.fillStyle = sun ? COLORS.sunPress : COLORS.press
  roundedRect(context, x, TILE_TOP + TILE_PRESS, width, TILE_HEIGHT, TILE_RADIUS)
  context.fillStyle = sun ? COLORS.sun : COLORS.white
  roundedRect(context, x, TILE_TOP, width, TILE_HEIGHT, TILE_RADIUS)
  context.fillStyle = COLORS.ink
  context.font = `500 30px ${MONO}`
  context.fillText(value, x + 16, TILE_TOP + 18, width - 32)
  context.fillStyle = sun ? COLORS.ink : COLORS.muted
  context.font = `800 15px ${SANS}`
  context.fillText(label, x + 16, TILE_TOP + 58, width - 32)
}

/** Dessine l'image : le fond de la marque et ses disques, Rico et sa coupe, la place en grand, puis les trois chiffres. */
export function drawGameShare(context: CanvasRenderingContext2D, share: GameShare) {
  context.save()
  context.scale(SCALE, SCALE)
  context.textBaseline = 'top'

  context.fillStyle = COLORS.brand
  context.fillRect(0, 0, WIDTH, HEIGHT)
  context.fillStyle = COLORS.shade
  disc(context, WIDTH + 110 - 210, 120, 210)
  disc(context, 30, HEIGHT, 150)
  context.fillStyle = COLORS.sun
  disc(context, WIDTH + 110 - 210, 120, 150)

  context.fillStyle = COLORS.white
  context.font = `900 24px ${SANS}`
  context.fillText('recallio', MARGIN, MARGIN)

  // Rico, à droite, sur le disque jaune : son dessin fait 120 de large, agrandi.
  context.save()
  context.translate(WIDTH - 26 - 220 + 18, 92)
  context.scale(1.53, 1.53)
  drawRicoWithTrophy(context)
  context.restore()

  context.fillStyle = COLORS.soft
  context.font = `900 16px ${SANS}`
  context.fillText(share.subjects.toUpperCase(), MARGIN, 224, WIDTH - 2 * MARGIN)
  context.fillStyle = COLORS.white
  context.font = `900 104px ${SANS}`
  context.fillText(share.rank, MARGIN, 250)
  context.font = `900 30px ${SANS}`
  context.fillText(
    `sur ${share.playerCount} joueur${share.playerCount > 1 ? 's' : ''}`,
    MARGIN,
    356,
  )

  tile(context, 0, share.score, 'points')
  tile(context, 1, `${share.correct} / ${share.total}`, `juste${share.correct > 1 ? 's' : ''}`)
  tile(
    context,
    2,
    share.secondsPerAnswer === undefined ? '–' : `${share.secondsPerAnswer} s`,
    'par réponse',
    true,
  )

  context.fillStyle = COLORS.soft
  context.font = `800 18px ${SANS}`
  context.fillText(`À toi de jouer : ${new URL(share.url).host}`, MARGIN, HEIGHT - MARGIN - 25)
  context.restore()
}
