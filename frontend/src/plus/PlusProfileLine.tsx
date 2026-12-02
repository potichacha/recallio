import { Link } from 'react-router'
import { usePlus } from '../api/plus'
import { TEXT_LINK } from '../legal/textLink'
import { PLUS_PATH, plusSummary } from './plusPath'

/**
 * La ligne « Recallio Plus » du profil (ADR 0079) : l'état du droit, et le lien vers l'écran « Plus ». Sa hauteur ne
 * dépend pas de ce qui est chargé : rien ne bouge en dessous quand l'état arrive. Si le droit ne se lit pas, la ligne
 * garde son lien, sans état.
 */
export function PlusProfileLine() {
  const plus = usePlus()
  return (
    <p className="flex min-h-11 max-w-md items-center gap-3 text-sm">
      <span className="flex flex-col gap-x-3 sm:flex-row">
        <span className="font-medium">Recallio Plus</span>
        <span className="text-ink-muted">{plus.data ? plusSummary(plus.data) : ''}</span>
      </span>
      <Link to={PLUS_PATH} className={`ml-auto flex min-h-11 shrink-0 items-center ${TEXT_LINK}`}>
        {plus.data?.active ? 'Voir mon Plus' : 'Découvrir Plus'}
      </Link>
    </p>
  )
}
