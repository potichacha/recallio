import { EmptyState } from '../components/states/EmptyState'
import { LoadingState } from '../components/states/LoadingState'
import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useSession } from './session'
import { button } from '../components/ui/button'

/** Réserve une page aux utilisateurs connectés ; les autres sont invités à se connecter. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const session = useSession()
  const location = useLocation()

  if (session.status === 'loading') {
    return <LoadingState label="Chargement…" />
  }
  if (session.status === 'anonymous') {
    return (
      <EmptyState
        layout="page"
        heading="h1"
        pose="waving"
        title="Connexion requise"
        text="Connecte-toi pour accéder à cette page."
      >
        <button
          type="button"
          onClick={() => session.login(location.pathname + location.search)}
          className={button({ size: 'lg' })}
        >
          Se connecter
        </button>
      </EmptyState>
    )
  }
  return children
}
