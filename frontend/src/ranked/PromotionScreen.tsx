import { ArrowRight, Export, ShieldCheck } from '@phosphor-icons/react'
import type { DuelLeagueChange, DuelResult } from '../api/ranked'
import { Celebration } from '../components/Celebration'
import { RankEmblem } from '../components/RankEmblem'
import { rankLabel, TIER_LABELS } from '../components/rankLabels'
import { Rico } from '../components/Rico'
import { ShareButton } from '../components/ShareButton'
import { button } from '../components/ui/button'
import { eyebrow } from '../components/ui/typography'
import { duels, reached } from './leagueText'
import { promotionShareCard } from './promotionShareCard'

const PANEL = 'flex items-center gap-3 rounded-[1.25rem] bg-hero-press px-4 py-3.5'
const PANEL_TEXT = 'text-[0.9375rem] leading-[1.35] font-extrabold'

/**
 * La promotion (planche `Promotion`, ADR 0083) : le nouvel emblème, Rico en fête et des confettis, une fois ; le rang
 * protégé pendant quelques duels ; l'insigne de la saison. « Tu passes Platine ! » et l'image à partager ne viennent
 * que pour un rang entier : monter d'une division se fête sans se partager (ADR 0045).
 *
 * @param subject le titre du sujet
 * @param onContinue vers le résultat du duel
 */
export function PromotionScreen({
  subject,
  result,
  league,
  onContinue,
}: {
  subject: string
  result: DuelResult
  league: DuelLeagueChange
  onContinue: () => void
}) {
  const { rankBefore, rankAfter, promoted } = result
  return (
    <section className="relative -mx-4 -mt-4 flex min-h-dvh flex-col gap-3.5 overflow-x-clip bg-hero px-5 pt-5 pb-6 text-on-hero md:mx-0 md:mt-0 md:min-h-0 md:rounded-3xl md:p-7">
      <div className="relative flex items-center gap-3.5">
        <Celebration />
        <span className="flex size-28 shrink-0 items-center justify-center rounded-full bg-white">
          <Rico pose="trophy" size={92} decorative />
        </span>
        <div className="min-w-0">
          <p className={`text-on-hero-muted ${eyebrow()}`}>Promotion · {subject}</p>
          <h1 className="mt-1 text-[2.125rem] leading-[1.05] font-black tracking-[-0.0375rem]">
            {promoted
              ? `Tu passes ${TIER_LABELS[rankAfter.tier]} !`
              : `Tu montes en ${rankLabel(rankAfter)} !`}
          </h1>
        </div>
      </div>

      {/* Une carte claire dans les deux thèmes : les emblèmes s'y lisent, comme sur la planche. */}
      <div
        data-stage="paper"
        role="img"
        aria-label={`De ${rankLabel(rankBefore)} à ${rankLabel(rankAfter)}`}
        className="flex items-center justify-center gap-3.5 rounded-2xl bg-surface px-4.5 py-5 text-ink shadow-hero"
      >
        <span className="flex flex-col items-center gap-1">
          <RankEmblem rank={rankBefore} size={60} />
          <span className="text-sm font-extrabold text-ink-muted">{rankLabel(rankBefore)}</span>
        </span>
        <ArrowRight weight="bold" aria-hidden className="size-7 shrink-0 text-ink-muted" />
        <span className="flex flex-col items-center gap-1 motion-safe:animate-pop">
          <RankEmblem rank={rankAfter} size={104} />
          <span className="text-xl font-black">{rankLabel(rankAfter)}</span>
        </span>
      </div>

      {league.shieldDuels > 0 && (
        <div className={PANEL}>
          <ShieldCheck weight="fill" aria-hidden className="size-7 shrink-0 text-sun" />
          <p className={PANEL_TEXT}>
            <span className="font-black">Rang protégé pendant {duels(league.shieldDuels)}.</span>{' '}
            Une défaite ne te fait pas redescendre en {reached(rankBefore, promoted)}.
          </p>
        </div>
      )}
      {league.seasonBest && (
        <div className={PANEL}>
          <RankEmblem rank={rankAfter} size={30} star />
          <p className={PANEL_TEXT}>
            {/* Une espace insécable : le deux-points ne commence jamais une ligne. */}
            {'C’est ton meilleur rang de la saison : il sera ton insigne quand elle se terminera.'}
          </p>
        </div>
      )}

      <div className="mt-auto flex flex-col gap-3.5 pt-2 md:max-w-sm">
        {promoted && (
          <ShareButton
            label="Partager ma promotion"
            variant="sun"
            size="lg"
            block
            icon={<Export weight="bold" aria-hidden className="size-5" />}
            card={promotionShareCard({
              subject,
              from: rankBefore,
              to: rankAfter,
              url: window.location.origin,
            })}
          />
        )}
        <button
          type="button"
          onClick={onContinue}
          className={button({ variant: promoted ? 'onHero' : 'sun', size: 'lg' })}
        >
          Continuer
        </button>
      </div>
    </section>
  )
}
