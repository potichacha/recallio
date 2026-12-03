import type { FriendLeague, FriendLeagueEntry } from '../api/friends'
import { card } from '../components/ui/card'
import { heading } from '../components/ui/typography'
import { FriendAvatar, WeekDots } from './friendParts'

/** Le fond d'une ligne : la sienne à la couleur de la marque, la première place en jaune pâle, les autres nues. */
function rowStyle(entry: FriendLeagueEntry): string {
  if (entry.me) return '-mx-2.5 rounded-xl border-2 border-brand bg-brand-soft px-2 py-1.5'
  // Tout le monde à zéro partage la première place : personne ne mène encore.
  if (entry.rank === 1 && entry.heldDays > 0) return '-mx-2.5 rounded-xl bg-sun-soft px-2.5 py-2'
  return 'py-2'
}

function Row({ entry }: { entry: FriendLeagueEntry }) {
  const leading = entry.me || (entry.rank === 1 && entry.heldDays > 0)
  return (
    <li className={`flex items-center gap-3 ${rowStyle(entry)}`}>
      <span
        className={`w-[1.125rem] shrink-0 text-base font-black ${entry.me ? 'text-brand-strong' : leading ? '' : 'text-ink-muted'}`}
      >
        <span className="sr-only">Rang </span>
        {entry.rank}
      </span>
      <FriendAvatar name={entry.displayName} friendshipId={entry.friendshipId} />
      <span
        className={`min-w-0 flex-1 truncate text-base ${leading ? 'font-black' : 'font-extrabold'}`}
      >
        {entry.me ? 'Toi' : entry.displayName}
      </span>
      <WeekDots week={entry.week} heldDays={entry.heldDays} />
      <span aria-hidden="true" className="w-[1.125rem] shrink-0 text-right text-base font-black">
        {entry.heldDays}
      </span>
    </li>
  )
}

/**
 * La ligue de la semaine (ADR 0081) : l'utilisateur et ses amis, classés sur leurs jours tenus, et sur rien d'autre. Le
 * rang est celui que rend le serveur : les ex æquo partagent le leur. Ni promotion, ni historique.
 */
export function WeekLeague({ league }: { league: FriendLeague }) {
  return (
    <section
      aria-labelledby="league-title"
      className={`flex flex-col gap-1 md:rounded-3xl ${card()} pb-2.5`}
    >
      <div className="flex items-baseline gap-2">
        <h2 id="league-title" className={`flex-1 ${heading({ size: 'md' })}`}>
          Ligue de la semaine
        </h2>
        <span className="text-[0.8125rem] font-extrabold text-ink-muted">Jours tenus</span>
      </div>
      <ol aria-labelledby="league-title" className="mt-1.5 flex flex-col gap-0.5">
        {league.entries.map((entry) => (
          <Row key={entry.friendshipId ?? 'me'} entry={entry} />
        ))}
      </ol>
    </section>
  )
}
