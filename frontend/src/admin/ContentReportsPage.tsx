import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../api/errors'
import { useProfile } from '../api/profile'
import {
  useContentReports,
  useResolveReport,
  type AdminContentReport,
  type ReportStatus,
} from '../api/reports'
import { REPORT_REASON_LABELS } from '../components/reportReasons'
import { tourPath } from '../tour/tourSteps'
import { AdminsOnly } from './AdminsOnly'
import { PageHeader } from '../components/ui/PageHeader'
import { chip } from '../components/ui/chip'
import { button } from '../components/ui/button'
import { EmptyState } from '../components/states/EmptyState'

const DATE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

/**
 * Les signalements à traiter (ADR 0042), pour les admins : le serveur refuse les autres. Corriger se fait par une pull
 * request de contenu ; ici, on marque le signalement corrigé, ou rejeté si le contenu est juste.
 */
export function ContentReportsPage() {
  const profile = useProfile()
  const [status, setStatus] = useState<ReportStatus>('OPEN')
  const [page, setPage] = useState(0)
  const reports = useContentReports(status, page)

  if (profile.data && !profile.data.roles.includes('admin')) {
    return <AdminsOnly message="Cette page est réservée aux admins." />
  }
  const choose = (next: ReportStatus) => {
    setStatus(next)
    setPage(0)
  }

  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        title="Signalements"
        eyebrow="Administration"
        back={{ to: '/profile', label: 'Retour au profil' }}
      />
      <div role="group" aria-label="Signalements à afficher" className="flex gap-2">
        {(['OPEN', 'RESOLVED'] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={status === option}
            onClick={() => choose(option)}
            className={chip({ selected: status === option })}
          >
            {option === 'OPEN' ? 'À traiter' : 'Traités'}
          </button>
        ))}
      </div>
      {reports.isPending && <LoadingState label="Chargement des signalements…" shape="rows" />}
      {reports.isError && (
        <ErrorState
          message="Impossible de charger les signalements."
          onRetry={() => void reports.refetch()}
        />
      )}
      {reports.data && (
        <>
          {reports.data.totalItems === 0 ? (
            <EmptyState
              pose={status === 'OPEN' ? 'cheering' : 'neutral'}
              title={
                status === 'OPEN' ? 'Aucun signalement à traiter.' : 'Aucun signalement traité.'
              }
              text="Une erreur signalée sur une carte ou sur une page du Tour arrive ici, avec ce qu’en dit la personne."
            />
          ) : (
            <p className="text-sm font-bold text-ink-muted">
              {reports.data.totalItems} signalement{reports.data.totalItems > 1 ? 's' : ''}
            </p>
          )}
          <ul className="flex flex-col gap-3">
            {reports.data.items.map((report) => (
              <ReportItem key={report.id} report={report} />
            ))}
          </ul>
          {reports.data.totalPages > 1 && (
            <nav aria-label="Pages" className="flex items-center gap-3 text-sm">
              <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>
                Précédents
              </button>
              <span>
                Page {page + 1} sur {reports.data.totalPages}
              </span>
              <button
                type="button"
                disabled={page + 1 >= reports.data.totalPages}
                onClick={() => setPage(page + 1)}
              >
                Suivants
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  )
}

function ReportItem({ report }: { report: AdminContentReport }) {
  const resolve = useResolveReport()
  return (
    <li className="flex flex-col gap-2 rounded-2xl bg-surface p-4 shadow-relief">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">{REPORT_REASON_LABELS[report.reason]}</span>
        <span className="text-xs text-ink-muted">{DATE.format(new Date(report.createdAt))}</span>
      </div>
      <p className="text-sm text-ink-muted">
        <ContentLink report={report} />
      </p>
      {report.excerpt && (
        <blockquote className="border-l-2 border-line pl-3 text-sm text-ink-soft">
          {report.excerpt}
        </blockquote>
      )}
      {report.comment && <p className="text-sm whitespace-pre-line">« {report.comment} »</p>}
      {report.resolution ? (
        <p className="text-sm font-medium text-ink-muted">
          {report.resolution === 'FIXED' ? 'Corrigé' : 'Rejeté'}
          {report.resolvedAt && ` le ${DATE.format(new Date(report.resolvedAt))}`}
        </p>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={resolve.isPending}
            onClick={() => resolve.mutate({ id: report.id, resolution: 'FIXED' })}
            className="rounded-lg bg-success px-3 py-1.5 text-sm font-medium text-on-success hover:bg-success-strong disabled:opacity-50"
          >
            Corrigé
          </button>
          <button
            type="button"
            disabled={resolve.isPending}
            onClick={() => resolve.mutate({ id: report.id, resolution: 'REJECTED' })}
            className={button({ variant: 'secondary', size: 'sm' })}
          >
            Rejeté
          </button>
        </div>
      )}
      {resolve.isError && (
        <p role="alert" className="text-sm text-danger">
          {resolve.error instanceof ApiError
            ? resolve.error.message
            : 'Le signalement n’a pas pu être traité.'}
        </p>
      )}
    </li>
  )
}

/** Où est le contenu signalé : la page du Tour, ou le thème de la carte dans le catalogue. */
function ContentLink({ report }: { report: AdminContentReport }) {
  const where = [report.subject, report.notionTitle].filter(Boolean).join(' · ')
  if (report.notion && report.page) {
    return (
      <Link
        to={tourPath(report.subject, { notion: report.notion, page: report.page })}
        className="text-brand-strong hover:underline"
      >
        {where} · page {report.page} du Tour
      </Link>
    )
  }
  if (report.themeSlug) {
    return (
      <Link
        to={`/themes/${encodeURIComponent(report.themeSlug)}`}
        className="text-brand-strong hover:underline"
      >
        {where} · carte
      </Link>
    )
  }
  return <>{where} · carte retirée depuis</>
}
