import type { ShareCard } from '../components/shareCard'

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

/** Les couleurs du thème clair : une image ne lit pas les variables CSS. */
const COLORS = {
  brand: '#5b3df5',
  shade: '#4326d9',
  press: '#2e1aa0',
  sun: '#ffc531',
  sunPress: '#c99400',
  soft: '#ede9ff',
  ear: '#c4b8fb',
  shine: '#7c63fa',
  ink: '#1b1533',
  muted: '#5a5378',
  white: '#ffffff',
}
const SANS = '"Nunito Variable", system-ui, sans-serif'
const MONO = '"JetBrains Mono Variable", ui-monospace, monospace'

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

function disc(context: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  context.beginPath()
  context.arc(x, y, radius, 0, 2 * Math.PI)
  context.fill()
}

function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  context.beginPath()
  context.moveTo(x + radius, y)
  context.arcTo(x + width, y, x + width, y + height, radius)
  context.arcTo(x + width, y + height, x, y + height, radius)
  context.arcTo(x, y + height, x, y, radius)
  context.arcTo(x, y, x + width, y, radius)
  context.closePath()
  context.fill()
}

/** Un triangle plein : une oreille de Rico. */
function triangle(context: CanvasRenderingContext2D, points: [number, number][]) {
  context.beginPath()
  points.forEach(([x, y], index) => (index === 0 ? context.moveTo(x, y) : context.lineTo(x, y)))
  context.closePath()
  context.fill()
}

/**
 * Rico, une coupe au-dessus de la tête, dans le repère de son dessin (120 de large) : son corps, ses oreilles, son
 * ventre plus sombre, ses yeux rieurs, ses bras levés et la coupe. Un dessin simplifié de la pose « trophy ».
 */
function drawRico(context: CanvasRenderingContext2D) {
  context.lineCap = 'round'
  context.lineJoin = 'round'
  // Les bras, derrière le corps.
  context.strokeStyle = COLORS.press
  context.lineWidth = 9
  context.beginPath()
  context.moveTo(22, 48)
  context.quadraticCurveTo(12, 18, 44, 6)
  context.moveTo(98, 48)
  context.quadraticCurveTo(108, 18, 76, 6)
  context.stroke()
  // Les pieds, les oreilles, le corps et son ventre.
  context.fillStyle = COLORS.press
  roundedRect(context, 37, 98, 18, 13, 6.5)
  roundedRect(context, 65, 98, 18, 13, 6.5)
  context.fillStyle = COLORS.brand
  triangle(context, [
    [30, 32],
    [38, 10],
    [54, 26],
  ])
  triangle(context, [
    [90, 32],
    [82, 10],
    [66, 26],
  ])
  context.fillStyle = COLORS.ear
  triangle(context, [
    [36, 27],
    [40, 17],
    [48, 25],
  ])
  triangle(context, [
    [84, 27],
    [80, 17],
    [72, 25],
  ])
  context.fillStyle = COLORS.brand
  roundedRect(context, 18, 22, 84, 82, 28)
  context.fillStyle = COLORS.shade
  context.beginPath()
  context.moveTo(18, 76)
  context.quadraticCurveTo(60, 92, 102, 76)
  context.arcTo(102, 104, 74, 104, 28)
  context.lineTo(46, 104)
  context.arcTo(18, 104, 18, 76, 28)
  context.closePath()
  context.fill()
  // Les yeux rieurs et la bouche.
  context.strokeStyle = COLORS.white
  context.lineWidth = 4.5
  context.beginPath()
  context.moveTo(35, 58)
  context.quadraticCurveTo(45, 47, 55, 58)
  context.moveTo(65, 58)
  context.quadraticCurveTo(75, 47, 85, 58)
  context.stroke()
  context.fillStyle = COLORS.white
  disc(context, 30, 72, 5)
  disc(context, 90, 72, 5)
  context.beginPath()
  context.moveTo(48, 70)
  context.quadraticCurveTo(60, 86, 72, 70)
  context.closePath()
  context.fill()
  // La coupe, puis les mains qui la tiennent.
  context.strokeStyle = COLORS.ink
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(44, -24)
  context.lineTo(76, -24)
  context.lineTo(76, -12)
  context.arc(60, -12, 16, 0, Math.PI)
  context.closePath()
  context.fill()
  context.stroke()
  context.beginPath()
  context.moveTo(44, -18)
  context.lineTo(36, -18)
  context.lineTo(36, -14)
  context.arc(44, -14, 8, Math.PI, Math.PI / 2, true)
  context.moveTo(76, -18)
  context.lineTo(84, -18)
  context.lineTo(84, -14)
  context.arc(76, -14, 8, 0, Math.PI / 2)
  context.stroke()
  context.lineWidth = 4
  context.beginPath()
  context.moveTo(60, 4)
  context.lineTo(60, 10)
  context.moveTo(50, 12)
  context.lineTo(70, 12)
  context.stroke()
  context.fillStyle = COLORS.press
  disc(context, 46, 6, 7)
  disc(context, 74, 6, 7)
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
  drawRico(context)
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
