import { CheckCircle } from '@phosphor-icons/react'
import { useState, type FormEvent, type ReactNode } from 'react'
import {
  useAcceptDuoQuest,
  useProposeDuoQuest,
  useWithdrawDuoQuest,
  type DuoQuest,
  type DuoQuestBoard,
  type DuoQuestKind,
  type Friend,
} from '../api/friends'
import { button } from '../components/ui/button'
import { card } from '../components/ui/card'
import { chip } from '../components/ui/chip'
import { SegmentedProgress } from '../components/ui/SegmentedProgress'
import { heading } from '../components/ui/typography'
import { useFocusOnAppear } from '../components/useFocusOnAppear'
import {
  daysLeftLabel,
  friendProblem,
  questGoal,
  questHint,
  questName,
  questUnit,
} from './friendText'

/** Au-delà, une progression (150 cartes) se lit mieux sur une barre continue que sur des segments. */
const MAX_SEGMENTS = 12

/** Le choix d'une quête : choisi, un contour plus épais et un fond doux, comme un segment des planches. */
const KIND_ON = 'border-[3px] border-brand bg-brand-soft font-black'
const KIND_OFF = 'border-2 border-line-strong bg-surface font-extrabold'

const TEXT = 'text-[0.9375rem] leading-snug font-bold text-ink-soft'

/** « Avec Hugo : terminer 12 leçons cette semaine ». */
const sentence = (quest: DuoQuest) =>
  `Avec ${quest.friendName} : ${questGoal(quest.kind, quest.target)} cette semaine`

/** Toujours là, pour qu'un lecteur d'écran annonce le message quand il arrive. */
function Problem({ error }: { error: unknown }) {
  return (
    <p role="alert" className="text-[0.9375rem] font-bold text-danger-strong empty:hidden">
      {error ? friendProblem(error) : null}
    </p>
  )
}

/** Une action qui efface la quête pour les deux : elle demande d'abord une confirmation, qui dit ce que cela change. */
function Withdrawal({
  quest,
  label,
  question,
  confirm,
  keep,
}: {
  quest: DuoQuest
  label: string
  question: string
  confirm: string
  keep: string
}) {
  const withdraw = useWithdrawDuoQuest()
  const [confirming, setConfirming] = useState(false)
  const cancel = useFocusOnAppear<HTMLButtonElement>(confirming)

  if (!confirming) {
    return (
      <>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={`-ml-5 self-start ${button({ variant: 'ghost', size: 'md' })}`}
        >
          {label}
        </button>
        <Problem error={withdraw.error} />
      </>
    )
  }
  return (
    <div
      role="group"
      aria-labelledby="quest-withdrawal"
      className="flex flex-col gap-2.5 rounded-xl bg-danger-soft p-3.5"
    >
      <p id="quest-withdrawal" className="text-[0.9375rem] leading-snug font-bold">
        {question}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={withdraw.isPending}
          onClick={() => withdraw.mutate(quest.id, { onSettled: () => setConfirming(false) })}
          className={button({ variant: 'danger', size: 'md' })}
        >
          {confirm}
        </button>
        <button
          ref={cancel}
          type="button"
          disabled={withdraw.isPending}
          onClick={() => setConfirming(false)}
          className={button({ variant: 'ghost', size: 'md' })}
        >
          {keep}
        </button>
      </div>
    </div>
  )
}

/** La progression des deux amis, plafonnée à l'objectif, puis la part de chacun. */
function QuestProgress({ quest }: { quest: DuoQuest }) {
  const progress = quest.progress ?? 0
  const label = `${progress} ${questUnit(quest.kind)} sur ${quest.target}`
  return (
    <>
      <div className="flex items-center gap-3">
        {quest.target <= MAX_SEGMENTS ? (
          <SegmentedProgress total={quest.target} filled={progress} label={label} />
        ) : (
          <progress
            value={progress}
            max={quest.target}
            aria-label={label}
            className="h-3 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-surface-sunken [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-brand"
          />
        )}
        <span aria-hidden="true" className="shrink-0 text-base font-black">
          {progress} / {quest.target}
        </span>
      </div>
      {quest.myPart != null && quest.friendPart != null && (
        <p className="text-[0.8125rem] font-bold text-ink-muted">
          Toi : {quest.myPart} · {quest.friendName} : {quest.friendPart}
        </p>
      )}
    </>
  )
}

