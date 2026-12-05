import { X } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { SegmentedProgress } from '../components/ui/SegmentedProgress'

/**
 * L'en-tête d'une leçon (ADR 0077), sur ses pages comme sur ses questions : la croix qui la quitte, et sa progression
 * en segments. Un lecteur d'écran lit la position dans le nom de l'image ; sur un écran large, elle s'écrit aussi.
 *
 * @param quitTo où mène la croix
 * @param quitLabel ce que dit la croix à un lecteur d'écran : l'essai sans compte reprend cet en-tête
 * @param position « Page 2 sur 4 », ou « Question 3 sur 8 »
 * @param total le nombre de pages, ou de questions
 * @param done celles qui sont faites
 * @param current le rang, à partir de zéro, de celle où l'on en est
 * @param written vrai pour écrire aussi la position à côté des segments, sur un écran large
 */
export function LessonHeader({
  quitTo,
  quitLabel = 'Quitter la leçon',
  position,
  total,
  done,
  current,
  written = false,
}: {
  quitTo: string
  quitLabel?: string
  position: string
  total: number
  done: number
  current: number
  written?: boolean
}) {
  return (
    <header className="flex items-center gap-3 md:gap-4">
      <Link
        to={quitTo}
        aria-label={quitLabel}
        className="-ml-2.5 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-surface-muted"
      >
        <X weight="bold" aria-hidden className="size-6" />
      </Link>
      <div className={`flex flex-1 ${written ? 'md:max-w-lg' : ''}`}>
        <SegmentedProgress total={total} filled={done} current={current} label={position} />
      </div>
      {written && (
        <span
          aria-hidden="true"
          className="hidden text-[0.9375rem] font-black text-ink-soft md:inline"
        >
          {position}
        </span>
      )}
    </header>
  )
}
