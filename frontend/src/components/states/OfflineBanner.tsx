import { WifiSlash } from '@phosphor-icons/react'
import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

/** Vrai tant que le navigateur se dit hors ligne. Il peut se dire en ligne sans réseau réel : ce n'est qu'une aide. */
function useOffline() {
  return useSyncExternalStore(
    subscribe,
    () => !navigator.onLine,
    () => false,
  )
}

/**
 * Le bandeau « hors ligne » (ADR 0058), un seul pour toute l'application : il dit ce qui marche encore et ce qui ne
 * marche plus, et disparaît au retour du réseau. Il ne promet pas que les réponses partiront plus tard : ce n'est vrai
 * que si la page reste ouverte.
 *
 * Comme sur la planche `Chargement` (ADR 0077), c'est une bande sombre dans les deux thèmes, au pictogramme jaune : elle
 * prend les couleurs du code, qui ne changent pas de thème. Elle est en tête de page, au-dessus de l'en-tête, et ne
 * reste pas collée à l'écran : elle y recouvrirait la série, l'XP et l'avatar.
 */
export function OfflineBanner() {
  const offline = useOffline()
  if (!offline) return null
  return (
    <p
      role="status"
      className="flex items-center gap-2.5 border-b border-code-bar bg-code px-5 py-3 text-sm leading-[1.3] font-extrabold text-code-ink md:justify-center"
    >
      <WifiSlash weight="bold" aria-hidden className="size-[1.375rem] shrink-0 text-code-number" />
      Tu es hors ligne : ce qui est déjà ouvert reste lisible, mais il faut le réseau pour répondre.
    </p>
  )
}
