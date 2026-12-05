const STORAGE_KEY = 'recallio.seen-promotions'

/** Les duels retenus : les promotions récentes, pas tout l'historique. */
const KEPT = 30

function load(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(stored) ? stored.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

/**
 * L'écran de la promotion ne s'ouvre qu'une fois par duel : rouvrir ce duel depuis « Derniers duels » mène droit à son
 * résultat. Retenu sur l'appareil, par commodité ; sans stockage, la promotion se fête de nouveau, rien de plus.
 */
export function promotionSeen(duelId: string): boolean {
  return load().includes(duelId)
}

export function rememberPromotion(duelId: string) {
  try {
    const seen = load().filter((id) => id !== duelId)
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...seen, duelId].slice(-KEPT)))
  } catch {
    // Stockage indisponible : l'écran de la promotion reviendra à la prochaine visite de ce duel.
  }
}
