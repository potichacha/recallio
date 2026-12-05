import { NotFoundState } from '../components/states/NotFoundState'

/**
 * Une page des admins ouverte par un autre compte : le serveur a refusé, ou le profil n'a pas le rôle. Pas une panne,
 * rien à réessayer : l'écran le dit et ramène à l'accueil.
 */
export function AdminsOnly({
  message = 'Cette page est réservée aux administrateurs.',
}: {
  message?: string
}) {
  return (
    <div role="alert">
      <NotFoundState
        title="Page réservée"
        text={message}
        back={{ to: '/', label: 'Revenir à l’accueil' }}
      />
    </div>
  )
}
