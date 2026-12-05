import { ShieldCheck } from '@phosphor-icons/react'
import type { SubjectRank } from '../api/ranked'
import { RankEmblem } from '../components/RankEmblem'
import { rankLabel, TIER_LABELS, TIERS } from '../components/rankLabels'
import { card } from '../components/ui/card'
import { SegmentedProgress } from '../components/ui/SegmentedProgress'
import { LeagueBar } from './LeagueBar'
import { count, DIVISION_POINTS, duels, leaguePoints, leagueUnit, toPromotion } from './leagueText'

const plural = (value: number, one: string, many: string) => `${value} ${value > 1 ? many : one}`

/** Les six rangs, de Bronze à Maître : celui du joueur ressort, les autres s'effacent. Une image, nommée. */
function TierStrip({ rank }: { rank: SubjectRank['rank'] }) {
  return (
    <div
      role="img"
      aria-label={
        rank
          ? `Six rangs, de Bronze à Maître : tu es en ${TIER_LABELS[rank.tier]}`
          : 'Six rangs, de Bronze à Maître : le tien est encore caché'
      }
      className="grid grid-cols-6 border-t-2 border-line pt-2.5"
    >
      {TIERS.map((tier) => {
        const mine = rank?.tier === tier
        return (
          <span key={tier} className="flex flex-col items-center gap-0.5">
            <RankEmblem
              rank={{ tier, division: 0 }}
              size={26}
              star
              className={mine ? '' : 'opacity-50'}
            />
            <span
              className={`text-[0.625rem] min-[360px]:text-[0.6875rem] ${mine ? 'font-black' : 'font-extrabold text-ink-muted'}`}
            >
              {TIER_LABELS[tier]}
            </span>
          </span>
        )
      })}
    </div>
  )
}

/** Pendant le placement : le rang et les points sont cachés, on dit ce qu'il reste à jouer. */
function Placement({ rank }: { rank: SubjectRank }) {
  const left = Math.max(rank.placementDuels - rank.seasonDuels, 0)
  return (
    <div className="flex items-center gap-4">
      <RankEmblem rank={null} size={84} labelled />
      <div className="min-w-0 flex-1">
        <p className="text-3xl leading-[1.05] font-black tracking-[-0.025rem]">Placement</p>
        <p className="mt-1 mb-2 text-[0.9375rem] font-extrabold text-ink-soft">
          {rank.seasonDuels === 0
            ? `${duels(rank.placementDuels)} pour découvrir ton rang`
            : `Encore ${duels(left)} avant ton rang`}
        </p>
        <SegmentedProgress
          total={rank.placementDuels}
          filled={rank.seasonDuels}
          label={`${rank.seasonDuels} duels de placement joués sur ${rank.placementDuels}`}
        />
        <p className="mt-1.5 text-[0.8125rem] font-extrabold text-ink-muted">
          Pas de points de ligue pendant le placement.
        </p>
      </div>
    </div>
  )
}

/** Le rang, les points de ligue et ce qu'il manque pour monter ; en Maître, des points sans plafond, sans barre. */
function Standing({ rank }: { rank: SubjectRank }) {
  const points = rank.points ?? 0
  return (
    <div className="flex items-center gap-4">
      <RankEmblem rank={rank.rank} size={84} labelled />
      <div className="min-w-0 flex-1">
        <p className="text-3xl leading-[1.05] font-black tracking-[-0.025rem]">
          {rankLabel(rank.rank)}
        </p>
        <p className="mt-1 mb-2 text-[0.9375rem] font-extrabold text-ink-soft">
          <span className="font-mono text-[1.0625rem] font-medium text-ink">{count(points)}</span>{' '}
          {leagueUnit(points)}
        </p>
        {rank.nextRank && rank.pointsToPromotion != null ? (
          <>
            <LeagueBar points={points} label={`${leaguePoints(points)} sur ${DIVISION_POINTS}`} />
            <p className="mt-1.5 text-[0.8125rem] font-extrabold text-ink-muted">
              {toPromotion(rank.pointsToPromotion, rank.nextRank)}
            </p>
          </>
        ) : (
          <p className="text-[0.8125rem] font-extrabold text-ink-muted">
            Le plus haut rang : ici, les points n’ont plus de plafond.
          </p>
        )}
      </div>
    </div>
  )
}

/**
 * La place d'un joueur dans un sujet (planche `Classe`, ADR 0083) : son emblème, son rang, ses points de ligue et la
 * barre vers la promotion ; pendant le placement, les duels qu'il reste à jouer. Puis la protection qui lui reste, son
 * meilleur rang et son bilan de la saison. Aucune cote : le serveur n'en rend pas.
 */
export function SubjectLeague({ rank }: { rank: SubjectRank }) {
  const placed = !rank.placing && rank.rank != null
  return (
    <section aria-label={`Ton rang en ${rank.title}`} className={`flex flex-col gap-3 ${card()}`}>
      {placed ? <Standing rank={rank} /> : <Placement rank={rank} />}
      {placed && rank.shieldDuels > 0 && (
        <p className="flex items-center gap-2 rounded-xl bg-brand-soft px-3 py-2 text-sm font-extrabold text-ink-soft">
          <ShieldCheck weight="fill" aria-hidden className="size-5 shrink-0 text-brand" />
          <span>
            Rang protégé encore {duels(rank.shieldDuels)} : une défaite ne te fait pas redescendre.
          </span>
        </p>
      )}
      <TierStrip rank={placed ? rank.rank : null} />
      <p className="text-[0.8125rem] font-bold text-ink-muted">
        Cette saison : {plural(rank.wins, 'victoire', 'victoires')},{' '}
        {plural(rank.losses, 'défaite', 'défaites')}, {plural(rank.draws, 'égalité', 'égalités')}
        {placed && rank.peakRank && <>. Meilleur rang : {rankLabel(rank.peakRank)}</>}.
      </p>
    </section>
  )
}
