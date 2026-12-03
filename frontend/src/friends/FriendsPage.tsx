import { CaretLeft, ChartBar, Plus, Star } from '@phosphor-icons/react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import {
  createFriendInvitation,
  useDuoQuests,
  useFriendInvitation,
  useFriendLeague,
  useFriends,
  useInvitationCreated,
  type CreatedFriendInvitation,
} from '../api/friends'
import { EmptyState } from '../components/states/EmptyState'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { card } from '../components/ui/card'
import { heading } from '../components/ui/typography'
import { DuoQuestSection } from './DuoQuestSection'
import { DuoStreakBanner } from './DuoStreakBanner'
import { FriendList } from './FriendList'
import { friendProblem } from './friendText'
import { InvitePanel } from './InvitePanel'
import { INVITE_PATH } from './invitationLink'
import { WeekLeague } from './WeekLeague'

/** La flamme de la série, sur sa pastille. */
function FlameIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[1.375rem]">
      <path
        d="M12 2c1 5 6 6 6 12a6 6 0 0 1-12 0c0-2 1-4 2-5 0 2 1 3 2 3 0-4-1-6 2-10z"
        className="fill-flame"
      />
    </svg>
  )
}

function Feature({ tone, icon, children }: { tone: string; icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-center gap-3 text-[0.9375rem] font-extrabold">
      <span
        className={`flex size-10 shrink-0 items-center justify-center rounded-[0.8125rem] ${tone}`}
      >
        {icon}
      </span>
      {children}
    </p>
  )
}

/** Sans ami (planche `Vide`) : à quoi sert l'écran, et les deux gestes pour commencer. */
function NoFriends({ onInvite, inviting }: { onInvite: () => void; inviting: boolean }) {
  return (
    <EmptyState
      layout="page"
      pose="waving"
      title="À deux, on tient mieux"
      text="Tu n’as pas encore d’amis ici. Invite quelqu’un qui prépare aussi un entretien."
    >
      <div className={`flex flex-col gap-3 md:rounded-3xl ${card()}`}>
        <Feature tone="bg-sun-soft" icon={<FlameIcon />}>
          Une série à deux, qui tient si chacun fait sa part
        </Feature>
        <Feature
          tone="bg-brand-soft"
          icon={<Star weight="fill" aria-hidden className="size-[1.375rem] text-brand-strong" />}
        >
          Des quêtes à finir ensemble dans la semaine
        </Feature>
        <Feature
          tone="bg-success-soft"
          icon={
            <ChartBar weight="bold" aria-hidden className="size-[1.375rem] text-success-strong" />
          }
        >
          Une ligue classée sur la régularité, pas sur le score
        </Feature>
      </div>
      {!inviting && (
        <div className="flex flex-col gap-3.5 md:flex-row">
          <button
            type="button"
            onClick={onInvite}
            className={`w-full md:w-auto md:min-w-56 ${button({ size: 'lg' })}`}
          >
            <Plus weight="bold" aria-hidden className="size-5" />
            Inviter un ami
          </button>
          <Link
            to={INVITE_PATH}
            className={`w-full md:w-auto ${button({ variant: 'secondary', size: 'lg' })}`}
          >
            J’ai reçu un lien d’invitation
          </Link>
        </div>
      )}
    </EmptyState>
  )
}

/**
 * L'écran « Amis » (planche `Amis`, ADR 0081) : la série à deux avec l'ami de la plus longue, la quête à deux, la ligue
 * de la semaine, puis tous ses amis. On ne devient amis que par un lien : « Inviter » le crée. Rien ne s'affiche avant
 * que les amis, la ligue et les quêtes soient lus : l'écran arrive d'un bloc, sans rien déplacer.
 */
export function FriendsPage() {
  const friends = useFriends()
  const league = useFriendLeague()
  const quests = useDuoQuests()
  const invitation = useFriendInvitation()
  const remember = useInvitationCreated()
  const [inviting, setInviting] = useState(false)
  // Le lien créé pendant cette visite. Il ne vit qu'ici : ni adresse, ni stockage, ni cache.
  const [created, setCreated] = useState<CreatedFriendInvitation>()
  const [creating, setCreating] = useState(false)
  const [creationProblem, setCreationProblem] = useState<string>()

  const create = async () => {
    if (creating) return
    setCreationProblem(undefined)
    setCreating(true)
    try {
      const link = await createFriendInvitation()
      remember(link)
      setCreated(link)
    } catch (error) {
      setCreationProblem(friendProblem(error))
    } finally {
      setCreating(false)
    }
  }

  /** « Inviter » crée le lien aussitôt, sauf s'il en remplacerait un qui marche : le panneau prévient d'abord. */
  const invite = () => {
    setInviting(true)
    if (!created && invitation.data?.active === false) void create()
  }

  const queries = [friends, league, quests, invitation]
  const failed = queries.some((query) => query.isError)
  const loaded = friends.data && league.data && quests.data && invitation.data

  return (
    <section className="flex flex-col gap-3.5">
      <header className="flex items-center gap-1">
        <Link
          to="/"
          aria-label="Retour à l’accueil"
          className="-ml-2.5 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft"
        >
          <CaretLeft weight="bold" aria-hidden className="size-6" />
        </Link>
        <h1 className={`flex-1 ${heading()}`}>Amis</h1>
        {/* Sans ami, « Inviter » est l'action principale, en bas de l'état vide. */}
        {loaded && friends.data.friends.length > 0 && (
          <button
            type="button"
            aria-expanded={inviting}
            onClick={inviting ? () => setInviting(false) : invite}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-brand bg-surface px-3.5 text-[0.9375rem] font-black text-brand-strong"
          >
            <Plus weight="bold" aria-hidden className="size-[1.125rem]" />
            Inviter
          </button>
        )}
      </header>

      {failed ? (
        <ErrorState
          message="Impossible de charger tes amis."
          onRetry={() =>
            queries.filter((query) => query.isError).forEach((query) => void query.refetch())
          }
        />
      ) : !loaded ? (
        <LoadingState label="Chargement de tes amis…" shape="card" />
      ) : (
        <>
          {inviting && (
            <InvitePanel
              invitation={invitation.data}
              created={created}
              creating={creating}
              problem={creationProblem}
              onCreate={() => void create()}
              onRevoked={() => setCreated(undefined)}
              onClose={() => setInviting(false)}
            />
          )}
          {friends.data.friends.length === 0 ? (
            <NoFriends onInvite={invite} inviting={inviting} />
          ) : (
            <>
              <DuoStreakBanner
                friend={friends.data.friends[0]}
                myName={league.data.entries.find((entry) => entry.me)?.displayName ?? ''}
              />
              <DuoQuestSection board={quests.data} friends={friends.data.friends} />
              {league.data.entries.length > 0 && <WeekLeague league={league.data} />}
              <FriendList friends={friends.data.friends} />
              <p className="text-center text-[0.8125rem] leading-[1.4] font-bold text-ink-muted">
                Seuls tes amis te voient ici. Ton profil reste privé tant que tu ne l’ouvres pas.
              </p>
            </>
          )}
        </>
      )}
    </section>
  )
}
