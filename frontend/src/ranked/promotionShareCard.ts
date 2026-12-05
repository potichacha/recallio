import type { Rank, Tier } from '../api/ranked'
import { DIVISIONS, rankLabel, TIER_LABELS } from '../components/rankLabels'
import type { ShareCard } from '../components/shareCard'
import {
  disc,
  drawRicoWithTrophy,
  roundedRect,
  SANS,
  SHARE_COLORS as COLORS,
} from '../components/shareDrawing'

/**
 * L'image d'une promotion (planche `Promotion`, ADR 0045 et 0083) : le rang atteint, en grand, et les deux emblèmes,
 * celui d'avant et le nouveau. Elle ne porte ni nom, ni cote, ni points : un rang et un sujet. Dessinée dans le
 * navigateur, au format portrait des réseaux (4 × 5), comme celle d'une partie.
 */
export type PromotionShare = {
  subject: string
  from: Rank
  to: Rank
  url: string
}

export const PROMOTION_SHARE_WIDTH = 1080
export const PROMOTION_SHARE_HEIGHT = 1350

/** L'image est composée sur 540 px de large, puis dessinée au double, pour rester nette sur un téléphone. */
const SCALE = 2
const WIDTH = PROMOTION_SHARE_WIDTH / SCALE
const HEIGHT = PROMOTION_SHARE_HEIGHT / SCALE
const MARGIN = 40

/** Le panneau blanc des deux emblèmes. */
const PANEL_TOP = 416
const PANEL_HEIGHT = 170
const PANEL_RADIUS = 24
const PANEL_PRESS = 6

/** Les couleurs des emblèmes, celles des tokens `emblem-*` : une image ne lit pas les variables CSS. */
const EMBLEMS: Record<Tier, { face: string; shade: string }> = {
  BRONZE: { face: '#e0a070', shade: '#b8743f' },
  SILVER: { face: '#d9d6e8', shade: '#a8a3c4' },
  GOLD: { face: '#ffc531', shade: '#c99400' },
  PLATINUM: { face: '#6fdcae', shade: '#1b8c5a' },
  DIAMOND: { face: '#8ab6ff', shade: '#4a7fd6' },
  MASTER: { face: '#a99bff', shade: '#6f5be0' },
}

/** L'étoile d'un rang sans division, dans le cadre de l'emblème (64 sur 68). */
const STAR: [number, number][] = [
  [32, 18],
  [36, 27],
  [45, 28],
  [38, 34],
  [40, 44],
  [32, 39],
  [24, 44],
  [26, 34],
  [19, 28],
  [28, 27],
]

/** Le texte qui accompagne l'image, ou la remplace quand le navigateur ne partage pas de fichier. */
export function promotionShareText(share: PromotionShare): string {
  return `Je passe ${TIER_LABELS[share.to.tier]} en classé ${share.subject} sur Recallio. À toi de jouer !`
}

/** La carte à confier à `ShareButton` : son texte, et l'image de la promotion à la place de la carte ordinaire. */
export function promotionShareCard(share: PromotionShare): ShareCard {
  return {
    kicker: 'Classé',
    title: `Promotion en ${TIER_LABELS[share.to.tier]}`,
    detail: share.subject,
    url: share.url,
    text: promotionShareText(share),
    image: {
      width: PROMOTION_SHARE_WIDTH,
      height: PROMOTION_SHARE_HEIGHT,
      draw: (context) => drawPromotionShare(context, share),
    },
  }
}

/** Le contour de l'écu, dans son cadre de 64 sur 68 : le même tracé que `RankEmblem`. */
function shield(context: CanvasRenderingContext2D) {
  context.beginPath()
  context.moveTo(32, 4)
  context.lineTo(56, 12)
  context.lineTo(56, 30)
  context.bezierCurveTo(56, 46, 46, 57, 32, 63)
  context.bezierCurveTo(18, 57, 8, 46, 8, 30)
  context.lineTo(8, 12)
  context.closePath()
}

