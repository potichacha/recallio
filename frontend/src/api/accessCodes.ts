import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import { ApiError } from './errors'
import type { components } from './schema'

export type AccessCodeBatch = components['schemas']['AccessCodeBatch']
export type AccessCodeBatchDetail = components['schemas']['AccessCodeBatchDetail']
export type NewAccessCodeBatch = components['schemas']['NewAccessCodeBatch']
export type CreatedAccessCodeBatch = components['schemas']['CreatedAccessCodeBatch']

const BATCHES_KEY = ['admin-access-code-batches']

/** Un refus (403) ou une absence (404) ne changera pas en réessayant : sans cela, l'écran attend plusieurs secondes. */
const retryServerErrors = (failureCount: number, error: Error) =>
  failureCount < 3 && !(error instanceof ApiError && error.status < 500)

/** Les lots de codes d'accès, le plus récent d'abord, pour un admin (ADR 0079). */
export function useAccessCodeBatches(page: number) {
  return useQuery({
    queryKey: [...BATCHES_KEY, 'page', page],
    queryFn: async () => {
      const { data, error, response } = await api.GET('/api/v1/admin/access-code-batches', {
        params: { query: { page } },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
    retry: retryServerErrors,
  })
}

/** Un lot et ses codes, reconnus à leurs derniers caractères : le code lui-même n'est gardé nulle part. */
export function useAccessCodeBatch(id: string) {
  return useQuery({
    queryKey: [...BATCHES_KEY, 'batch', id],
    queryFn: async () => {
      const { data, error, response } = await api.GET('/api/v1/admin/access-code-batches/{id}', {
        params: { path: { id } },
      })
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
    retry: retryServerErrors,
  })
}

/**
 * Crée un lot, et rend ses codes cette seule fois. Ce n'est pas un `useMutation` : son cache garderait les codes après
 * l'écran. Celui qui appelle les garde dans son état, le temps de les montrer, et fait relire la liste avec
 * {@link useRefreshAccessCodeBatches}.
 */
export async function createAccessCodeBatch(
  batch: NewAccessCodeBatch,
): Promise<CreatedAccessCodeBatch> {
  const { data, error, response } = await api.POST('/api/v1/admin/access-code-batches', {
    body: batch,
  })
  if (data === undefined) throw ApiError.from(response, error)
  return data
}

/** Fait relire les lots, après une création. */
export function useRefreshAccessCodeBatches() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: BATCHES_KEY })
}

/** Révoque un lot : ses codes encore libres ne marchent plus, les droits déjà ouverts restent. */
export function useRevokeAccessCodeBatch() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error, response } = await api.PUT(
        '/api/v1/admin/access-code-batches/{id}/revocation',
        { params: { path: { id } } },
      )
      if (data === undefined) throw ApiError.from(response, error)
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BATCHES_KEY }),
  })
}
