import { Navigate } from 'react-router'
import { LoadingState } from '../components/states/LoadingState'
import { NotFoundState } from '../components/states/NotFoundState'
import { useSession } from '../auth/session'

/** Retour du fournisseur d'identité : la bibliothèque OIDC échange le code, puis on rouvre la page demandée. */
export function AuthCallbackPage() {
  const session = useSession()

  if (session.status === 'authenticated') {
    return <Navigate to={session.returnTo ?? '/'} replace />
  }
  if (session.status === 'anonymous') {
    return (
      <NotFoundState
        title="Connexion impossible"
        text={session.error ?? 'La connexion n’a pas abouti. Tu peux réessayer depuis l’accueil.'}
        back={{ to: '/', label: 'Retour à l’accueil' }}
      />
    )
  }
  return <LoadingState label="Connexion…" />
}
