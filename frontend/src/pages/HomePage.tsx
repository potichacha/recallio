import { lazy, Suspense } from 'react'
import { RequireFollowedSubjects } from '../auth/RequireFollowedSubjects'
import { useSession } from '../auth/session'
import { useLayoutMode } from '../components/layoutMode'
import { PageLoading } from '../components/PageLoading'

// Un visiteur ne télécharge pas le tableau de bord, ni un utilisateur connecté la page publique.
const DashboardPage = lazy(() =>
  import('../dashboard/DashboardPage').then((module) => ({ default: module.DashboardPage })),
)
const LandingPage = lazy(() =>
  import('./LandingPage').then((module) => ({ default: module.LandingPage })),
)

/** Accueil : le tableau de bord pour un utilisateur connecté (après le choix de ses sujets), la page publique sinon. */
export function HomePage() {
  const session = useSession()
  // L'accueil est large pour tous, dès le premier affichage : la page ne change pas de largeur quand son code arrive.
  // Pour un visiteur, l'en-tête d'un téléphone se pose sur le bloc d'accroche de la page publique.
  useLayoutMode({ wide: true, hero: session.status === 'anonymous' })
  if (session.status === 'loading') return <PageLoading />
  return (
    <Suspense fallback={<PageLoading />}>
      {session.status === 'authenticated' ? (
        <RequireFollowedSubjects>
          <DashboardPage />
        </RequireFollowedSubjects>
      ) : (
        <LandingPage />
      )}
    </Suspense>
  )
}
