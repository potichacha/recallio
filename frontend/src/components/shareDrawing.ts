/**
 * De quoi dessiner une image à partager (ADR 0045) au style des maquettes « trois portes » : les couleurs, les polices,
 * quelques formes et Rico. Une image ne lit ni les variables CSS ni les composants : tout est redessiné ici, sur le
 * canevas, sans dégradé.
 */

/** Les couleurs du thème clair : une image ne lit pas les variables CSS. */
export const SHARE_COLORS = {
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
export const SANS = '"Nunito Variable", system-ui, sans-serif'
export const MONO = '"JetBrains Mono Variable", ui-monospace, monospace'

export function disc(context: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  context.beginPath()
  context.arc(x, y, radius, 0, 2 * Math.PI)
  context.fill()
}

export function roundedRect(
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
export function triangle(context: CanvasRenderingContext2D, points: [number, number][]) {
  context.beginPath()
  points.forEach(([x, y], index) => (index === 0 ? context.moveTo(x, y) : context.lineTo(x, y)))
  context.closePath()
  context.fill()
}

/**
 * Rico, une coupe au-dessus de la tête, dans le repère de son dessin (120 de large) : son corps, ses oreilles, son
 * ventre plus sombre, ses yeux rieurs, ses bras levés et la coupe. Un dessin simplifié de la pose « trophy ».
 */
export function drawRicoWithTrophy(context: CanvasRenderingContext2D) {
  context.lineCap = 'round'
  context.lineJoin = 'round'
  // Les bras, derrière le corps.
  context.strokeStyle = SHARE_COLORS.press
  context.lineWidth = 9
  context.beginPath()
  context.moveTo(22, 48)
  context.quadraticCurveTo(12, 18, 44, 6)
  context.moveTo(98, 48)
  context.quadraticCurveTo(108, 18, 76, 6)
  context.stroke()
  // Les pieds, les oreilles, le corps et son ventre.
  context.fillStyle = SHARE_COLORS.press
  roundedRect(context, 37, 98, 18, 13, 6.5)
  roundedRect(context, 65, 98, 18, 13, 6.5)
  context.fillStyle = SHARE_COLORS.brand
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
  context.fillStyle = SHARE_COLORS.ear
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
  context.fillStyle = SHARE_COLORS.brand
  roundedRect(context, 18, 22, 84, 82, 28)
  context.fillStyle = SHARE_COLORS.shade
  context.beginPath()
  context.moveTo(18, 76)
  context.quadraticCurveTo(60, 92, 102, 76)
  context.arcTo(102, 104, 74, 104, 28)
  context.lineTo(46, 104)
  context.arcTo(18, 104, 18, 76, 28)
  context.closePath()
  context.fill()
  // Les yeux rieurs et la bouche.
  context.strokeStyle = SHARE_COLORS.white
  context.lineWidth = 4.5
  context.beginPath()
  context.moveTo(35, 58)
  context.quadraticCurveTo(45, 47, 55, 58)
  context.moveTo(65, 58)
  context.quadraticCurveTo(75, 47, 85, 58)
  context.stroke()
  context.fillStyle = SHARE_COLORS.white
  disc(context, 30, 72, 5)
  disc(context, 90, 72, 5)
  context.beginPath()
  context.moveTo(48, 70)
  context.quadraticCurveTo(60, 86, 72, 70)
  context.closePath()
  context.fill()
  // La coupe, puis les mains qui la tiennent.
  context.strokeStyle = SHARE_COLORS.ink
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
  context.fillStyle = SHARE_COLORS.press
  disc(context, 46, 6, 7)
  disc(context, 74, 6, 7)
}
