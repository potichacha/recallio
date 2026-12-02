/**
 * La forme d'un code d'accès (ADR 0079) : 25 caractères, écrits en cinq groupes de cinq. Son alphabet n'a ni 0, ni O,
 * ni 1, ni I, pour qu'un code se recopie et se dicte sans hésiter. L'écran vérifie cette forme avant d'envoyer le
 * code : chaque essai raté sur le serveur compte, dix par heure.
 */
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const ACCESS_CODE_LENGTH = 25
const GROUP_LENGTH = 5

/** Les caractères d'une saisie : la casse, les espaces, les tirets et la ponctuation d'un collage ne comptent pas. */
function characters(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** La saisie telle qu'elle se lit : en capitales, par groupes de cinq séparés d'un tiret. */
export function formatAccessCode(input: string): string {
  return (characters(input).match(new RegExp(`.{1,${GROUP_LENGTH}}`, 'g')) ?? []).join('-')
}

/** Vrai si la saisie a la forme d'un code : elle peut partir vers le serveur. */
export function isAccessCode(input: string): boolean {
  return accessCodeProblem(input) === undefined
}

/** Ce qui empêche la saisie d'être un code, dit à l'utilisateur ; rien si elle en a la forme. */
export function accessCodeProblem(input: string): string | undefined {
  const typed = characters(input)
  const missing = ACCESS_CODE_LENGTH - typed.length
  if (typed.length === 0) return 'Entre ton code.'
  if (missing > 0) {
    return `Il manque ${missing} caractère${missing > 1 ? 's' : ''} : un code en a ${ACCESS_CODE_LENGTH}.`
  }
  if (missing < 0) {
    return `Il y a ${-missing} caractère${missing < -1 ? 's' : ''} en trop : un code en a ${ACCESS_CODE_LENGTH}.`
  }
  if ([...typed].some((character) => !ALPHABET.includes(character))) {
    return 'Un code ne contient ni 0, ni O, ni 1, ni I : relis le tien.'
  }
  return undefined
}
