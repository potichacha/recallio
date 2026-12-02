import { useQuery } from '@tanstack/react-query'
import { api } from './client'
import { ApiError } from './errors'
import type { components } from './schema'

export type Plus = components['schemas']['Plus']
export type AccessCodeOffer = components['schemas']['AccessCodeOffer']
export type AccessCodeRedemption = components['schemas']['AccessCodeRedemption']

/** La clé du droit « Plus » : l'écran qui vient d'utiliser un code y pose le droit que le serveur a rendu. */
export const PLUS_KEY = ['plus']

/** Le droit « Plus » de l'utilisateur (ADR 0079) : actif ou non, jusqu'à quand, et les jours qu'il reste. */
export function usePlus(enabled = true) {
  return useQuery({
    queryKey: PLUS_KEY,
    enabled,
    queryFn: async () => {
      const { data, error, response } = await api.GET('/api/v1/me/plus')
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/*
 * Un code est un secret (ADR 0079) : il voyage dans le corps de la requête, jamais dans l'adresse. Ces deux appels ne
 * passent pas par `useMutation`, dont le cache garderait le code plusieurs minutes après l'écran.
 */

/** Dit ce qu'un code donnerait, sans l'utiliser. Un essai raté compte : dix par heure, puis 429. */
export async function checkAccessCode(code: string): Promise<AccessCodeOffer> {
  const { data, error, response } = await api.POST('/api/v1/me/plus/access-code-checks', {
    body: { code },
  })
  if (data === undefined) throw ApiError.from(response, error)
  return data
}

/** Utilise un code : il ouvre le droit « Plus », ou le prolonge. Rejoué après une coupure, il rend un 409. */
export async function redeemAccessCode(code: string): Promise<AccessCodeRedemption> {
  const { data, error, response } = await api.POST('/api/v1/me/plus/redemptions', {
    body: { code },
  })
  if (data === undefined) throw ApiError.from(response, error)
  return data
}
