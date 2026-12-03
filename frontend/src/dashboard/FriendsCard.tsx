import { CaretRight, Users } from '@phosphor-icons/react'
import { Link } from 'react-router'

/**
 * L'entrée de l'écran « Amis » sur l'accueil (ADR 0081) : une ligne discrète, sous les deux portes. Elle ne lit rien du
 * serveur : elle est là dès l'ouverture, et rien ne bouge autour d'elle. Sur un ordinateur, le menu latéral y mène
 * aussi.
 */
export function FriendsCard() {
  return (
    <Link
      to="/friends"
      className="flex items-center gap-3 rounded-xl bg-surface px-3.5 py-2.5 shadow-float motion-safe:transition-transform motion-safe:duration-75 motion-safe:active:translate-y-1 xl:col-start-1"
    >
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-[0.8125rem] bg-sun-soft text-ink"
      >
        <Users weight="bold" className="size-6" />
      </span>
      <span className="flex flex-1 flex-col">
        <span className="font-black">Amis</span>
        <span className="text-[0.8125rem] font-bold text-ink-muted">
          Une série à deux, une quête, la ligue de la semaine
        </span>
      </span>
      <CaretRight weight="bold" aria-hidden className="size-5 shrink-0 text-ink-muted" />
    </Link>
  )
}
