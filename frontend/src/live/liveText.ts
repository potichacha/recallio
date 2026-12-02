/** Les petits textes d'une partie en direct : un score, une place, un nom après « de ». */

const NUMBER = new Intl.NumberFormat('fr-FR')

/** Un score tel qu'on l'écrit en français : « 3 270 ». */
export const points = (value: number) => NUMBER.format(value)

/** « 1er », « 2e », « 3e »… */
export const rankLabel = (rank: number) => (rank === 1 ? '1er' : `${rank}e`)

/** « de Lina », « d’Inès » : l'élision devant une voyelle ou un h. */
export function ofName(name: string): string {
  return /^[aeiouyhàâäéèêëîïôöùûü]/i.test(name) ? `d’${name}` : `de ${name}`
}

const plural = (count: number) => (count > 1 ? 's' : '')

/** « 3 joueurs sur 4 ». */
export const playersOutOf = (count: number, total: number) =>
  `${count} joueur${plural(count)} sur ${total}`
