import type { PlayerColor } from '../api/live'
import { colorStyle } from './playerColors'

const SIZES = {
  sm: 'size-8 text-[0.8125rem]',
  md: 'size-9 text-sm',
  lg: 'size-[3.25rem] text-xl',
  xl: 'size-[3.75rem] text-[1.375rem]',
}

/** La pastille d'un joueur : son initiale sur sa couleur. Décorative : son nom est écrit à côté. */
export function PlayerAvatar({
  name,
  color,
  size = 'md',
  className = '',
}: {
  name: string
  color: PlayerColor | undefined
  size?: keyof typeof SIZES
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full font-black ${SIZES[size]} ${colorStyle(color)} ${className}`}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  )
}
