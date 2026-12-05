import type { ReactNode } from 'react'

/** Un groupe de choix exclusifs, présentés comme des pastilles : le sujet, la durée d'une session... */
export function Choices({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-[0.9375rem] font-black">{legend}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  )
}

/**
 * Un choix parmi d'autres : un bouton radio, présenté comme le segment des maquettes (ADR 0077). Choisi, il prend un
 * contour plus épais et un fond doux : l'épaisseur du contour, pas la seule couleur, dit lequel l'est. Il fait 44 px
 * de haut, et son contour de focus est celui de toute l'application.
 */
export function Chip({
  name,
  checked,
  onChange,
  children,
}: {
  name: string
  checked: boolean
  onChange: () => void
  children: ReactNode
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border-2 border-line-strong bg-surface px-3.5 text-[0.9375rem] font-extrabold text-ink has-checked:border-[3px] has-checked:border-brand has-checked:bg-brand-soft has-checked:font-black has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      {children}
    </label>
  )
}
