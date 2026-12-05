import { Export, ShieldCheck } from '@phosphor-icons/react'
import { Link, useNavigate } from 'react-router'
import { ApiError } from '../api/errors'
import {
  useFindDuel,
  type Duel,
  type DuelLeagueChange,
  type DuelResult as Result,
  type Rank,
  type SubjectRank,
} from '../api/ranked'
import { RankEmblem } from '../components/RankEmblem'
import { rankLabel } from '../components/rankLabels'
import { ShareButton } from '../components/ShareButton'
import { button } from '../components/ui/button'
import { card } from '../components/ui/card'
import { eyebrow } from '../components/ui/typography'
import { LeagueBar } from './LeagueBar'
import {
  beforePromotion,
  DIVISION_POINTS,
  duels,
  isAbove,
  leaguePoints,
  leagueUnit,
  shortPoints,
  signed,
  spokenDelta,
} from './leagueText'
import { promotionShareCard } from './promotionShareCard'
import { RANKED_PATH, rankedPath } from './rankedPaths'

const OUTCOMES = { WIN: 'Victoire !', LOSS: 'Défaite', DRAW: 'Égalité' } as const

const seconds = (ms: number) => `${(Math.round(ms / 100) / 10).toLocaleString('fr-FR')} s`

/** Un joueur du duel : son initiale, son nom, son rang avant le duel s'il en avait un, son temps. */
function Side({
  name,
  rank,
  timeMs,
  mine = false,
}: {
  name: string
  rank: Rank | null | undefined
  timeMs: number
  /** Le joueur lui-même : « Toi », sous l'initiale de son nom. */
  mine?: boolean
}) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1">
      <span
        aria-hidden="true"
        className={`flex size-[3.25rem] items-center justify-center rounded-full text-xl font-black ${mine ? 'border-[3px] border-sun bg-brand text-on-brand' : 'bg-info-soft text-info'}`}
      >
        {name.trim().charAt(0).toUpperCase()}
      </span>
      <span className="max-w-full truncate text-[0.9375rem] font-black">{mine ? 'Toi' : name}</span>
      <span className="text-[0.8125rem] font-bold text-ink-muted">
        {rank ? rankLabel(rank) : 'En placement'} · {seconds(timeMs)}
      </span>
    </div>
  )
}

/** Les points de ligue après le duel, et ce qu'il manque pour monter ; en Maître, les points seuls. */
function after(league: DuelLeagueChange): string {
  const points = shortPoints(league.pointsAfter)
  return league.nextRank && league.pointsToPromotion != null
    ? `${points} · ${beforePromotion(league.pointsToPromotion, league.nextRank)}`
    : `${points} · le plus haut rang, sans plafond`
}

/** La barre, d'avant le duel à après : dans la même division, sinon depuis le début de la nouvelle. */
function Bar({ league }: { league: DuelLeagueChange }) {
  if (!league.nextRank) return null
  if (league.movement === 'DEMOTION') {
    return (
      <LeagueBar
        points={league.pointsAfter}
        label={`${leaguePoints(league.pointsAfter)} sur ${DIVISION_POINTS}`}
      />
    )
  }
  const from = league.movement === 'NONE' ? league.pointsBefore : 0
  return (
    <LeagueBar
      points={league.pointsAfter}
      from={from}
      label={`De ${from} à ${leaguePoints(league.pointsAfter)} sur ${DIVISION_POINTS}`}
    />
  )
}

/** Ce que le duel a fait franchir, dit en une phrase ; rien quand le rang n'a pas bougé. */
function movementLine(result: Result, league: DuelLeagueChange): string | undefined {
  switch (league.movement) {
    case 'PLACED':
      return `Placement terminé : tu commences en ${rankLabel(result.rankAfter)}.`
    case 'PROMOTION':
      return `Promotion : tu montes en ${rankLabel(result.rankAfter)}.`
    case 'DEMOTION':
      return `Tu redescends en ${rankLabel(result.rankAfter)}, à ${leaguePoints(league.pointsAfter)}. Ça arrive à tout le monde : quelques victoires, et tu y reviens.`
    default:
      return result.outcome === 'DRAW' ? 'Égalité : tes points ne bougent pas.' : undefined
  }
}

