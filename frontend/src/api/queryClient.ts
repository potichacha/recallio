import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './errors'

/** Le nombre de nouvelles tentatives d'une lecture qui échoue : celui de TanStack Query. */
const MAX_RETRIES = 3

const HTTP_BAD_REQUEST = 400
const HTTP_SERVER_ERROR = 500
/**
 * Les refus qui peuvent passer au second essai : une session à renouveler, un serveur qui a mis trop de temps, une
 * limite de débit.
 */
const TRANSIENT_REFUSALS = [401, 408, 429]

/**
 * Faut-il redemander ce qui vient d'échouer ? Une panne (le réseau, une erreur du serveur) peut passer : on réessaie,
 * trois fois. Un refus du serveur ne passera pas en insistant : une page qui n'existe pas (404), qu'on n'a pas le droit
 * de voir (403), une demande invalide. Sans cette règle, l'écran « Sujet introuvable » attendait sept secondes derrière
 * une silhouette, le temps de trois essais perdus d'avance.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRIES) return false
  if (!(error instanceof ApiError)) return true
  const refused = error.status >= HTTP_BAD_REQUEST && error.status < HTTP_SERVER_ERROR
  return !refused || TRANSIENT_REFUSALS.includes(error.status)
}

/** Le cache des lectures de l'application, avec sa règle de nouvelle tentative. */
export function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: shouldRetry } } })
}
