import { createContext, useContext, useLayoutEffect } from 'react'

/**
 * Ce qu'une page demande à la mise en page (ADR 0050) : le mode concentration masque la barre de navigation pendant une
 * session, un duel ou un examen ; le mode large donne de la place au Tour, en deux colonnes. La page publique (ADR 0077)
 * demande `hero` : sur un téléphone, l'en-tête se pose sur son bloc d'accroche, à la couleur de la marque.
 */
export type LayoutMode = { focus: boolean; wide: boolean; hero: boolean }

export const DEFAULT_LAYOUT_MODE: LayoutMode = { focus: false, wide: false, hero: false }

export const LayoutModeContext = createContext<(mode: LayoutMode) => void>(() => {})

/**
 * Demande un mode de mise en page tant que la page est affichée ; il est rendu en la quittant. Le mode est posé avant
 * que l'écran ne soit peint : la page ne change pas de largeur sous les yeux (stabilité mesurée, ADR 0058).
 */
export function useLayoutMode({ focus = false, wide = false, hero = false }: Partial<LayoutMode>) {
  const setMode = useContext(LayoutModeContext)
  useLayoutEffect(() => {
    setMode({ focus, wide, hero })
    return () => setMode(DEFAULT_LAYOUT_MODE)
  }, [setMode, focus, wide, hero])
}
