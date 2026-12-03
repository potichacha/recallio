import { useState } from 'react'
import { useRemoveFriend, type Friend } from '../api/friends'
import { button } from '../components/ui/button'
import { card } from '../components/ui/card'
import { heading } from '../components/ui/typography'
import { useFocusOnAppear } from '../components/useFocusOnAppear'
import { FriendAvatar, WeekDots } from './friendParts'
import { friendProblem, plural } from './friendText'

/**
 * Retirer un ami ne se rattrape pas, et emporte la quête à deux en cours (ADR 0081) : la confirmation le dit avant.
 * Elle reçoit le focus en apparaissant.
 */
function RemovalConfirmation({
  friend,
  busy,
  onConfirm,
  onCancel,
}: {
  friend: Friend
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const cancel = useFocusOnAppear<HTMLButtonElement>(true)
  const id = `remove-${friend.friendshipId}`
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="mt-2 flex flex-col gap-2.5 rounded-xl bg-danger-soft p-3.5"
    >
      <p id={id} className="text-[0.9375rem] leading-snug font-bold">
        <strong className="font-black">Retirer {friend.displayName} de tes amis ?</strong> Votre
        série à deux s’arrête, et votre quête à deux en cours part avec elle. {friend.displayName}{' '}
        ne reçoit aucun message.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={button({ variant: 'danger', size: 'md' })}
        >
          Oui, retirer
        </button>
        <button
          ref={cancel}
          type="button"
          disabled={busy}
          onClick={onCancel}
          className={button({ variant: 'ghost', size: 'md' })}
        >
          Non, garder
        </button>
      </div>
    </div>
  )
}

/**
 * Les amis (ADR 0081), la plus longue série à deux d'abord : le nom affiché, la série à deux, les jours tenus de la
 * semaine, et de quoi retirer chacun. C'est tout ce que le serveur rend d'un ami.
 */
export function FriendList({ friends }: { friends: Friend[] }) {
  const remove = useRemoveFriend()
  const [confirming, setConfirming] = useState<string>()

  return (
    <section
      aria-labelledby="friend-list-title"
      className={`flex flex-col md:rounded-3xl ${card()}`}
    >
      <h2 id="friend-list-title" className={heading({ size: 'md' })}>
        Tes amis
      </h2>
      <ul aria-labelledby="friend-list-title" className="mt-1 flex flex-col divide-y-2 divide-line">
        {friends.map((friend) => (
          <li key={friend.friendshipId} className="py-2.5">
            <div className="flex items-center gap-3">
              <FriendAvatar name={friend.displayName} friendshipId={friend.friendshipId} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-extrabold">{friend.displayName}</p>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] font-bold text-ink-muted">
                  {friend.duoStreak.days > 0
                    ? `Série à deux : ${plural(friend.duoStreak.days, 'jour')}`
                    : 'Pas encore de série à deux'}
                  <WeekDots week={friend.week} heldDays={friend.heldDays} />
                </p>
              </div>
              {confirming !== friend.friendshipId && (
                <button
                  type="button"
                  aria-label={`Retirer ${friend.displayName}`}
                  onClick={() => {
                    remove.reset()
                    setConfirming(friend.friendshipId)
                  }}
                  className={`shrink-0 ${button({ variant: 'ghost', size: 'md' })}`}
                >
                  Retirer
                </button>
              )}
            </div>
            {confirming === friend.friendshipId && (
              <RemovalConfirmation
                friend={friend}
                busy={remove.isPending}
                onConfirm={() =>
                  remove.mutate(friend.friendshipId, { onSuccess: () => setConfirming(undefined) })
                }
                onCancel={() => setConfirming(undefined)}
              />
            )}
          </li>
        ))}
      </ul>
      {/* Toujours là, pour qu'un lecteur d'écran annonce le message quand il arrive. */}
      <p role="alert" className="text-[0.9375rem] font-bold text-danger-strong empty:hidden">
        {remove.isError ? friendProblem(remove.error) : null}
      </p>
    </section>
  )
}
