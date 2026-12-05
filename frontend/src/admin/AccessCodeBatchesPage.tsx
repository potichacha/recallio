import { useState } from 'react'
import { Link } from 'react-router'
import {
  useAccessCodeBatches,
  type AccessCodeBatch,
  type CreatedAccessCodeBatch,
} from '../api/accessCodes'
import { ApiError } from '../api/errors'
import { useProfile } from '../api/profile'
import { EmptyState } from '../components/states/EmptyState'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { TEXT_LINK } from '../legal/textLink'
import { CreatedCodes } from './accessCodes/CreatedCodes'
import { ADMINS_ONLY, batchStatus, formatDay } from './accessCodes/labels'
import { NewBatchForm } from './accessCodes/NewBatchForm'
import { heading, lead } from '../components/ui/typography'
import { AdminsOnly } from './AdminsOnly'
import { PageHeader } from '../components/ui/PageHeader'

const HTTP_FORBIDDEN = 403
const CELL = 'px-3 py-2 text-left align-top'

function BatchRow({ batch }: { batch: AccessCodeBatch }) {
  return (
    <tr className="border-t border-line">
      <th scope="row" className={`${CELL} font-medium`}>
        <Link to={`/admin/access-codes/${batch.id}`} className={TEXT_LINK}>
          {batch.label}
        </Link>
      </th>
      <td className={CELL}>{batch.plusDays}</td>
      <td className={CELL}>{batch.codeCount}</td>
      <td className={CELL}>{batch.usedCodes}</td>
      <td className={CELL}>{batch.expiresAt ? formatDay(batch.expiresAt) : 'Jamais'}</td>
      <td className={CELL}>{batchStatus(batch)}</td>
    </tr>
  )
}

/**
 * Les lots de codes d'accès, pour les admins (ADR 0079) : en créer un, voir ses codes cette seule fois, puis la liste
 * des lots et ce que leurs codes sont devenus. Le serveur refuse les autres comptes.
 */
export function AccessCodeBatchesPage() {
  const profile = useProfile()
  const [page, setPage] = useState(0)
  const batches = useAccessCodeBatches(page)
  // Les codes d'un lot tout juste créé : gardés ici seulement, le temps de les noter.
  const [created, setCreated] = useState<CreatedAccessCodeBatch>()

  const refused =
    (batches.error instanceof ApiError && batches.error.status === HTTP_FORBIDDEN) ||
    (profile.data !== undefined && !profile.data.roles.includes('admin'))
  if (refused) return <AdminsOnly message={ADMINS_ONLY} />
  // Le formulaire attend de savoir que le compte est un admin : il ne passe pas sous les yeux d'un autre.
  const admin = batches.data !== undefined || profile.data?.roles.includes('admin') === true

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Codes d’accès"
        eyebrow="Administration"
        back={{ to: '/profile', label: 'Retour au profil' }}
      >
        <p className={`${lead()} text-ink-muted`}>
          Un code ouvre Recallio Plus, ou le prolonge, pour le compte qui l’entre. Les codes d’un
          lot ne sont lisibles qu’à sa création.
        </p>
      </PageHeader>

      {created && <CreatedCodes created={created} onDismiss={() => setCreated(undefined)} />}
      {admin && <NewBatchForm onCreated={setCreated} />}

      <section aria-labelledby="batches-title" className="flex flex-col gap-3">
        <h2 id="batches-title" className={heading({ size: 'md' })}>
          Lots
        </h2>
        {batches.isError ? (
          <ErrorState
            message="Impossible de charger les lots."
            onRetry={() => void batches.refetch()}
          />
        ) : !batches.data ? (
          <LoadingState label="Chargement des lots…" />
        ) : batches.data.totalItems === 0 ? (
          <EmptyState
            title="Aucun lot pour l’instant."
            text="Crée un lot pour obtenir des codes à donner aux testeurs."
          />
        ) : (
          <>
            {/* La zone défile de côté sur un téléphone : elle prend le focus, pour se parcourir au clavier. */}
            <div
              role="region"
              aria-labelledby="batches-title"
              tabIndex={0}
              className="relative overflow-x-auto rounded-2xl bg-surface shadow-relief"
            >
              <table className="w-full min-w-[36rem] text-sm">
                <thead className="text-ink-muted">
                  <tr>
                    {[
                      'Libellé',
                      'Jours de Plus',
                      'Codes',
                      'Codes utilisés',
                      'Expire le',
                      'État',
                    ].map((column) => (
                      <th key={column} scope="col" className={`${CELL} font-medium`}>
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {batches.data.items.map((batch) => (
                    <BatchRow key={batch.id} batch={batch} />
                  ))}
                </tbody>
              </table>
            </div>
            {batches.data.totalPages > 1 && (
              <nav aria-label="Pages" className="flex items-center gap-3 text-sm">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage(page - 1)}
                  className={button({ variant: 'secondary', size: 'sm' })}
                >
                  Précédents
                </button>
                <span>
                  Page {page + 1} sur {batches.data.totalPages}
                </span>
                <button
                  type="button"
                  disabled={page + 1 >= batches.data.totalPages}
                  onClick={() => setPage(page + 1)}
                  className={button({ variant: 'secondary', size: 'sm' })}
                >
                  Suivants
                </button>
              </nav>
            )}
          </>
        )}
      </section>

      <Link
        to="/profile"
        className="self-start text-sm font-extrabold text-brand-strong underline underline-offset-2"
      >
        Retour au profil
      </Link>
    </div>
  )
}
