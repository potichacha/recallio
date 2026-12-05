import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { ApiError } from './errors'
import type { components } from './schema'

export type RankedOverview = components['schemas']['RankedOverview']
export type SubjectRank = components['schemas']['SubjectRank']
export type Rank = components['schemas']['Rank']
export type Tier = Rank['tier']
export type Duel = components['schemas']['Duel']
export type DuelTurn = components['schemas']['DuelTurn']
export type DuelQuestion = components['schemas']['DuelQuestion']
export type DuelAnswerResult = components['schemas']['DuelAnswerResult']
export type DuelSummary = components['schemas']['DuelSummary']
export type DuelResult = components['schemas']['DuelResult']
export type DuelLeagueChange = components['schemas']['DuelLeagueChange']
export type RankedLadder = components['schemas']['RankedLadder']
export type RankedLadderRow = components['schemas']['RankedLadderRow']
export type RankedLadderMine = components['schemas']['RankedLadderMine']

const RANKED_KEY = ['ranked']
const duelKey = (id: string) => [...RANKED_KEY, 'duel', id]

/** Le rang de chaque sujet suivi, le placement et les insignes de saison (ADR 0046). */
export function useRankedOverview() {
  return useQuery({
    queryKey: [...RANKED_KEY, 'overview'],
    queryFn: async () => {
      const { data, error, response } = await api.GET('/api/v1/me/ranked')
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/** Les derniers duels d'un sujet, les plus récents d'abord, avec leur variation de points de ligue (ADR 0083). */
export function useMyDuels(subject: string | undefined) {
  return useQuery({
    queryKey: [...RANKED_KEY, 'duels', subject],
    enabled: subject !== undefined,
    queryFn: async () => {
      const { data, error, response } = await api.GET('/api/v1/me/ranked/duels', {
        params: { query: { subject } },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/** Les lignes d'une page de l'échelle, et la ligne où le serveur arrête de la servir (ADR 0083). */
export const LADDER_PAGE_SIZE = 20
export const LADDER_DEPTH = 1000

/**
 * L'échelle d'un sujet pour la saison en cours (ADR 0083), page après page : chaque page rend aussi la place de celui
 * qui lit. Il n'y a plus de page à demander quand tous les joueurs classés sont affichés, ou à la millième ligne.
 */
export function useRankedLadder(subject: string) {
  return useInfiniteQuery({
    queryKey: [...RANKED_KEY, 'ladder', subject],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error, response } = await api.GET('/api/v1/ranked/ladders/{subject}', {
        params: { path: { subject }, query: { page: pageParam, size: LADDER_PAGE_SIZE } },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
    getNextPageParam: (last) => {
      const shown = (last.page + 1) * last.size
      const full = last.rows.length === last.size
      return full && shown < Math.min(last.players, LADDER_DEPTH) ? last.page + 1 : undefined
    },
  })
}

/** Le classé a bougé (un duel vient d'être réglé) : les rangs, les derniers duels et l'échelle sont à relire. */
export function useRefreshRanked() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all(
      ['overview', 'duels', 'ladder'].map((part) =>
        queryClient.invalidateQueries({ queryKey: [...RANKED_KEY, part] }),
      ),
    )
}

/**
 * Un duel. En attente de l'adversaire, il se relit régulièrement : souvent en direct, de loin en loin en asynchrone.
 */
export function useDuel(id: string) {
  return useQuery({
    queryKey: duelKey(id),
    queryFn: async () => {
      const { data, error, response } = await api.GET('/api/v1/ranked/duels/{id}', {
        params: { path: { id } },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
    refetchInterval: (query) => {
      const duel = query.state.data
      if (!duel || duel.status === 'FINISHED' || duel.status === 'EXPIRED') return false
      return duel.mode === 'LIVE' ? 2_000 : 15_000
    },
  })
}

/** Cherche un duel asynchrone : le sien, un duel ouvert, ou un nouveau. */
export function useFindDuel() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (subject: string) => {
      const { data, error, response } = await api.POST('/api/v1/ranked/duels', {
        body: { subject },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...RANKED_KEY, 'duels'] }),
  })
}

/** Entre dans la file du direct, ou s'y signale : à rappeler toutes les quelques secondes. */
export function useQueueLive() {
  return useMutation({
    mutationFn: async (subject: string) => {
      const { data, error, response } = await api.POST('/api/v1/ranked/live-queue', {
        body: { subject },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

export function useLeaveLive() {
  return useMutation({
    mutationFn: async () => {
      const { error, response } = await api.DELETE('/api/v1/ranked/live-queue')
      if (!response.ok) throw ApiError.from(response, error)
    },
  })
}

/** La question suivante, servie une seule fois par le serveur. */
export function useNextQuestion(id: string) {
  return useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.POST('/api/v1/ranked/duels/{id}/next', {
        params: { path: { id } },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

export function useAnswerDuel(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (answer: components['schemas']['DuelAnswerRequest']) => {
      const { data, error, response } = await api.POST('/api/v1/ranked/duels/{id}/answers', {
        params: { path: { id } },
        body: answer,
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
    onSuccess: (result) => {
      if (result.finished) return queryClient.invalidateQueries({ queryKey: duelKey(id) })
    },
  })
}
