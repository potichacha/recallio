import { LoadingState } from './states/LoadingState'

/**
 * Ce qu'affiche le layout le temps de télécharger le code d'une page, à l'ouverture de l'application. Il tient la
 * hauteur de l'écran : le pied de page reste dessous, et ne saute pas quand la page arrive (stabilité, ADR 0058).
 */
export function PageLoading() {
  return (
    <div className="min-h-dvh">
      <LoadingState label="Chargement…" />
    </div>
  )
}
