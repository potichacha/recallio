import { ArrowClockwise } from '@phosphor-icons/react'
import { Rico } from '../Rico'
import { button } from '../ui/button'
import { heading as headingRecipe } from '../ui/typography'

/** Le disque derrière Rico, son éclair et sa pastille, comme sur la planche `Erreur` : un décor, aux tokens du danger. */
function Backdrop() {
  return (
    <svg aria-hidden="true" viewBox="0 0 210 190" className="absolute inset-0 size-full">
      <circle cx="105" cy="100" r="88" className="fill-danger-soft" />
      <path
        d="M168 34l-10 18h12l-10 18"
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-danger"
      />
      <circle cx="34" cy="52" r="8" className="fill-danger-line" />
    </svg>
  )
}

/**
 * Un écran ou un bloc qui n'a pas pu charger (ADR 0058) : ce qui n'a pas marché, et de quoi réessayer sans recharger
 * la page ni perdre ce qui est déjà affiché. Pour une panne, pas pour une erreur métier (« Sujet introuvable »), qui
 * garde son message et son lien de retour.
 *
 * @param layout `block` pour un bloc d'une page qui, elle, s'est affichée ; `page` quand tout l'écran a échoué (planche
 *     `Erreur`, ADR 0077) : Rico surpris sur son disque, « Ça n’a pas chargé », le message, puis « Réessayer » et le
 *     retour à l'accueil, sur toute la largeur
 * @param heading le niveau du titre d'un écran en échec : `h1` quand la page n'a rien affiché d'autre, pas même son
 *     titre
 */
export function ErrorState({
  message,
  onRetry,
  layout = 'block',
  heading = 'h2',
}: {
  message: string
  onRetry?: () => void
  layout?: 'block' | 'page'
  heading?: 'h1' | 'h2'
}) {
  if (layout === 'page') {
    const Heading = heading
    return (
      <div role="alert" className="mx-auto flex w-full max-w-md flex-col gap-6">
        <div className="mt-3 flex flex-col items-center gap-2.5 text-center">
          <div className="relative flex h-[11.875rem] w-[13.125rem] items-end justify-center pb-3">
            <Backdrop />
            <div className="relative">
              <Rico pose="surprised" size={142} decorative />
            </div>
          </div>
          <Heading className={headingRecipe()}>Ça n’a pas chargé</Heading>
          <p className="max-w-[18.125rem] text-[0.9375rem] leading-[1.4] font-bold text-ink-muted">
            {message}
          </p>
        </div>
        <div className="flex flex-col gap-3.5">
          {onRetry && (
            <button type="button" onClick={onRetry} className={button({ size: 'lg' })}>
              <ArrowClockwise weight="bold" aria-hidden className="size-5" />
              Réessayer
            </button>
          )}
          {/* Un vrai lien : il marche aussi quand c'est le code de la page qui n'a pas chargé. */}
          <a href="/" className={button({ variant: 'ghost' })}>
            Revenir à l’accueil
          </a>
        </div>
      </div>
    )
  }
  return (
    <div
      role="alert"
      className="flex items-center gap-3 rounded-2xl border-2 border-danger-line bg-danger-soft p-4"
    >
      <Rico pose="surprised" size={64} decorative />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
        <p className="font-extrabold">{message}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className={button({ variant: 'secondary', size: 'sm' })}
          >
            Réessayer
          </button>
        )}
      </div>
    </div>
  )
}