/** L'emblème d'un rang : l'écu, son bas plus sombre, son contour, puis sa division ou son étoile. */
function drawEmblem(
  context: CanvasRenderingContext2D,
  rank: Rank,
  x: number,
  y: number,
  width: number,
) {
  const colors = EMBLEMS[rank.tier]
  context.save()
  context.translate(x, y)
  context.scale(width / 64, width / 64)
  context.fillStyle = colors.face
  shield(context)
  context.fill()
  context.fillStyle = colors.shade
  context.beginPath()
  context.moveTo(8, 30)
  context.bezierCurveTo(8, 46, 18, 57, 32, 63)
  context.bezierCurveTo(46, 57, 56, 46, 56, 30)
  context.lineTo(56, 28)
  context.bezierCurveTo(46, 36, 18, 36, 8, 28)
  context.closePath()
  context.fill()
  context.strokeStyle = COLORS.ink
  context.lineWidth = 3
  context.lineJoin = 'round'
  shield(context)
  context.stroke()
  context.fillStyle = COLORS.ink
  const numeral = DIVISIONS[rank.division]
  if (numeral) {
    context.font = `900 ${numeral.length > 2 ? 18 : 22}px ${SANS}`
    context.textAlign = 'center'
    context.textBaseline = 'alphabetic'
    context.fillText(numeral, 32, 41)
  } else {
    context.beginPath()
    STAR.forEach(([px, py], index) =>
      index === 0 ? context.moveTo(px, py) : context.lineTo(px, py),
    )
    context.closePath()
    context.fill()
  }
  context.restore()
}

/** Dessine l'image : le fond de la marque et ses disques, Rico et sa coupe, le rang en grand, puis les deux emblèmes. */
export function drawPromotionShare(context: CanvasRenderingContext2D, share: PromotionShare) {
  context.save()
  context.scale(SCALE, SCALE)
  context.textBaseline = 'top'
  context.fillStyle = COLORS.brand
  context.fillRect(0, 0, WIDTH, HEIGHT)
  context.fillStyle = COLORS.shade
  disc(context, WIDTH - 100, 120, 210)
  disc(context, 30, HEIGHT, 150)
  context.fillStyle = COLORS.sun
  disc(context, WIDTH - 100, 120, 150)

  context.fillStyle = COLORS.white
  context.font = `900 24px ${SANS}`
  context.fillText('recallio', MARGIN, MARGIN)

  // Rico, à droite, sur le disque jaune : son dessin fait 120 de large, agrandi.
  context.save()
  context.translate(WIDTH - 228, 92)
  context.scale(1.53, 1.53)
  drawRicoWithTrophy(context)
  context.restore()

  context.fillStyle = COLORS.soft
  context.font = `900 16px ${SANS}`
  context.fillText(`PROMOTION · ${share.subject.toUpperCase()}`, MARGIN, 250, 250)
  context.fillStyle = COLORS.white
  context.font = `900 84px ${SANS}`
  context.fillText(TIER_LABELS[share.to.tier], MARGIN, 276, WIDTH - 2 * MARGIN)
  context.font = `900 26px ${SANS}`
  context.fillText('Nouveau rang en classé', MARGIN, 372)

  // Le panneau blanc, sur son bord épais : l'emblème d'avant, une flèche, le nouveau en plus grand.
  context.fillStyle = COLORS.press
  roundedRect(
    context,
    MARGIN,
    PANEL_TOP + PANEL_PRESS,
    WIDTH - 2 * MARGIN,
    PANEL_HEIGHT,
    PANEL_RADIUS,
  )
  context.fillStyle = COLORS.white
  roundedRect(context, MARGIN, PANEL_TOP, WIDTH - 2 * MARGIN, PANEL_HEIGHT, PANEL_RADIUS)
  drawEmblem(context, share.from, 108, PANEL_TOP + 38, 64)
  drawEmblem(context, share.to, 310, PANEL_TOP + 16, 104)
  context.strokeStyle = COLORS.muted
  context.lineWidth = 5
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.beginPath()
  context.moveTo(214, PANEL_TOP + 72)
  context.lineTo(262, PANEL_TOP + 72)
  context.moveTo(246, PANEL_TOP + 56)
  context.lineTo(262, PANEL_TOP + 72)
  context.lineTo(246, PANEL_TOP + 88)
  context.stroke()
  context.textAlign = 'center'
  context.textBaseline = 'top'
  context.fillStyle = COLORS.muted
  context.font = `800 18px ${SANS}`
  context.fillText(rankLabel(share.from), 140, PANEL_TOP + 114)
  context.fillStyle = COLORS.ink
  context.font = `900 22px ${SANS}`
  context.fillText(rankLabel(share.to), 362, PANEL_TOP + 132)

  context.textAlign = 'left'
  context.fillStyle = COLORS.soft
  context.font = `800 18px ${SANS}`
  context.fillText(`À toi de jouer : ${new URL(share.url).host}`, MARGIN, HEIGHT - MARGIN - 25)
  context.restore()
}