/** La carte des points de ligue : l'emblème d'après le duel, la variation, la barre, et la protection qui reste. */
function LeagueCard({ result, league }: { result: Result; league: DuelLeagueChange }) {
  const line = movementLine(result, league)
  const tone =
    league.pointsDelta > 0
      ? 'text-success-strong'
      : league.pointsDelta < 0
        ? 'text-danger-strong'
        : 'text-ink'
  return (
    <section aria-label="Tes points de ligue" className={`flex flex-col gap-3 ${card()}`}>
      <div className="flex items-center gap-4">
        <RankEmblem
          rank={result.rankAfter}
          size={72}
          labelled
          className={league.movement === 'PLACED' ? 'motion-safe:animate-pop' : ''}
        />
        <div className="min-w-0 flex-1">
          {league.movement === 'PLACED' ? (
            <p className="text-3xl leading-none font-black">{rankLabel(result.rankAfter)}</p>
          ) : (
            <p className="flex items-baseline gap-2">
              <span
                aria-hidden="true"
                className={`font-mono text-3xl leading-none motion-safe:animate-pop ${tone}`}
              >
                {signed(league.pointsDelta)}
              </span>
              <span aria-hidden="true" className="text-[0.9375rem] font-black">
                {leagueUnit(league.pointsDelta)}
              </span>
              <span className="sr-only">{spokenDelta(league.pointsDelta)}</span>
            </p>
          )}
          <div className="mt-2.5">
            <Bar league={league} />
          </div>
          <p className="mt-1.5 text-[0.8125rem] font-extrabold text-ink-muted">{after(league)}</p>
        </div>
      </div>
      {line && <p className="text-sm font-bold text-ink-soft">{line}</p>}
      {league.shieldDuels > 0 && (
        <p className="flex items-center gap-2 text-sm font-extrabold text-ink-soft">
          <ShieldCheck weight="fill" aria-hidden className="size-5 shrink-0 text-brand" />
          Rang protégé encore {duels(league.shieldDuels)}.
        </p>
      )}
    </section>
  )
}

/** Pendant le placement : pas de points, les duels qu'il reste avant le rang. */
function PlacementCard({ standing }: { standing: SubjectRank | undefined }) {
  const left = standing ? Math.max(standing.placementDuels - standing.seasonDuels, 0) : undefined
  return (
    <section aria-label="Ton placement" className={`flex items-center gap-4 ${card()}`}>
      <RankEmblem rank={null} size={72} labelled />
      <div className="min-w-0 flex-1">
        <p className="text-xl leading-tight font-black">Duel de placement</p>
        <p className="mt-1 text-[0.9375rem] font-bold text-ink-muted">
          {left !== undefined && left > 0
            ? `Encore ${duels(left)} avant de découvrir ton rang. Pas de points de ligue d’ici là.`
            : 'Ton rang apparaîtra après le cinquième duel de la saison. Pas de points de ligue d’ici là.'}
        </p>
      </div>
    </section>
  )
}

/**
 * Le résultat d'un duel (planche `DuelResultat`, ADR 0083), sur un écran sombre dans les deux thèmes : le score, puis
 * ce que le duel a changé aux points de ligue, tel que le serveur l'a réglé. Chaque mouvement a son état : le
 * placement, le rang révélé, les points gagnés ou perdus, la promotion, la rétrogradation ; un duel d'avant les points
 * de ligue ne montre que les rangs. Aucune cote, et aucun bonus chiffré.
 *
 * @param subject le titre du sujet
 * @param standing la place du joueur dans ce sujet, pour dire les duels de placement qu'il reste
 * @param myName le nom affiché du joueur, pour l'initiale de sa pastille
 */
