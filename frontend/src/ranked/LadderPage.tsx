import { CaretLeft, User } from '@phosphor-icons/react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../api/errors'
import { useProfile } from '../api/profile'
import {
  LADDER_DEPTH,
  useRankedLadder,
  useRankedOverview,
  type RankedLadder,
  type RankedLadderMine,
  type RankedLadderRow,
  type SubjectRank,
} from '../api/ranked'
import { RankEmblem } from '../components/RankEmblem'
import { rankLabel } from '../components/rankLabels'
import { EmptyState } from '../components/states/EmptyState'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { card } from '../components/ui/card'
import { eyebrow, heading } from '../components/ui/typography'
import { count, duels, shortPoints } from './leagueText'
import { rankedPath } from './rankedPaths'

const NOT_FOUND = 404

/** Les fonds de la pastille d'un joueur nommé : des paires de tokens au contraste vérifié, dans les deux thèmes. */
const TONES = [
  'bg-info text-on-info',
  'bg-success-soft text-success-strong',
  'bg-sun-soft text-ink',
  'bg-danger-soft text-danger-strong',
  'bg-brand-soft text-brand-strong',
]

/** Le réglage du profil public, là où il existe déjà : la page du profil. */
const PUBLIC_PROFILE_SETTING = '/profile'

/**
 * La pastille d'une ligne : l'initiale d'un joueur nommé, ou une silhouette, la même pour toute ligne sans nom. Rien
 * ne distingue une ligne privée d'une autre (ADR 0083). Décorative : le nom, ou « Joueur privé », est écrit à côté.
 */
