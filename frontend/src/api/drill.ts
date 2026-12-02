import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api } from './client'
import { ApiError } from './errors'
import type { components } from './schema'

export type DrillLevel = components['schemas']['DrillLevel']
export type DrillQuestion = components['schemas']['DrillQuestion']
export type DrillQuestions = components['schemas']['DrillQuestions']
export type DrillAnswer = components['schemas']['DrillAnswer']
export type DrillCorrection = components['schemas']['DrillCorrection']
export type DrillUsage = components['schemas']['DrillUsage']

/** Le code du 403 d'une réponse de trop, pour un compte sans Plus (ADR 0079). */
export const DRILL_DAILY_LIMIT_REACHED = 'review.drill-daily-limit-reached'

/** La clé du compteur du jour : utiliser un code « Plus » le fait relire (ADR 0079). */
export const DRILL_USAGE_KEY = ['drill-usage']

/** Ce qui fixe le tirage d'une séance (ADR 0078) : ses sujets, le poste visé, et la graine tirée à son départ. */
export type DrillDraw = { subjects: string[]; level: DrillLevel; seed: number }

/** Ce qu'il reste aujourd'hui sans Plus (ADR 0079) : `dailyLimit` et `remaining` sont absents avec Plus. */
export function useDrillUsage() {
  return useQuery({
    queryKey: DRILL_USAGE_KEY,
    // Chaque visite des réglages relit le compteur : une séance vient peut-être de le faire avancer.
    staleTime: 0,
    queryFn: async () => {
      const { data, error, response } = await api.GET('/api/v1/me/drill/usage')
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/**
 * Les questions d'une séance, page après page, dans l'ordre que fixe la graine (ADR 0078). Le serveur ne garde rien :
 * chaque page dit où reprendre (`nextOffset`), et le tirage ne s'arrête jamais.
 */
export function useDrillQuestions({ subjects, level, seed }: DrillDraw) {
  return useInfiniteQuery({
    queryKey: ['drill-questions', subjects, level, seed],
    // Une séance garde ses questions : recharger en revenant sur l'onglet changerait la question en cours.
    staleTime: Infinity,
    gcTime: 0,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error, response } = await api.GET('/api/v1/me/drill/questions', {
        params: { query: { subjects, level, seed, offset: pageParam } },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
    // Une page vide : aucune carte pour ces sujets et ce poste, il n'y a pas de suite à demander.
    getNextPageParam: (last) => (last.questions.length > 0 ? last.nextOffset : undefined),
  })
}

/**
 * Corrige une réponse, et la compte dans l'usage du jour (ADR 0079). Rejouée avec le même `requestId` après une
 * coupure, elle n'est comptée qu'une fois.
 */
export async function checkDrillAnswer(answer: DrillAnswer): Promise<DrillCorrection> {
  const { data, error, response } = await api.POST('/api/v1/me/drill/checks', { body: answer })
  if (data === undefined) throw ApiError.from(response, error)
  return data
}
