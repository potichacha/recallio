import { CaretLeft, Lightning } from '@phosphor-icons/react'
import { Link, useLocation } from 'react-router'
import { usePlus, type Plus } from '../api/plus'
import { Rico } from '../components/Rico'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { card } from '../components/ui/card'
import { eyebrow, heading } from '../components/ui/typography'
import { ACCESS_CODE_PATH, days, formatPlusEnd, originOf } from './plusPath'

/** Le bandeau de l'écran : le retour, Rico couronné sur son disque, et le titre. Il ne dépend d'aucune donnée. */
function PlusBanner({ back }: { back: string }) {
  return (
    <header className="relative -mx-4 -mt-2 overflow-hidden rounded-b-3xl bg-hero px-5 pt-3 pb-5 text-on-hero shadow-hero md:mx-0 md:mt-0 md:rounded-3xl md:px-7">
      <div aria-hidden="true" className="absolute top-1.5 -right-1.5">
        <svg viewBox="0 0 170 170" className="size-[10.625rem]">
          <circle cx="95" cy="88" r="78" className="fill-hero-shade" />
          <circle cx="95" cy="88" r="58" className="fill-sun" />
        </svg>
      </div>
      <div aria-hidden="true" className="absolute top-8 right-4">
        <Rico pose="crown" size={112} decorative />
      </div>
      <Link
        to={back}
        aria-label="Retour"
        className="relative -ml-2.5 flex size-11 items-center justify-center rounded-full"
      >
        <CaretLeft weight="bold" aria-hidden className="size-6" />
      </Link>
      <p className={`relative mt-2 ${eyebrow()} text-on-hero-muted`}>Recallio Plus</p>
      <h1 className={`relative mt-1.5 max-w-[12.5rem] md:max-w-xs ${heading()} text-[1.875rem]`}>
        Prépare ton entretien à fond
      </h1>
    </header>
  )
}

/** Ce que Plus apporte aujourd'hui, et rien d'autre (ADR 0077, 0079) : la révision intensive sans limite du jour. */
function Benefits({ active }: { active: boolean }) {
  return (
    <section aria-labelledby="plus-benefits" className={`flex flex-col gap-3 ${card()}`}>
      <h2 id="plus-benefits" className="sr-only">
        Ce que Plus apporte
      </h2>
      <p className="flex items-center gap-3 text-[0.9375rem] font-extrabold">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-info-soft">
          <Lightning weight="fill" aria-hidden className="size-5 text-info" />
        </span>
        Révision intensive illimitée
      </p>
      <p className="text-sm leading-[1.4] font-bold text-ink-muted">
        {active
          ? 'Autant de questions corrigées que tu veux, chaque jour.'
          : 'Sans Plus, elle s’arrête chaque jour après tes questions gratuites.'}
      </p>
    </section>
  )
}

/** Le droit d'un compte qui a eu Plus : actif, jusqu'à quand et pour combien de jours ; ou terminé, et depuis quand. */
function PlusStatus({ plus }: { plus: Plus }) {
  if (!plus.endsAt) return null
  if (plus.active) {
    return (
      <section
        aria-labelledby="plus-status"
        className="flex flex-col gap-1 rounded-2xl bg-success-soft p-4.5"
      >
        <h2 id="plus-status" className={`${eyebrow()} text-success-strong`}>
          Plus est actif
        </h2>
        <p className={heading({ size: 'md' })}>Jusqu’au {formatPlusEnd(plus.endsAt)}</p>
        <p className="text-[0.9375rem] font-bold text-ink-soft">
          Il te reste {days(plus.daysLeft)}.
        </p>
      </section>
    )
  }
  return (
    <section aria-labelledby="plus-status" className={`flex flex-col gap-1 ${card()}`}>
      <h2 id="plus-status" className={`${eyebrow()} text-ink-muted`}>
        Ton Plus est terminé
      </h2>
      <p className={heading({ size: 'md' })}>Depuis le {formatPlusEnd(plus.endsAt)}</p>
      <p className="text-[0.9375rem] font-bold text-ink-soft">
        Tu n’as rien perdu : la révision intensive a retrouvé sa limite du jour. Un nouveau code
        rouvre Plus.
      </p>
    </section>
  )
}

/**
 * L'écran « Plus » (ADR 0077, 0079) : ce que le droit apporte aujourd'hui, l'état de celui du compte, et la seule
 * action, entrer un code. Il n'y a ni prix ni paiement : pendant la bêta, seuls des codes d'accès ouvrent Plus.
 */
export function PlusPage() {
  const plus = usePlus()
  const location = useLocation()
  const from = originOf(location.state)

  return (
    <section className="flex flex-col gap-3.5">
      <PlusBanner back={from ?? '/practice'} />
      {plus.isError ? (
        <ErrorState message="Impossible de charger ton Plus." onRetry={() => void plus.refetch()} />
      ) : plus.isPending ? (
        <LoadingState label="Chargement de ton Plus…" shape="card" />
      ) : (
        <>
          <PlusStatus plus={plus.data} />
          <Benefits active={plus.data.active} />
          <p className="text-center text-sm leading-[1.4] font-bold text-ink-soft">
            {plus.data.active
              ? 'Un autre code prolonge ton Plus : ses jours s’ajoutent après la date de fin.'
              : 'Pendant la bêta, Plus ne s’achète pas : il s’ouvre avec un code d’accès. Les leçons, tes révisions du jour et les parties restent gratuites.'}
          </p>
          <Link
            to={ACCESS_CODE_PATH}
            state={location.state}
            className={`w-full md:w-auto md:min-w-56 md:self-center ${button({ variant: plus.data.active ? 'secondary' : 'sun', size: 'lg' })}`}
          >
            {plus.data.active ? 'Ajouter un code' : 'J’ai un code'}
          </Link>
        </>
      )}
    </section>
  )
}