function Avatar({ name, tone }: { name: string | undefined; tone: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-[2.375rem] shrink-0 items-center justify-center rounded-full text-[0.9375rem] font-black ${name ? tone : 'bg-surface-sunken text-ink-muted'}`}
    >
      {name ? name.trim().charAt(0).toUpperCase() : <User weight="bold" className="size-5" />}
    </span>
  )
}

/** Le fond d'une ligne : la sienne à la couleur de la marque, la première place en jaune pâle, les autres nues. */
function rowStyle(row: RankedLadderRow): string {
  if (row.me) return '-mx-2.5 rounded-xl border-2 border-brand bg-brand-soft px-2 py-1.5'
  if (row.position === 1) return '-mx-2.5 rounded-xl bg-sun-soft px-2.5 py-2'
  return 'py-[0.4375rem]'
}

/**
 * Une ligne de l'échelle : la place, le joueur, son rang et ses points. Un profil public a son nom, qui mène à son
 * profil ; une ligne sans nom est un « Joueur privé », sans lien. La ligne de l'utilisateur dit « toi ».
 */
function Row({ row }: { row: RankedLadderRow }) {
  const named = Boolean(row.displayName && row.handle)
  const leading = row.me || row.position === 1
  return (
    <li className={`flex items-center gap-3 ${rowStyle(row)}`}>
      <span
        className={`min-w-[1.375rem] shrink-0 font-black ${row.me ? 'text-brand-strong' : leading ? '' : 'text-ink-muted'}`}
      >
        <span className="sr-only">Place </span>
        {count(row.position)}
      </span>
      <Avatar
        name={named ? row.displayName : undefined}
        tone={row.me ? 'bg-brand text-on-brand' : TONES[row.position % TONES.length]}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={`flex min-w-0 ${leading ? 'font-black' : 'font-extrabold'}`}>
          <span className="truncate">
            {named ? (
              <Link to={`/u/${row.handle}`} className="rounded-sm hover:underline">
                {row.displayName}
              </Link>
            ) : row.me ? (
              'Toi'
            ) : (
              'Joueur privé'
            )}
          </span>
          {/* Hors de la troncature : un nom long ne cache jamais que la ligne est la sienne. */}
          {named && row.me && <span className="shrink-0 whitespace-pre"> (toi)</span>}
        </span>
        <span className="text-[0.8125rem] font-bold text-ink-muted">{rankLabel(row.rank)}</span>
      </span>
      <RankEmblem rank={row.rank} size={26} />
      <span className="min-w-[3.875rem] shrink-0 text-right font-mono text-[0.9375rem]">
        {shortPoints(row.points)}
      </span>
    </li>
  )
}

/** Le bandeau « Toi » : sa place, son rang et ses points, même quand sa ligne n'est pas sur les pages affichées. */
function Mine({ mine, name }: { mine: RankedLadderMine; name: string | undefined }) {
  return (
    <section
      aria-label="Ta place"
      className="flex items-center gap-3 rounded-[1.25rem] border-2 border-brand bg-brand-soft px-3.5 py-2.5"
    >
      <span className="font-mono text-[0.9375rem] text-brand-strong">
        <span className="sr-only">Place </span>
        {count(mine.position)}
      </span>
      <Avatar name={name || 'Toi'} tone="bg-brand text-on-brand" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-black">Toi</span>
        <span className="text-[0.8125rem] font-extrabold text-ink-soft">
          Parmi les {mine.topPercent} % les mieux classés · {rankLabel(mine.rank)}
        </span>
      </span>
      <RankEmblem rank={mine.rank} size={28} />
      <span className="shrink-0 font-mono text-[0.9375rem]">{shortPoints(mine.points)}</span>
    </section>
  )
}

/**
 * Pas de place sur l'échelle : le placement n'est pas fini, ou rien n'a été joué cette saison. On dit ce qu'il reste à
 * jouer, d'après la place du joueur dans ce sujet, quand il le suit.
 */
function NotRanked({ subject, standing }: { subject: string; standing: SubjectRank | undefined }) {
  const left = standing ? Math.max(standing.placementDuels - standing.seasonDuels, 0) : undefined
  const started = standing !== undefined && standing.seasonDuels > 0 && left !== undefined
  return (
    <section
      aria-label="Ta place"
      className="flex flex-col items-start gap-2 rounded-[1.25rem] border-2 border-line-strong bg-surface px-4 py-3"
    >
      <p className="text-[0.9375rem] font-extrabold">
        {started && left > 0
          ? `Tu n’es pas encore sur l’échelle : il te reste ${duels(left)} de placement.`
          : `Tu n’es pas encore sur l’échelle : ${duels(standing?.placementDuels ?? 5)} de placement cette saison, et tu y entres.`}
      </p>
      <Link to={rankedPath(subject)} className={button({ variant: 'secondary', size: 'sm' })}>
        Jouer un duel
      </Link>
    </section>
  )
}

/** Ce que l'échelle montre de chacun, et le réglage qui en décide : jamais changé à la place de l'utilisateur. */
function Privacy({ publicProfile }: { publicProfile: boolean }) {
  return (
    <div className="mt-2 flex flex-col items-center gap-0.5 text-center">
      <p className="max-w-sm text-[0.8125rem] font-bold text-ink-muted">
        Seuls les profils publics ont leur nom ici.{' '}
        {publicProfile
          ? 'Le tien est public : ton nom figure sur ta ligne.'
          : 'Le tien est privé : ta ligne n’a pas de nom, toi seul sais que c’est la tienne.'}
      </p>
      <Link
        to={PUBLIC_PROFILE_SETTING}
        className="p-2 text-[0.9375rem] font-black text-brand-strong underline"
      >
        {publicProfile ? 'Régler mon profil public' : 'Rendre mon profil public'}
      </Link>
    </div>
  )
}

/**
 * L'échelle d'un sujet (planche `Echelle`, ADR 0083) : les joueurs classés cette saison, du premier au dernier, par
 * pages. Seuls les profils publics y ont leur nom ; la place de celui qui lit est toujours dite. L'onglet « Mes amis »
 * de la planche n'est pas servi : il n'est pas affiché.
 */
export function LadderPage() {
  const { subject = '' } = useParams()
  const ladder = useRankedLadder(subject)
  const first = ladder.data?.pages[0]

  return (
    <section className="flex flex-col gap-3">
      <header className="flex items-center gap-1">
        <Link
          to={rankedPath(subject)}
          aria-label="Retour au classé"
          className="-ml-2.5 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft"
        >
          <CaretLeft weight="bold" aria-hidden className="size-6" />
        </Link>
        <div className="min-w-0 flex-1">
          {/* La ligne de la saison garde sa place pendant le chargement : rien ne bouge quand elle arrive. */}
          <p className={`min-h-[1.125rem] text-xs text-ink-muted ${eyebrow()}`}>
            Classé{first && ` · Saison ${first.season}`}
          </p>
          <h1 className={heading()}>L’échelle{first && ` ${first.title}`}</h1>
        </div>
      </header>
      {ladder.isPending ? (
        <LoadingState label="Chargement de l’échelle…" shape="card" />
      ) : ladder.isError && !first ? (
        ladder.error instanceof ApiError && ladder.error.status === NOT_FOUND ? (
          // Un sujet inconnu n'est pas une panne : rien à réessayer.
          <p role="alert" className="font-bold">
            Ce sujet n’existe pas, ou il n’a pas encore d’échelle.
          </p>
        ) : (
          <ErrorState
            message="Impossible de charger l’échelle."
            onRetry={() => void ladder.refetch()}
          />
        )
      ) : (
        first && (
          <Ladder
            first={first}
            rows={ladder.data.pages.flatMap((page) => page.rows)}
            hasMore={ladder.hasNextPage}
            loadingMore={ladder.isFetchingNextPage}
            failedMore={ladder.isFetchNextPageError}
            onMore={() => void ladder.fetchNextPage()}
          />
        )
      )}
    </section>
  )
}

function Ladder({
  first,
  rows,
  hasMore,
  loadingMore,
  failedMore,
  onMore,
}: {
  first: RankedLadder
  rows: RankedLadderRow[]
  hasMore: boolean
  loadingMore: boolean
  failedMore: boolean
  onMore: () => void
}) {
  const overview = useRankedOverview()
  const profile = useProfile()
  const standing = overview.data?.subjects.find((entry) => entry.subject === first.subject)
  const mine = first.mine as RankedLadderMine | null | undefined

  if (first.players === 0) {
    return (
      <EmptyState
        layout="page"
        pose="waving"
        title="Personne sur l’échelle pour l’instant"
        text="La saison commence : les premiers joueurs apparaîtront ici après leurs cinq duels de placement."
      >
        <Link to={rankedPath(first.subject)} className={button({ variant: 'sun', size: 'lg' })}>
          Jouer un duel de placement
        </Link>
      </EmptyState>
    )
  }
  const atDepth = !hasMore && rows.length >= LADDER_DEPTH && first.players > rows.length
  return (
    <>
      <p className="text-[0.9375rem] font-bold text-ink-muted">
        {count(first.players)} joueur{first.players > 1 ? 's' : ''} classé
        {first.players > 1 ? 's' : ''} cette saison.
      </p>
      <section aria-label="Les meilleurs" className={`${card()} px-4.5 py-2.5`}>
        <ol className="flex flex-col">
          {rows.map((row) => (
            <Row key={row.position} row={row} />
          ))}
        </ol>
        {hasMore && (
          <div className="flex flex-col items-center gap-1 pt-2 pb-1">
            {/* Un bouton, pas un défilement sans fin : le clavier atteint toujours ce qui suit la liste. */}
            <button
              type="button"
              disabled={loadingMore}
              onClick={onMore}
              className={button({ variant: 'secondary', size: 'sm' })}
            >
              {loadingMore ? 'Chargement…' : 'Voir plus'}
            </button>
            {failedMore && (
              <p role="alert" className="text-sm font-bold text-danger-strong">
                La suite n’a pas pu venir. Réessaie.
              </p>
            )}
          </div>
        )}
        {atDepth && (
          <p className="pt-2 pb-1 text-center text-[0.8125rem] font-bold text-ink-muted">
            L’échelle s’arrête à la {count(LADDER_DEPTH)}e place.
          </p>
        )}
      </section>
      {mine ? (
        <Mine mine={mine} name={profile.data?.displayName} />
      ) : (
        <NotRanked subject={first.subject} standing={standing} />
      )}
      <Privacy publicProfile={first.publicProfile} />
    </>
  )
}
