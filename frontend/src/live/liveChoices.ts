import { shuffleChoices, type DisplayedChoice } from '../components/choices'

/** Les tuiles d'une question en direct (ADR 0077) : quatre couleurs, reprises dans l'ordre au-delà de quatre choix. */
export const TILES = [
  { tile: 'bg-live-a shadow-live-a', letter: 'text-live-a', bar: 'bg-live-a' },
  { tile: 'bg-live-b shadow-live-b', letter: 'text-live-b', bar: 'bg-live-b' },
  { tile: 'bg-live-c shadow-live-c', letter: 'text-live-c', bar: 'bg-live-c' },
  { tile: 'bg-live-d shadow-live-d', letter: 'text-live-d', bar: 'bg-live-d' },
]

export const tileOf = (position: number) => TILES[position % TILES.length]

/** La lettre d'une tuile : A, B, C… Elle dit le choix sans la couleur, et se lit de loin sur l'écran de l'hôte. */
export const letterOf = (position: number) => String.fromCharCode('A'.charCodeAt(0) + position)

/** Un entier tiré d'un texte (FNV-1a) : la graine du mélange. */
function hash(text: string): number {
  let value = 0x811c9dc5
  for (let index = 0; index < text.length; index++) {
    value ^= text.charCodeAt(index)
    value = Math.imul(value, 0x01000193)
  }
  return value >>> 0
}

/** Un générateur de nombres entre 0 et 1, le même pour une même graine (mulberry32). */
function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Les choix d'une question d'une partie à code, dans leur ordre d'affichage. Ils sont mélangés (ADR 0051), mais de la
 * même façon sur tous les écrans de la partie : la lettre « B » désigne le même choix sur le téléphone de chaque joueur
 * et sur l'écran de l'hôte. Le mélange ne dépend donc que de la partie et de la question.
 */
export function liveChoices(
  gameId: string,
  questionIndex: number,
  choices: readonly string[],
): DisplayedChoice[] {
  return shuffleChoices(choices, seeded(hash(`${gameId}:${questionIndex}`)))
}