/** La quête de la semaine : proposée et en attente, en cours, ou terminée. */
function CurrentQuest({ quest }: { quest: DuoQuest }) {
  if (quest.status === 'COMPLETED') {
    return (
      <>
        <p className="flex items-center gap-2 text-base font-black text-success-strong">
          <CheckCircle weight="fill" aria-hidden className="size-6 shrink-0 text-success" />
          Quête terminée !
        </p>
        <p className={TEXT}>{sentence(quest)}</p>
        <QuestProgress quest={quest} />
        <p className={TEXT}>
          Vous avez gagné {quest.xp} XP chacun. Une nouvelle quête à deux lundi.
        </p>
      </>
    )
  }
  if (quest.status === 'PROPOSED') {
    return (
      <>
        <p className={TEXT}>{sentence(quest)}</p>
        <p className="text-[0.9375rem] font-black">
          En attente de la réponse de {quest.friendName}.
        </p>
        <Withdrawal
          quest={quest}
          label="Annuler ma proposition"
          question={`Annuler ta proposition ? ${quest.friendName} ne pourra plus l’accepter.`}
          confirm="Oui, annuler"
          keep="Non, attendre"
        />
      </>
    )
  }
  return (
    <>
      <p className={TEXT}>{sentence(quest)}</p>
      <QuestProgress quest={quest} />
      <Withdrawal
        quest={quest}
        label="Abandonner la quête"
        question={`Abandonner cette quête ? Elle s’efface pour ${quest.friendName} aussi, et vous pourrez en commencer une autre.`}
        confirm="Oui, abandonner"
        keep="Non, continuer"
      />
    </>
  )
}

/** Les quêtes que des amis proposent : en accepter une engage pour la semaine, les refuser les efface. */
function Proposals({ proposals }: { proposals: DuoQuest[] }) {
  const accept = useAcceptDuoQuest()
  const refuse = useWithdrawDuoQuest()
  const busy = accept.isPending || refuse.isPending
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-[0.9375rem] font-black">
        {proposals.length > 1 ? 'Tes amis te proposent' : 'Une proposition pour toi'}
      </h3>
      <ul className="flex flex-col gap-2.5">
        {proposals.map((proposal) => (
          <li key={proposal.id} className="flex flex-col gap-2.5 rounded-xl bg-brand-soft p-3.5">
            <p className="text-[0.9375rem] leading-snug font-bold">
              <strong className="font-black">{proposal.friendName}</strong> te propose de{' '}
              {questGoal(proposal.kind, proposal.target)} cette semaine.{' '}
              <span className="font-black whitespace-nowrap text-brand-strong">
                +{proposal.xp} XP chacun
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                aria-label={`Accepter la quête de ${proposal.friendName}`}
                onClick={() => {
                  refuse.reset()
                  accept.mutate(proposal.id)
                }}
                className={button({ size: 'md' })}
              >
                Accepter
              </button>
              <button
                type="button"
                disabled={busy}
                aria-label={`Refuser la quête de ${proposal.friendName}`}
                onClick={() => {
                  accept.reset()
                  refuse.mutate(proposal.id)
                }}
                className={button({ variant: 'ghost', size: 'md' })}
              >
                Refuser
              </button>
            </div>
          </li>
        ))}
      </ul>
      <Problem error={accept.error ?? refuse.error} />
    </div>
  )
}