export function DuelResult({
  duel,
  result,
  subject,
  standing,
  myName,
}: {
  duel: Duel
  result: Result
  subject: string
  standing: SubjectRank | undefined
  myName: string | undefined
}) {
  const find = useFindDuel()
  const navigate = useNavigate()
  const league = result.league as DuelLeagueChange | null | undefined
  const opponent = duel.opponent?.displayName || 'Ton adversaire'
  const strongerOpponent =
    result.outcome === 'WIN' &&
    !result.placing &&
    result.opponentRank != null &&
    result.rankBefore != null &&
    isAbove(result.opponentRank, result.rankBefore)
  return (
    <section
      data-stage="live"
      className="relative -mx-4 -mt-4 flex min-h-dvh flex-col gap-3.5 overflow-x-clip bg-canvas px-5 pt-5 pb-5 text-ink md:mx-0 md:mt-0 md:min-h-0 md:rounded-3xl md:p-7"
    >
      <div>
        <p className={`text-sun ${eyebrow()}`}>
          Duel {duel.mode === 'LIVE' ? 'en direct' : 'classé'} · {subject}
        </p>
        <h1 className="mt-1 text-[2.5rem] leading-[1.05] font-black tracking-[-0.05rem]">
          {OUTCOMES[result.outcome]}
        </h1>
      </div>

      <section aria-label="Le score" className={card()}>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          <Side
            name={myName || 'Toi'}
            rank={result.placing ? null : result.rankBefore}
            timeMs={result.myTimeMs}
            mine
          />
          <p
            role="img"
            aria-label={`${result.myCorrect} à ${result.opponentCorrect}`}
            className="font-mono text-[2.75rem] leading-none"
          >
            {result.myCorrect}
            <span className="px-1.5 text-ink-muted">:</span>
            {result.opponentCorrect}
          </p>
          <Side name={opponent} rank={result.opponentRank} timeMs={result.opponentTimeMs} />
        </div>
        <p className="mt-3 border-t-2 border-line pt-3 text-center text-[0.8125rem] font-bold text-ink-muted">
          Bonnes réponses sur {duel.questionCount} ; à égalité, le plus rapide gagne.
        </p>
      </section>

      {league?.movement === 'PLACEMENT' || (!league && result.placing) ? (
        <PlacementCard standing={standing} />
      ) : league ? (
        <LeagueCard result={result} league={league} />
      ) : (
        // Un duel réglé avant les points de ligue : ses rangs, comme alors.
        <section aria-label="Ton rang" className={`flex items-center gap-4 ${card()}`}>
          <RankEmblem rank={result.rankAfter} size={72} />
          <p className="text-xl font-black">Rang : {rankLabel(result.rankAfter)}</p>
        </section>
      )}

      {strongerOpponent && (
        <p className="text-sm font-bold text-ink-muted">
          {opponent} avait un meilleur rang que toi : cette victoire rapporte un peu plus.
        </p>
      )}

      <div className="mt-auto flex flex-col gap-2.5 pt-2 md:max-w-sm">
        <button
          type="button"
          disabled={find.isPending}
          onClick={() =>
            find.mutate(duel.subject, {
              onSuccess: (next) => void navigate(`${RANKED_PATH}/duels/${next.id}`),
            })
          }
          className={button({ variant: 'sun', size: 'lg' })}
        >
          Rejouer un duel
        </button>
        {find.isError && (
          <p role="alert" className="text-center text-sm font-bold text-danger-strong">
            {find.error instanceof ApiError ? find.error.message : 'Le duel n’a pas pu commencer.'}
          </p>
        )}
        {result.promoted && (
          <ShareButton
            label="Partager ma promotion"
            size="md"
            block
            icon={<Export weight="bold" aria-hidden className="size-5" />}
            card={promotionShareCard({
              subject,
              from: result.rankBefore,
              to: result.rankAfter,
              url: window.location.origin,
            })}
          />
        )}
        <Link
          to={rankedPath(duel.subject)}
          className="flex min-h-11 items-center justify-center text-[0.9375rem] font-black underline"
        >
          Retour au classé
        </Link>
      </div>
    </section>
  )
}
