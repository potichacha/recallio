import type { ReactNode } from 'react'
import { Rico, type RicoPose } from '../Rico'

/** Le disque derrière Rico et ses trois éclats, comme sur la planche `Vide` : un décor, aux couleurs des tokens. */
function Backdrop() {
  return (
    <svg aria-hidden="true" viewBox="0 0 210 190" className="absolute inset-0 size-full">
      <circle cx="105" cy="100" r="88" className="fill-brand-soft" />
      <circle cx="30" cy="40" r="10" className="fill-brand-line" />
      <circle cx="186" cy="56" r="7" className="fill-sun" />
      <path d="M176 150l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" className="fill-brand-line" />
    </svg>
  )
}

/**
 * Un écran qui n'a encore rien à montrer (ADR 0058) : une première visite, ou une liste vide. Rico dit à quoi sert
 * l'écran, et `children` porte l'action pour commencer, s'il y en a une.
 *
 * @param layout `block` pour une liste vide dans une page ; `page` quand tout l'écran est vide (planche `Vide`,
 *     ADR 0077) : Rico en grand sur son disque, un titre, puis ce que `children` apporte, sur toute la largeur
 */
export function EmptyState({
  title,
  text,
  pose = 'neutral',
  layout = 'block',
  children,
}: {
  title: string
  text?: string
  pose?: RicoPose
  layout?: 'block' | 'page'
  children?: ReactNode
}) {
  if (layout === 'page') {
    return (
      <div className="flex flex-col gap-4">
        <div className="mt-3 flex flex-col items-center gap-2 text-center">
          <div className="relative flex h-[11.875rem] w-[13.125rem] items-end justify-center pb-3">
            <Backdrop />
            <div className="relative">
              <Rico pose={pose} size={142} decorative />
            </div>
          </div>
          <h2 className="text-[1.75rem] leading-[1.1] font-black tracking-[-0.025rem]">{title}</h2>
          {text && (
            <p className="max-w-[18.75rem] text-[0.9375rem] leading-[1.4] font-bold text-ink-muted">
              {text}
            </p>
          )}
        </div>
        {children}
      </div>
    )
  }
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm">
      <Rico pose={pose} size={64} decorative />
      <div className="flex flex-1 flex-col items-start gap-2">
        <p className="font-bold">{title}</p>
        {text && <p className="text-sm text-ink-muted">{text}</p>}
        {children}
      </div>
    </div>
  )
}
