import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api, currentAccessToken } from './client'
import { ApiError } from './errors'
import type { components } from './schema'

export type LiveGame = components['schemas']['LiveGame']
export type LivePlayer = components['schemas']['LivePlayer']

const groupLiveKey = (groupId: string) => ['groups', groupId, 'live-games']

/** La partie ouverte du groupe, ou `null` s'il n'y en a pas. */
export function useGroupLiveGame(groupId: string) {
  return useQuery({
    queryKey: groupLiveKey(groupId),
    queryFn: async () => {
      const { data, error, response } = await api.GET('/api/v1/groups/{groupId}/live-games', {
        params: { path: { groupId } },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data[0] ?? null
    },
  })
}

/** Ouvre une partie dont l'utilisateur est l'hôte. */
export function useOpenLiveGame(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (subject: string) => {
      const { data, error, response } = await api.POST('/api/v1/groups/{groupId}/live-games', {
        params: { path: { groupId } },
        body: { subject },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
    // Refusée parce qu'une partie existe déjà : la liste la montrera. Pas après un succès : la liste rechargée
    // remplacerait le formulaire, démonté avant d'avoir conduit l'hôte à sa salle d'attente.
    onError: () => queryClient.invalidateQueries({ queryKey: groupLiveKey(groupId) }),
  })
}

export type LiveRound = components['schemas']['LiveRound']
export type LiveStanding = components['schemas']['LiveStanding']
export type LiveGameResult = components['schemas']['LiveGameResult']

/** Les dernières parties finies du groupe, avec leur classement. */
export function useGroupLiveResults(groupId: string) {
  return useQuery({
    queryKey: [...groupLiveKey(groupId), 'results'],
    queryFn: async () => {
      const { data, error, response } = await api.GET(
        '/api/v1/groups/{groupId}/live-games/results',
        {
          params: { path: { groupId } },
        },
      )
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/**
 * L'hôte démarre la partie. Rien à mettre en cache : le nouvel état arrive par le WebSocket, à tous les joueurs à la
 * fois.
 */
export function useStartLiveGame(gameId: string) {
  return useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.POST('/api/v1/live-games/{gameId}/start', {
        params: { path: { gameId } },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/** La réponse à la question en cours ; la correction arrive par le WebSocket, à la fin de la question. */
export function useAnswerLiveQuestion(gameId: string) {
  return useMutation({
    mutationFn: async ({
      question,
      selectedChoices,
    }: {
      question: number
      selectedChoices: number[]
    }) => {
      const { data, error, response } = await api.POST('/api/v1/live-games/{gameId}/answers', {
        params: { path: { gameId } },
        body: { question, selectedChoices },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

export type CodeGameSettingsRequest = components['schemas']['CodeGameSettingsRequest']
export type CodeGameLookup = components['schemas']['CodeGameLookup']
export type PlayerColor = components['schemas']['PlayerColor']

/** Ouvre une partie à code dont l'utilisateur est l'hôte (ADR 0080) : elle attend ses joueurs, avec son code. */
export function useOpenCodeGame() {
  return useMutation({
    mutationFn: async (settings: CodeGameSettingsRequest) => {
      const { data, error, response } = await api.POST('/api/v1/code-games', { body: { settings } })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/**
 * Ce qu'un code désigne, sans rejoindre la partie. Un code n'est demandé qu'une fois : un code raté compte parmi les
 * essais du compte (ADR 0080), et le redemander en gaspillerait un autre.
 *
 * @param code les six chiffres, ou rien tant que la saisie est incomplète
 */
export function useCodeGameLookup(code: string | undefined) {
  return useQuery({
    queryKey: ['code-games', 'lookups', code],
    enabled: code !== undefined,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      const { data, error, response } = await api.POST('/api/v1/code-games/lookups', {
        body: { code: code ?? '' },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/** Prend une place dans la partie de ce code, avec un pseudo et une couleur. */
export function useJoinCodeGame() {
  return useMutation({
    mutationFn: async (join: { code: string; displayName?: string; color?: PlayerColor }) => {
      const { data, error, response } = await api.POST('/api/v1/code-games/joins', { body: join })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/** L'hôte change les réglages en salle d'attente ; le nouvel état arrive aussi par le WebSocket, à tous. */
export function useUpdateCodeGameSettings(gameId: string) {
  return useMutation({
    mutationFn: async (settings: CodeGameSettingsRequest) => {
      const { data, error, response } = await api.PUT('/api/v1/live-games/{gameId}/settings', {
        params: { path: { gameId } },
        body: settings,
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/** L'hôte passe à la réponse sans attendre la fin du chrono ; la correction arrive par le WebSocket. */
export function useRevealLiveQuestion(gameId: string) {
  return useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.POST('/api/v1/live-games/{gameId}/reveal', {
        params: { path: { gameId } },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/** L'hôte d'une partie finie en ouvre une autre, où chaque joueur a déjà sa place. */
export function useRematchCodeGame(gameId: string) {
  return useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.POST('/api/v1/live-games/{gameId}/rematch', {
        params: { path: { gameId } },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/**
 * Codes de fermeture envoyés par le serveur (ADR 0021) : il refuse la connexion, ou la salle d'attente d'une partie à
 * code a expiré (ADR 0080).
 */
export const LIVE_CLOSE = { NOT_FOUND: 4404, CONFLICT: 4409, EXPIRED: 4410 } as const

/** Une connexion fermée garde le dernier état reçu : l'écran sait quelle partie il montrait. */
export type LiveConnection =
  | { status: 'connecting' }
  | { status: 'open'; game: LiveGame }
  | { status: 'closed'; code: number; reason: string; game?: LiveGame }

type LiveEvent = { type: 'game'; game: LiveGame }

/**
 * Le WebSocket d'une partie. Un navigateur ne peut pas ajouter d'en-tête `Authorization` à un WebSocket : le jeton
 * voyage dans le sous-protocole, que le serveur replace en en-tête (mécanisme de Quarkus WebSockets Next).
 * Pour se reconnecter, le composant qui l'utilise est remonté (une `key` qui change).
 */
export function useLiveGameSocket(gameId: string): LiveConnection {
  const [connection, setConnection] = useState<LiveConnection>({ status: 'connecting' })

  useEffect(() => {
    let socket: WebSocket | undefined
    // Une connexion remplacée (démontage, reconnexion) ne doit plus toucher à l'état affiché.
    let current = true
    void currentAccessToken().then((token) => {
      if (!current) return
      const protocols = token
        ? [
            'bearer-token-carrier',
            encodeURIComponent(`quarkus-http-upgrade#Authorization#Bearer ${token}`),
          ]
        : []
      socket = new WebSocket(liveSocketUrl(gameId), protocols)
      socket.onmessage = (message: MessageEvent<string>) => {
        const event = JSON.parse(message.data) as LiveEvent
        if (current && event.type === 'game') setConnection({ status: 'open', game: event.game })
      }
      socket.onclose = (closed) => {
        if (!current) return
        setConnection((last) => ({
          status: 'closed',
          code: closed.code,
          reason: closed.reason,
          game: last.status === 'connecting' ? undefined : last.game,
        }))
      }
    })
    return () => {
      current = false
      socket?.close()
    }
  }, [gameId])

  return connection
}

function liveSocketUrl(gameId: string) {
  const origin = globalThis.location.origin.replace(/^http/, 'ws')
  return `${origin}/api/v1/live/${gameId}`
}
