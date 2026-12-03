import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { ApiError } from './errors'
import { PROGRESS_KEY } from './progress'
import type { components } from './schema'

export type Friends = components['schemas']['Friends']
export type Friend = components['schemas']['Friend']
export type FriendLeague = components['schemas']['FriendLeague']
export type FriendLeagueEntry = components['schemas']['FriendLeagueEntry']
export type FriendInvitation = components['schemas']['FriendInvitation']
export type CreatedFriendInvitation = components['schemas']['CreatedFriendInvitation']
export type FriendInvitationPreview = components['schemas']['FriendInvitationPreview']
export type AcceptedFriend = components['schemas']['AcceptedFriend']
export type DuoQuestBoard = components['schemas']['DuoQuestBoard']
export type DuoQuest = components['schemas']['DuoQuest']
export type DuoQuestKind = components['schemas']['DuoQuestKind']
export type DuoQuestKindInfo = components['schemas']['DuoQuestKindInfo']

/** Tout ce que l'écran « Amis » lit (ADR 0081) : une amitié de plus ou de moins rafraîchit les trois lectures. */
export const FRIENDS_KEY = ['friends']
const LIST_KEY = [...FRIENDS_KEY, 'list']
const LEAGUE_KEY = [...FRIENDS_KEY, 'league']
const DUO_QUESTS_KEY = [...FRIENDS_KEY, 'duo-quests']
const INVITATION_KEY = [...FRIENDS_KEY, 'invitation']

/** Les amis de l'utilisateur, la plus longue série à deux d'abord, chacun avec ses jours tenus de la semaine. */
export function useFriends() {
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: async () => {
      const { data, error, response } = await api.GET('/api/v1/me/friends')
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/** La ligue de la semaine : l'utilisateur et ses amis, classés sur leurs jours tenus. Aucune ligne sans ami. */
export function useFriendLeague() {
  return useQuery({
    queryKey: LEAGUE_KEY,
    queryFn: async () => {
      const { data, error, response } = await api.GET('/api/v1/me/friends/league')
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/** La quête à deux de la semaine, les propositions reçues, et ce qu'on peut proposer. */
export function useDuoQuests() {
  return useQuery({
    queryKey: DUO_QUESTS_KEY,
    queryFn: async () => {
      const { data, error, response } = await api.GET('/api/v1/me/duo-quests')
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/** Le lien d'invitation en cours : s'il marche, et jusqu'à quand. Jamais son jeton, que le serveur ne garde pas. */
export function useFriendInvitation() {
  return useQuery({
    queryKey: INVITATION_KEY,
    queryFn: async () => {
      const { data, error, response } = await api.GET('/api/v1/me/friend-invitation')
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
  })
}

/*
 * Le jeton d'un lien est un secret (ADR 0081) : il voyage dans le corps des requêtes, jamais dans une adresse du
 * serveur. Les trois appels qui le portent ne passent ni par `useQuery` ni par `useMutation`, dont le cache le
 * garderait plusieurs minutes après l'écran.
 */

/** Crée le lien d'invitation, ou remplace le précédent, qui cesse de marcher. Le jeton n'est rendu que cette fois. */
export async function createFriendInvitation(): Promise<CreatedFriendInvitation> {
  const { data, error, response } = await api.POST('/api/v1/me/friend-invitation')
  if (data === undefined) throw ApiError.from(response, error)
  return data
}

/** Dit qui invite, sans rien accepter. Un lien raté compte : dix par heure, puis 429. */
export async function checkFriendInvitation(token: string): Promise<FriendInvitationPreview> {
  const { data, error, response } = await api.POST('/api/v1/me/friend-invitation/checks', {
    body: { token },
  })
  if (data === undefined) throw ApiError.from(response, error)
  return data
}

/** Accepte une invitation : l'amitié est réciproque aussitôt. `created` est faux s'ils étaient déjà amis. */
export async function acceptFriendInvitation(token: string): Promise<AcceptedFriend> {
  const { data, error, response } = await api.POST('/api/v1/me/friends', { body: { token } })
  if (data === undefined) throw ApiError.from(response, error)
  return data
}

/** Révoque le lien d'invitation : il ne marche plus, les amitiés déjà ouvertes restent. */
export function useRevokeFriendInvitation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { error, response } = await api.DELETE('/api/v1/me/friend-invitation')
      if (!response.ok) throw ApiError.from(response, error)
    },
    onSuccess: () => queryClient.setQueryData<FriendInvitation>(INVITATION_KEY, { active: false }),
  })
}

/** Ce que l'écran sait du lien qu'il vient de créer : il marche, jusqu'à cette date. */
export function useInvitationCreated() {
  const queryClient = useQueryClient()
  return (created: CreatedFriendInvitation) =>
    queryClient.setQueryData<FriendInvitation>(INVITATION_KEY, {
      active: true,
      expiresAt: created.expiresAt,
    })
}

/** Relit les amis, la ligue et les quêtes : après une invitation acceptée, depuis l'écran qui ouvre un lien. */
export function useRefreshFriends() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: FRIENDS_KEY })
}

/** Retire un ami : l'amitié cesse pour les deux, sans prévenir, et leurs quêtes à deux partent avec elle. */
export function useRemoveFriend() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (friendshipId: string) => {
      const { error, response } = await api.DELETE('/api/v1/me/friends/{friendshipId}', {
        params: { path: { friendshipId } },
      })
      if (!response.ok) throw ApiError.from(response, error)
    },
    // Même après un refus : une amitié introuvable a été retirée par l'autre, et l'écran doit le montrer.
    onSettled: () => queryClient.invalidateQueries({ queryKey: FRIENDS_KEY }),
  })
}

/** Propose une quête à un ami, pour la semaine en cours. Elle engage aussitôt celui qui propose. */
export function useProposeDuoQuest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (proposal: { friendshipId: string; kind: DuoQuestKind }) => {
      const { data, error, response } = await api.POST('/api/v1/me/duo-quests', {
        body: proposal,
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: DUO_QUESTS_KEY }),
  })
}

/** Accepte la quête qu'un ami propose. Déjà atteinte, elle est terminée aussitôt, et son XP gagnée. */
export function useAcceptDuoQuest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (questId: string) => {
      const { data, error, response } = await api.PUT(
        '/api/v1/me/duo-quests/{questId}/acceptance',
        { params: { path: { questId } } },
      )
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: DUO_QUESTS_KEY })
      // Une quête terminée à l'acceptation rapporte son XP : l'en-tête la relit.
      void queryClient.invalidateQueries({ queryKey: PROGRESS_KEY, exact: true })
    },
  })
}

/** Annule sa proposition, refuse celle d'un ami, ou abandonne la quête en cours : elle s'efface pour les deux. */
export function useWithdrawDuoQuest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (questId: string) => {
      const { error, response } = await api.DELETE('/api/v1/me/duo-quests/{questId}', {
        params: { path: { questId } },
      })
      if (!response.ok) throw ApiError.from(response, error)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: DUO_QUESTS_KEY }),
  })
}
