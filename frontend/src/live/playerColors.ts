import type { PlayerColor } from '../api/live'

/**
 * Les six couleurs d'un joueur (ADR 0080), une liste fermée : la pastille de chacune et son initiale, lisibles dans les
 * deux thèmes et sur l'écran sombre d'une partie. Le nom du joueur est toujours écrit à côté : la couleur n'aide qu'à
 * le retrouver.
 */
export const PLAYER_COLORS: { color: PlayerColor; label: string; style: string }[] = [
  { color: 'VIOLET', label: 'Violet', style: 'bg-brand text-on-brand' },
  { color: 'GREEN', label: 'Vert', style: 'bg-success text-on-success' },
  { color: 'BLUE', label: 'Bleu', style: 'bg-info text-on-info' },
  { color: 'ORANGE', label: 'Orange', style: 'bg-player-orange text-surface' },
  { color: 'RED', label: 'Rouge', style: 'bg-danger text-surface' },
  { color: 'NIGHT', label: 'Nuit', style: 'bg-ink text-surface' },
]

export const DEFAULT_PLAYER_COLOR: PlayerColor = 'VIOLET'

export function colorStyle(color: PlayerColor | undefined): string {
  return (PLAYER_COLORS.find((option) => option.color === color) ?? PLAYER_COLORS[0]).style
}
