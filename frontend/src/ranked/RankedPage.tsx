import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ApiError } from '../api/errors'
import {
  useFindDuel,
  useLeaveLive,
  useMyDuels,
  useQueueLive,
  useRankedOverview,
  type RankedOverview,
  type SubjectRank,
} from '../api/ranked'
import { RankEmblem } from '../components/RankEmblem'
import { TIER_LABELS } from '../components/rankLabels'
import { EmptyState } from '../components/states/EmptyState'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { card } from '../components/ui/card'
import { DoorBanner } from '../components/ui/DoorBanner'
import { segment } from '../components/ui/segment'
import { heading } from '../components/ui/typography'
import { ladderPath, RANKED_PATH } from './rankedPaths'
import { seasonLine } from './leagueText'
import { RecentDuels } from './RecentDuels'
import { SubjectLeague } from './SubjectLeague'

/** Le délai entre deux signaux dans la file du direct : le serveur oublie un joueur muet depuis 15 secondes. */
const LIVE_HEARTBEAT_MS = 3_000

/** Le paramètre de l'adresse qui garde le sujet choisi : on le retrouve en revenant d'un duel ou de l'échelle. */
const SUBJECT = 'subject'

/**
 * Le classé (planche `Classe`, ADR 0046 et 0083) : par sujet suivi, un rang, des points de ligue et la barre vers la
 * promotion, cachés pendant le placement ; les duels, asynchrones ou en direct ; les derniers duels et leur variation ;
 * l'échelle du sujet ; les insignes des saisons passées. Les cotes ne quittent jamais le serveur.
 */
export function RankedPage() {
  const overview = useRankedOverview()
  return (
    <section className="flex flex-col gap-3">
      <DoorBanner
        door="play"
        eyebrow="Jouer · Classé"
        title="Ton rang"
        back={{ to: '/play', label: 'Retour à Jouer' }}
      >
        {/* La ligne de la saison garde sa place pendant le chargement : rien ne bouge quand elle arrive. */}
        <p className="min-h-5 text-sm font-extrabold">
          {overview.data &&
            seasonLine(overview.data.season, overview.data.seasonEndsOn, new Date())}
        </p>
      </DoorBanner>
      {overview.isPending ? (
        <LoadingState label="Chargement du classé…" shape="card" />
      ) : overview.isError ? (
        <ErrorState
          message="Impossible de charger le classé."
          onRetry={() => void overview.refetch()}
        />
      ) : (
        <Ranked overview={overview.data} />
      )}
    </section>
  )
}

