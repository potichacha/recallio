import { ArrowClockwise } from '@phosphor-icons/react'
import { useEffect } from 'react'
import { Link, useRouteError } from 'react-router'
import { captureError } from '../monitoring/monitoring'
import { Rico } from './Rico'
import { EmptyState } from './states/EmptyState'
import { button } from './ui/button'
import { heading, lead } from './ui/typography'
import { useNoIndex } from './useNoIndex'

/**
 * Le filet d'une page (audit de novembre 2026, élément 8) : une erreur JavaScript, ou le code d'une page qui ne se
 * télécharge pas, affiche un message et de quoi repartir, au lieu d'un écran blanc. La navigation reste en place.
 * L'écran est celui de la planche `Erreur` (ADR 0077) : Rico surpris, le message, puis les deux façons de repartir.
 */
export function PageError() {
  const error = useRouteError()
  // Une fois par erreur, et non à chaque rendu : dans la console, pour qui l'ouvre, et dans Sentry s'il est allumé
  // (ADR 0070).
  useEffect(() => {
    console.error(error)
    captureError(error)
  }, [error])
  return (
    <section role="alert" className="mx-auto flex w-full max-w-md flex-col gap-6">
      <div className="mt-3 flex flex-col items-center gap-2.5 text-center">
        <div className="relative flex h-[11.875rem] w-[13.125rem] items-end justify-center pb-3">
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
          <div className="relative">
            <Rico pose="surprised" size={142} decorative />
          </div>
        </div>
        <h1 className={heading()}>Quelque chose s’est mal passé</h1>
        <p className={`max-w-[18.75rem] ${lead()} text-ink-muted`}>
          Cette page n’a pas pu s’afficher. Ta progression est enregistrée : recharge la page, ou
          reviens à l’accueil.
        </p>
      </div>
      <div className="flex flex-col gap-3.5">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className={button({ size: 'lg' })}
        >
          <ArrowClockwise weight="bold" aria-hidden className="size-5" />
          Recharger
        </button>
        {/* Un vrai lien, qui recharge l'application : le routeur lui-même a pu échouer. */}
        <a href="/" className={button({ variant: 'ghost' })}>
          Revenir à l’accueil
        </a>
      </div>
    </section>
  )
}

/** Le dernier filet, quand c'est la navigation elle-même qui a échoué : la même aide, sans elle. */
export function AppError() {
  return (
    <main className="min-h-dvh bg-canvas px-4 pt-10 pb-10 text-ink">
      <PageError />
    </main>
  )
}

/** Une adresse qui ne mène à aucune page : les moteurs de recherche ne l'indexent pas. */
export function NotFoundPage() {
  useNoIndex()
  return (
    <EmptyState
      layout="page"
      heading="h1"
      pose="thinking"
      title="Page introuvable"
      text="Cette adresse ne mène nulle part."
    >
      <Link to="/" className={button({ size: 'lg' })}>
        Revenir à l’accueil
      </Link>
    </EmptyState>
  )
}
