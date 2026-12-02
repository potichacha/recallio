import type { AccessCodeBatch } from '../../api/accessCodes'

const DAY = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' })

/** Un jour, dans le fuseau du navigateur : « 3 mars 2027 ». */
export function formatDay(instant: string): string {
  return DAY.format(new Date(instant))
}

/** Ce que valent encore les codes d'un lot : la révocation l'emporte sur l'expiration. */
export function batchStatus(batch: AccessCodeBatch): 'Révoqué' | 'Expiré' | 'Actif' {
  if (batch.revokedAt) return 'Révoqué'
  return batch.expired ? 'Expiré' : 'Actif'
}

export const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`

/** Le refus des pages des admins, le même que sur leurs autres pages. */
export const ADMINS_ONLY = 'Cette page est réservée aux administrateurs.'
