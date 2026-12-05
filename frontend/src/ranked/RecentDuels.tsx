import { ArrowDown, ArrowUp } from '@phosphor-icons/react'
import { Link } from 'react-router'
import type { DuelSummary } from '../api/ranked'
import { rankLabel } from '../components/rankLabels'
import { card } from '../components/ui/card'
import { heading } from '../components/ui/typography'
import { signedPoints, spokenDelta, winStreak } from './leagueText'

/** Les duels montrés : les derniers, comme sur la planche, pas tout l'historique. */
const SHOWN = 5

/** À partir de combien de victoires de suite on le dit. */
const STREAK_WORTH_SAYING = 2

/** La pastille d'un duel réglé : une lettre et un fond, et son nom pour un lecteur d'écran. */
const OUTCOMES = {
  WIN: { letter: 'V', label: 'Victoire', style: 'bg-success-soft text-success-strong' },
  LOSS: { letter: 'D', label: 'Défaite', style: 'bg-danger-soft text-danger-strong' },
  DRAW: { letter: 'N', label: 'Égalité', style: 'bg-surface-muted text-ink-muted' },
}

/** Où en est un duel qui n'est pas réglé. */
function pending(duel: DuelSummary): string {
  if (duel.status === 'EXPIRED') return 'Expiré, sans adversaire'
  return duel.myTurnDone ? 'En attente de l’adversaire' : 'À jouer'
}

/** L'adversaire, son rang avant le duel et le score : ce que le serveur en rend, et rien de plus. */
function detail(duel: DuelSummary): string {
  const parts = [
    duel.opponentRank ? rankLabel(duel.opponentRank) : undefined,
    duel.myCorrect != null && duel.opponentCorrect != null
      ? `${duel.myCorrect} à ${duel.opponentCorrect}`
      : undefined,
    duel.mode === 'LIVE' ? 'en direct' : undefined,
  ]
  return parts.filter(Boolean).join(' · ')
}

/**
 * Ce que le duel a changé aux points de ligue : la variation, avec son signe, et la promotion ou la rétrogradation,
 * écrite et fléchée. Un duel de placement n'a pas de points ; un duel d'avant les points de ligue n'a rien du tout.
 */
function Change({ duel }: { duel: DuelSummary }) {
  if (duel.movement === 'PLACEMENT' || duel.movement === 'PLACED') {
    return <span className="text-[0.8125rem] font-extrabold text-ink-muted">Placement</span>
  }
  if (duel.pointsDelta == null) return null
  const tone =
    duel.pointsDelta > 0
      ? 'text-success-strong'
      : duel.pointsDelta < 0
        ? 'text-danger-strong'
        : 'text-ink-muted'
  return (
    <span className={`flex shrink-0 flex-col items-end ${tone}`}>
      <span className="font-mono text-[0.9375rem]">
        <span aria-hidden="true">{signedPoints(duel.pointsDelta)}</span>
        <span className="sr-only">{spokenDelta(duel.pointsDelta)}</span>
      </span>
      {duel.movement === 'PROMOTION' && (
        <span className="inline-flex items-center gap-0.5 text-xs font-black">
          <ArrowUp weight="bold" aria-hidden className="size-3" />
          Promotion
        </span>
      )}
      {duel.movement === 'DEMOTION' && (
        <span className="inline-flex items-center gap-0.5 text-xs font-black">
          <ArrowDown weight="bold" aria-hidden className="size-3" />
          Rétrogradation
        </span>
      )}
    </span>
  )
}

function Row({ duel }: { duel: DuelSummary }) {
  const outcome = duel.outcome ? OUTCOMES[duel.outcome] : undefined
  return (
    <li>
      <Link
        to={`/ranked/duels/${duel.id}`}
        className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-surface-muted"
      >
        <span
          role="img"
          aria-label={outcome ? outcome.label : 'En cours'}
          className={`flex size-9 shrink-0 items-center justify-center rounded-xl text-[0.9375rem] font-black ${outcome ? outcome.style : 'border-2 border-line-strong text-ink-muted'}`}
        >
          {outcome ? outcome.letter : '…'}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-black">{duel.opponentName || 'Sans adversaire'}</span>
          <span className="text-[0.8125rem] font-bold text-ink-muted">
            {outcome ? detail(duel) : pending(duel)}
          </span>
        </span>
        <Change duel={duel} />
      </Link>
    </li>
  )
}

/**
 * Les derniers duels d'un sujet (planche `Classe`, ADR 0083) : l'adversaire, son rang, le score et la variation des
 * points de ligue. « 2 victoires de suite » se lit dans ces duels : le serveur n'en tient pas le compte.
 */
export function RecentDuels({ duels }: { duels: DuelSummary[] }) {
  const streak = winStreak(duels)
  return (
    <section aria-labelledby="recent-duels-title" className={`${card()} px-4.5 pt-3.5 pb-2`}>
      <div className="flex items-baseline gap-2">
        <h2 id="recent-duels-title" className={`flex-1 ${heading({ size: 'md' })}`}>
          Derniers duels
        </h2>
        {streak >= STREAK_WORTH_SAYING && (
          <span className="text-[0.8125rem] font-black text-success-strong">
            {streak} victoires de suite
          </span>
        )}
      </div>
      <ol className="mt-1 flex flex-col">
        {duels.slice(0, SHOWN).map((duel) => (
          <Row key={duel.id} duel={duel} />
        ))}
      </ol>
    </section>
  )
}
