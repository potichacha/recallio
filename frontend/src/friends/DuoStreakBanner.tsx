import type { Friend } from '../api/friends'
import { FriendAvatar } from './friendParts'
import { duoStreakTitle, duoStreakWord } from './friendText'

/** La flamme de la série, comme sur la planche : posée sur le jaune, elle garde ses couleurs dans les deux thèmes. */
function Flame() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-10 shrink-0">
      <path
        d="M12 2c1 5 6 6 6 12a6 6 0 0 1-12 0c0-2 1-4 2-5 0 2 1 3 2 3 0-4-1-6 2-10z"
        className="fill-sun-flame"
      />
      <path
        d="M12 13c1 2 3 2 3 4.5a3 3 0 0 1-6 0c0-1.5 1-2 1.5-3 .5 1 1 .5 1.5-1.5z"
        className="fill-white"
      />
    </svg>
  )
}

/**
 * La série à deux (ADR 0081), pour l'ami de la plus longue : les jours que les deux ont tenus de suite, et la phrase du
 * jour, selon qui a déjà tenu le sien. Le bandeau est jaune dans les deux thèmes, comme le bouton de la carte
 * « Aujourd'hui ».
 */
export function DuoStreakBanner({ friend, myName }: { friend: Friend; myName: string }) {
  return (
    <section
      aria-labelledby="duo-streak-title"
      className="flex items-center gap-3.5 rounded-2xl bg-sun p-4.5 text-on-sun shadow-press-sun"
    >
      <div className="flex shrink-0">
        <FriendAvatar
          name={myName}
          size="lg"
          className="border-[3px] border-sun bg-brand text-on-brand"
        />
        <FriendAvatar
          name={friend.displayName}
          size="lg"
          className="-ml-3.5 border-[3px] border-sun bg-white text-on-sun"
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-black tracking-[0.075rem] uppercase">Série à deux</p>
        <h2
          id="duo-streak-title"
          className="mt-0.5 text-[1.625rem] leading-[1.1] font-black tracking-[-0.025rem] break-words"
        >
          {duoStreakTitle(friend)}
        </h2>
        <p className="mt-1 text-sm leading-snug font-extrabold">{duoStreakWord(friend)}</p>
      </div>
      <Flame />
    </section>
  )
}