/** Proposer une quête : un ami, puis une sorte du catalogue, avec son objectif et l'XP qu'elle rapporte à chacun. */
function ProposalForm({ board, friends }: { board: DuoQuestBoard; friends: Friend[] }) {
  const propose = useProposeDuoQuest()
  const [chosenFriend, setChosenFriend] = useState<string>()
  const [chosenKind, setChosenKind] = useState<DuoQuestKind>()
  // Un seul ami : il est choisi d'office. Sinon, le premier de la liste, celui de la plus longue série.
  const friendshipId = chosenFriend ?? friends[0]?.friendshipId
  const kind = chosenKind ?? board.kinds[0]?.kind

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (propose.isPending || !friendshipId || !kind) return
    propose.mutate({ friendshipId, kind })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3.5">
      <p className={TEXT}>
        Un objectif à atteindre à deux d’ici dimanche. Ce que vous avez fait depuis lundi compte
        déjà.
      </p>
      {friends.length > 1 && (
        <fieldset>
          <legend className="mb-2 text-[0.9375rem] font-black">Avec qui ?</legend>
          <div className="flex flex-wrap gap-2">
            {friends.map((friend) => {
              const on = friend.friendshipId === friendshipId
              return (
                <button
                  key={friend.friendshipId}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setChosenFriend(friend.friendshipId)}
                  className={chip({ selected: on })}
                >
                  {on && <CheckCircle weight="fill" aria-hidden className="size-5" />}
                  {friend.displayName}
                </button>
              )
            })}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend className="mb-2 text-[0.9375rem] font-black">Quelle quête ?</legend>
        <div className="flex flex-col gap-2">
          {board.kinds.map((info) => {
            const on = info.kind === kind
            return (
              <button
                key={info.kind}
                type="button"
                aria-pressed={on}
                onClick={() => setChosenKind(info.kind)}
                className={`flex min-h-14 items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-[0.9375rem] text-ink ${on ? KIND_ON : KIND_OFF}`}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span>{questName(info.kind, info.target)}</span>
                    <span className="text-sm font-black text-brand-strong">
                      +{info.xp} XP chacun
                    </span>
                  </span>
                  <span className="text-[0.8125rem] font-bold text-ink-muted">
                    {questHint(info.kind)}
                  </span>
                </span>
                {/* La coche dit le choix, avec le contour : jamais la seule couleur. */}
                <CheckCircle
                  weight="fill"
                  aria-hidden
                  className={`size-5 shrink-0 text-brand ${on ? '' : 'invisible'}`}
                />
              </button>
            )
          })}
        </div>
      </fieldset>
      <button
        type="submit"
        aria-disabled={propose.isPending}
        className={`w-full md:w-auto md:min-w-56 md:self-start ${button({ size: 'lg' })} ${propose.isPending ? 'opacity-50' : ''}`}
      >
        {friends.length === 1 ? `Proposer à ${friends[0].displayName}` : 'Proposer la quête'}
      </button>
      <Problem error={propose.error} />
    </form>
  )
}

function Frame({ aside, children }: { aside?: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby="duo-quest-title"
      className={`flex flex-col gap-3 md:rounded-3xl ${card()}`}
    >
      <div className="flex items-baseline gap-2">
        <h2 id="duo-quest-title" className={`flex-1 ${heading({ size: 'md' })}`}>
          Quête à deux
        </h2>
        {aside && (
          <span className="shrink-0 text-[0.8125rem] font-black text-warning">{aside}</span>
        )}
      </div>
      {children}
    </section>
  )
}

/**
 * La quête à deux (ADR 0081) : celle de la semaine, proposée, en cours ou terminée ; les propositions reçues ; et, sans
 * quête, de quoi en proposer une. Un compte n'en a qu'une par semaine : tant qu'il en a une, il n'en propose pas
 * d'autre, et accepter une proposition lui est refusé, avec son message.
 */
export function DuoQuestSection({ board, friends }: { board: DuoQuestBoard; friends: Friend[] }) {
  const quest = board.quest ?? undefined
  const running = quest && quest.status !== 'COMPLETED'
  return (
    <Frame aside={running ? daysLeftLabel(quest.daysLeft) : undefined}>
      {quest && <CurrentQuest quest={quest} />}
      {board.proposals.length > 0 && <Proposals proposals={board.proposals} />}
      {!quest && <ProposalForm board={board} friends={friends} />}
    </Frame>
  )
}
