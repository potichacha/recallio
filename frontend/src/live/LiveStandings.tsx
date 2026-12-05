import { ShareButton } from '../components/ShareButton'
import type { LiveStanding } from '../api/live'
import { heading } from '../components/ui/typography'

const RANK_LABELS = ['1er', '2e', '3e']

/**
 * Le classement d'une partie live (ADR 0023). Avec `limit`, les premiers seulement, et soi-même si l'on est plus loin :
 * chacun voit où il en est sans faire défiler.
 */
export function LiveStandings({
  standings,
  me,
  title,
  limit,
}: {
  standings: LiveStanding[]
  me: string | undefined
  title: string
  limit?: number
}) {
  const shown =
    limit === undefined
      ? standings
      : standings.filter((standing, index) => index < limit || standing.userId === me)

  return (
    <section
      aria-label={title}
      className="flex flex-col gap-2 rounded-2xl bg-surface p-4 shadow-relief"
    >
      <h2 className={heading({ size: 'md' })}>{title}</h2>
      <ol className="flex flex-col gap-1">
        {shown.map((standing) => (
          <li
            key={standing.userId}
            className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 ${
              standing.userId === me ? 'bg-brand-soft font-medium' : 'bg-surface-muted'
            }`}
          >
            <span className="flex items-center gap-3">
              <span className="w-8 text-right text-ink-muted">{standing.rank}</span>
              <span>
                {standing.displayName}
                {standing.userId === me && <span className="text-ink-muted"> (toi)</span>}
              </span>
            </span>
            <span className="text-sm text-ink-muted">{standing.score} pts</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Partager sa place sur le podium d'une partie finie (ADR 0045) ; rien hors du podium. */
export function SharePodium({
  standings,
  me,
}: {
  standings: LiveStanding[]
  me: string | undefined
}) {
  const mine = standings.find(
    (standing) => standing.userId === me && standing.rank <= RANK_LABELS.length,
  )
  if (!mine) return null
  return (
    <ShareButton
      label="Partager mon podium"
      card={{
        kicker: 'Mode live',
        title: `${RANK_LABELS[mine.rank - 1]} place`,
        detail: `${mine.score} pts · ${mine.correctCount} bonne${mine.correctCount > 1 ? 's' : ''} réponse${mine.correctCount > 1 ? 's' : ''}`,
        url: window.location.origin,
      }}
    />
  )
}

/** Les trois premiers d'une partie finie. */
export function LivePodium({
  standings,
  me,
}: {
  standings: LiveStanding[]
  me: string | undefined
}) {
  const podium = standings.filter((standing) => standing.rank <= RANK_LABELS.length)
  return (
    <section aria-label="Podium" className="flex flex-col gap-2">
      <h2 className={heading({ size: 'md' })}>Podium</h2>
      <ol className="grid gap-2 sm:grid-cols-3">
        {podium.map((standing) => (
          <li
            key={standing.userId}
            className="flex flex-col items-center gap-1 rounded-xl border border-warning-line bg-warning-soft p-3 text-center"
          >
            <span className="text-sm font-semibold text-warning">
              {RANK_LABELS[standing.rank - 1]}
            </span>
            <span className="font-medium">
              {standing.displayName}
              {standing.userId === me && ' (toi)'}
            </span>
            <span className="text-sm text-ink-muted">
              {standing.score} pts · {standing.correctCount} bonne
              {standing.correctCount > 1 ? 's' : ''} réponse{standing.correctCount > 1 ? 's' : ''}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
