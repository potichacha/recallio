import { ArrowCounterClockwise } from '@phosphor-icons/react'

/** « Réinitialiser », dans la barre d'un programme du Tour : il rend le code de la page. */
export function ResetButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Réinitialiser"
      title="Réinitialiser"
      className="flex size-11 shrink-0 items-center justify-center rounded-full text-code-muted hover:text-code-ink focus-visible:outline-code-ink"
    >
      <ArrowCounterClockwise weight="bold" aria-hidden className="size-5" />
    </button>
  )
}