function Ranked({ overview }: { overview: RankedOverview }) {
  const [params, setParams] = useSearchParams()
  const { subjects, badges } = overview
  const chosen = subjects.find((subject) => subject.subject === params.get(SUBJECT)) ?? subjects[0]
  // L'attente du direct ne va pas dans l'adresse : revenir sur la page ne doit pas remettre dans la file.
  const [live, setLive] = useState(false)

  if (subjects.length === 0) {
    return (
      <EmptyState
        title="Aucun sujet suivi pour jouer en classé."
        text="Le classé se joue sur un sujet que tu suis : chacun y a son rang."
      >
        <Link to="/profile/subjects" className={button({ variant: 'secondary', size: 'sm' })}>
          Choisir mes sujets
        </Link>
      </EmptyState>
    )
  }
  const choose = (subject: string) => {
    setLive(false)
    setParams({ [SUBJECT]: subject }, { replace: true })
  }
  return (
    <div className="mt-1 flex flex-col gap-3">
      <div role="group" aria-label="Sujet" className="grid grid-cols-3 gap-2">
        {subjects.map((subject) => {
          const selected = subject.subject === chosen.subject
          return (
            <button
              key={subject.subject}
              type="button"
              aria-pressed={selected}
              onClick={() => choose(subject.subject)}
              className={`py-1 text-center leading-tight ${segment({ selected, door: 'play' })}`}
            >
              {subject.title}
            </button>
          )
        })}
      </div>
      {live ? (
        <LiveQueue subject={chosen} onCancel={() => setLive(false)} />
      ) : (
        <SubjectPanel key={chosen.subject} rank={chosen} onLive={() => setLive(true)} />
      )}
      {badges.length > 0 && (
        <section aria-labelledby="badges-title" className={`flex flex-col gap-2 ${card()}`}>
          <h2 id="badges-title" className={heading({ size: 'md' })}>
            Mes insignes de saison
          </h2>
          <ul className="flex flex-wrap gap-2">
            {badges.map((badge) => (
              <li
                key={`${badge.subject}-${badge.season}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-3 py-1 text-sm font-bold"
              >
                <RankEmblem rank={{ tier: badge.tier, division: 0 }} size={18} star />
                {badge.title} · {badge.season} · {TIER_LABELS[badge.tier]}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** « Jouer en direct : 2 joueurs dans la file » ; sans personne, l'invitation seule. */
function liveLabel(waiting: number): string {
  if (waiting <= 0) return 'Jouer en direct'
  return `Jouer en direct : ${waiting} joueur${waiting > 1 ? 's' : ''} dans la file`
}

/** Un sujet : la place du joueur, de quoi lancer un duel, ses derniers duels, et l'échelle. */
function SubjectPanel({ rank, onLive }: { rank: SubjectRank; onLive: () => void }) {
  const find = useFindDuel()
  const duels = useMyDuels(rank.subject)
  const navigate = useNavigate()
  return (
    <>
      <SubjectLeague rank={rank} />
      <button
        type="button"
        disabled={find.isPending}
        onClick={() =>
          find.mutate(rank.subject, {
            onSuccess: (duel) => void navigate(`${RANKED_PATH}/duels/${duel.id}`),
          })
        }
        className={button({ variant: 'sun', size: 'lg' })}
      >
        Chercher un duel
      </button>
      {find.isError && (
        <p role="alert" className="text-center text-sm font-bold text-danger-strong">
          {find.error instanceof ApiError ? find.error.message : 'Le duel n’a pas pu commencer.'}
        </p>
      )}
      <button
        type="button"
        onClick={onLive}
        className="flex min-h-11 items-center justify-center gap-2 self-center rounded-lg px-2 text-[0.9375rem] font-black text-brand-strong underline"
      >
        {rank.liveWaiting > 0 && (
          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-success" />
        )}
        {liveLabel(rank.liveWaiting)}
      </button>
      {/* Les derniers duels arrivent sous le reste : leur chargement ne déplace rien de ce qui est déjà là. */}
      {duels.isError ? (
        <ErrorState
          message="Impossible de charger tes derniers duels."
          onRetry={() => void duels.refetch()}
        />
      ) : (
        duels.data && duels.data.length > 0 && <RecentDuels duels={duels.data} />
      )}
      <Link
        to={ladderPath(rank.subject)}
        className="self-center p-2.5 text-center text-[0.9375rem] font-black text-brand-strong underline"
      >
        Voir l’échelle {rank.title}
      </Link>
    </>
  )
}

/** L'attente d'un adversaire en direct : un signal toutes les trois secondes, jusqu'au duel. */
function LiveQueue({ subject, onCancel }: { subject: SubjectRank; onCancel: () => void }) {
  const queue = useQueueLive()
  const leave = useLeaveLive()
  const navigate = useNavigate()
  const { mutate } = queue
  const slug = subject.subject

  useEffect(() => {
    const signal = () =>
      mutate(slug, {
        onSuccess: (status) => {
          if (status.duelId) void navigate(`${RANKED_PATH}/duels/${status.duelId}`)
        },
      })
    signal()
    const timer = setInterval(signal, LIVE_HEARTBEAT_MS)
    return () => clearInterval(timer)
  }, [mutate, navigate, slug])

  const cancel = () => {
    leave.mutate()
    onCancel()
  }
  return (
    <div role="status" className={`flex flex-col items-start gap-3 ${card()}`}>
      <p className={heading({ size: 'md' })}>Recherche d’un adversaire en direct…</p>
      <p className="text-[0.9375rem] font-bold text-ink-muted">
        Reste sur cette page : dès qu’un autre joueur cherche aussi un duel en {subject.title}, il
        commence.
      </p>
      {queue.isError && (
        <p className="text-sm font-bold text-danger-strong">
          {queue.error instanceof ApiError ? queue.error.message : 'La file ne répond pas.'}
        </p>
      )}
      <button type="button" onClick={cancel} className={button({ variant: 'secondary' })}>
        Annuler
      </button>
    </div>
  )
}
