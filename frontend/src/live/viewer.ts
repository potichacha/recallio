/**
 * Qui regarde une partie : sa ligne parmi les joueurs et au classement, et s'il joue sans compte (ADR 0082). Pour un
 * compte, l'identifiant est celui du profil ; pour un invité, celui de sa place, rendu quand il a rejoint.
 */
export type Viewer = {
  /** Absent tant que le profil d'un compte charge. */
  id: string | undefined
  guest: boolean
  /** Vrai tant qu'on ne sait pas encore qui regarde. */
  pending: boolean
}
