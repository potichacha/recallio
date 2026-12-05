import { useState } from 'react'
import { Link, useParams } from 'react-router'
import {
  useAccessCodeBatch,
  useRevokeAccessCodeBatch,
  type AccessCodeBatch,
  type AccessCodeBatchDetail,
} from '../api/accessCodes'
import { ApiError } from '../api/errors'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { ADMINS_ONLY, batchStatus, formatDay, plural } from './accessCodes/labels'
import { heading } from '../components/ui/typography'
import { AdminsOnly } from './AdminsOnly'
import { NotFoundState } from '../components/states/NotFoundState'
import { PageHeader } from '../components/ui/PageHeader'

const HTTP_FORBIDDEN = 403
const HTTP_NOT_FOUND = 404
const BATCHES_PATH = '/admin/access-codes'

/** Révoquer un lot ne se rattrape pas : le bouton demande d'abord une confirmation, qui dit ce que cela change. */
function Revocation({ batch }: { batch: AccessCodeBatch }) {
  const revoke = useRevokeAccessCodeBatch()
  const [confirming, setConfirming] = useState(false)

  if (batch.revokedAt) {
    return (
      <p role="status" className="font-semibold">
        Lot révoqué le {formatDay(batch.revokedAt)} : ses codes ne marchent plus.
      </p>
    )
  }
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className={`self-start ${button({ variant: 'danger' })}`}
      >
        Révoquer le lot
      </button>
    )
  }
  return (
    <div
      role="group"
      aria-labelledby="revocation-title"
      className="flex flex-col gap-3 rounded-xl border border-danger-line bg-danger-soft p-4"
    >
      <p id="revocation-title" className="font-semibold">
        Révoquer ce lot ?
      </p>
      <p className="text-sm">
        Ses codes encore libres ne marcheront plus, et cela ne s’annule pas. Les comptes qui ont
        déjà utilisé un code gardent leurs jours de Plus.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={revoke.isPending}
          onClick={() => revoke.mutate(batch.id)}
          className={button({ variant: 'danger' })}
        >
          Oui, révoquer
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className={button({ variant: 'ghost' })}
        >
          Annuler
        </button>
      </div>
      {revoke.isError && (
        <p role="alert" className="text-sm font-bold text-danger-strong">
          Le lot n’a pas pu être révoqué. Réessaie.
        </p>
      )}
    </div>
  )
}

function BatchContent({ detail }: { detail: AccessCodeBatchDetail }) {
  const { batch, codes } = detail
  const facts = [
    { label: 'État', value: batchStatus(batch) },
    { label: 'Créé le', value: formatDay(batch.createdAt) },
    { label: 'Expire le', value: batch.expiresAt ? formatDay(batch.expiresAt) : 'Jamais' },
    { label: 'Jours de Plus par code', value: batch.plusDays },
    { label: 'Comptes par code', value: batch.maxRedemptionsPerCode },
    { label: 'Codes utilisés', value: `${batch.usedCodes} sur ${batch.codeCount}` },
    { label: 'Utilisations', value: batch.redemptions },
  ]
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {facts.map(({ label, value }) => (
          <div key={label} className="flex flex-col gap-1 rounded-2xl bg-surface p-4 shadow-relief">
            <dt className="text-sm font-medium text-ink-muted">{label}</dt>
            <dd className="font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <Revocation batch={batch} />
      <section aria-labelledby="codes-title" className="flex flex-col gap-3">
        <h2 id="codes-title" className={heading({ size: 'md' })}>
          Codes
        </h2>
        <p className="text-sm text-ink-muted">
          Un code se reconnaît à ses quatre derniers caractères : le reste n’est gardé nulle part.
        </p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {codes.map((code, index) => (
            // Deux codes peuvent finir pareil : le rang les distingue, l'ordre étant celui de leur création.
            <li
              key={`${index}-${code.suffix}`}
              className="flex items-center justify-between gap-3 rounded-lg bg-surface px-3 py-2 text-sm shadow-sm"
            >
              <span className="font-mono">
                <span aria-hidden="true">…</span>
                <span className="sr-only">se termine par </span>
                {code.suffix}
              </span>
              <span className="text-ink-muted">
                {plural(code.redemptions, 'utilisation')} sur {batch.maxRedemptionsPerCode}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

/**
 * Un lot de codes d'accès, pour les admins (ADR 0079) : ce qu'il donne, ce que ses codes sont devenus, chacun reconnu à
 * ses derniers caractères, et de quoi le révoquer.
 */
export function AccessCodeBatchPage() {
  const { batchId = '' } = useParams()
  const detail = useAccessCodeBatch(batchId)
  const status = detail.error instanceof ApiError ? detail.error.status : undefined

  if (status === HTTP_FORBIDDEN) return <AdminsOnly message={ADMINS_ONLY} />

  const back = (
    <Link
      to={BATCHES_PATH}
      className="self-start text-sm font-extrabold text-brand-strong underline underline-offset-2"
    >
      Retour aux lots
    </Link>
  )
  if (status === HTTP_NOT_FOUND) {
    return (
      <NotFoundState
        title="Lot introuvable"
        text="Ce lot n’existe pas."
        back={{ to: BATCHES_PATH, label: 'Retour aux lots' }}
      />
    )
  }
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={detail.data?.batch.label ?? 'Lot de codes'}
        eyebrow="Codes d’accès"
        back={{ to: BATCHES_PATH, label: 'Retour aux lots' }}
      />
      {detail.isError ? (
        <ErrorState message="Impossible de charger le lot." onRetry={() => void detail.refetch()} />
      ) : !detail.data ? (
        <LoadingState label="Chargement du lot…" shape="tiles" />
      ) : (
        <BatchContent detail={detail.data} />
      )}
      {back}
    </div>
  )
}
