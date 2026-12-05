import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { NotFoundState } from '../components/states/NotFoundState'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/errors'
import {
  useDeleteGroup,
  useGroup,
  useLeaveGroup,
  useRemoveMember,
  type Group,
  type GroupMember,
} from '../api/groups'
import { PageHeader } from '../components/ui/PageHeader'
import { ChallengesPanel } from './ChallengesPanel'
import { GroupSettingsPanel } from './GroupSettingsPanel'
import { InvitationPanel } from './InvitationPanel'
import { LeaderboardPanel } from './LeaderboardPanel'
import { LivePanel } from './LivePanel'
import { heading } from '../components/ui/typography'

/**
 * Un groupe : ses réglages et ses membres. Le créateur les gère, invite et peut supprimer le groupe ; un membre peut le
 * quitter.
 */
export function GroupPage() {
  const { groupId = '' } = useParams()
  const group = useGroup(groupId)

  if (group.error instanceof ApiError && group.error.status === 404) {
    return (
      <NotFoundState
        title="Groupe introuvable"
        text="Ce groupe n’existe plus, ou tu n’en fais pas partie."
        back={{ to: '/groups', label: 'Retour à mes groupes' }}
      />
    )
  }

  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        back={{ to: '/groups', label: 'Mes groupes' }}
        eyebrow="Groupe"
        title={group.data?.name ?? 'Chargement…'}
      />
      {group.isPending && <LoadingState label="Chargement du groupe…" shape="rows" />}
      {group.isError && (
        <ErrorState
          message="Impossible de charger le groupe."
          onRetry={() => void group.refetch()}
        />
      )}
      {group.data && (
        <>
          <GroupSettingsPanel group={group.data} />
          <LeaderboardPanel groupId={group.data.id} />
          <ChallengesPanel group={group.data} />
          {/* Une partie live porte sur un sujet du groupe : rien à lancer tant qu'il n'en a pas. */}
          {group.data.settings.subjects.length > 0 && <LivePanel group={group.data} />}
          <MemberList group={group.data} />
          {group.data.myRole === 'OWNER' ? (
            <>
              <InvitationPanel groupId={group.data.id} />
              <DeleteGroup groupId={group.data.id} />
            </>
          ) : (
            <LeaveGroup groupId={group.data.id} />
          )}
        </>
      )}
    </section>
  )
}

function MemberList({ group }: { group: Group }) {
  const remove = useRemoveMember()
  const isOwner = group.myRole === 'OWNER'

  return (
    <section aria-labelledby="members-title" className="flex flex-col gap-2">
      <h2 id="members-title" className={heading({ size: 'md' })}>
        Membres ({group.members.length})
      </h2>
      <ul className="flex flex-col gap-2">
        {group.members.map((member) => (
          <li
            key={member.userId}
            className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-3 shadow-relief"
          >
            <span>
              {member.displayName}
              {member.me && <span className="text-ink-muted"> (toi)</span>}
              <RoleBadge member={member} />
            </span>
            {isOwner && member.role !== 'OWNER' && (
              <button
                type="button"
                onClick={() => remove.mutate({ groupId: group.id, userId: member.userId })}
                disabled={remove.isPending}
                aria-label={`Retirer ${member.displayName}`}
                className="text-sm text-danger hover:underline disabled:opacity-50"
              >
                Retirer
              </button>
            )}
          </li>
        ))}
      </ul>
      {remove.isError && (
        <p role="alert" className="text-sm font-bold text-danger-strong">
          Le membre n'a pas pu être retiré.
        </p>
      )}
    </section>
  )
}

function RoleBadge({ member }: { member: GroupMember }) {
  if (member.role !== 'OWNER') return null
  return (
    <span className="ml-2 rounded bg-brand-soft px-1.5 py-0.5 text-xs font-medium text-brand-strong">
      Créateur
    </span>
  )
}

function LeaveGroup({ groupId }: { groupId: string }) {
  const leave = useLeaveGroup()
  const navigate = useNavigate()

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={() => leave.mutate(groupId, { onSuccess: () => navigate('/groups') })}
        disabled={leave.isPending}
        className="rounded-lg border border-danger-line px-3 py-1.5 text-sm font-medium text-danger hover:bg-danger-soft disabled:opacity-50"
      >
        Quitter le groupe
      </button>
      {leave.isError && (
        <p role="alert" className="text-sm font-bold text-danger-strong">
          Tu n’as pas pu quitter le groupe.
        </p>
      )}
    </div>
  )
}

/** Suppression en deux temps : un clic de trop ne fait pas disparaître le groupe de tous ses membres. */
function DeleteGroup({ groupId }: { groupId: string }) {
  const [confirming, setConfirming] = useState(false)
  const remove = useDeleteGroup()
  const navigate = useNavigate()

  return (
    <div className="flex flex-col items-start gap-2">
      {confirming ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm">Supprimer le groupe pour tous ses membres ?</span>
          <button
            type="button"
            onClick={() => remove.mutate(groupId, { onSuccess: () => navigate('/groups') })}
            disabled={remove.isPending}
            className="rounded-lg bg-danger px-3 py-1.5 text-sm font-medium text-white hover:bg-danger-strong disabled:opacity-50"
          >
            Confirmer la suppression
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="text-sm text-ink-muted hover:underline"
          >
            Annuler
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="rounded-lg border border-danger-line px-3 py-1.5 text-sm font-medium text-danger hover:bg-danger-soft"
        >
          Supprimer le groupe
        </button>
      )}
      {remove.isError && (
        <p role="alert" className="text-sm font-bold text-danger-strong">
          Le groupe n'a pas pu être supprimé.
        </p>
      )}
    </div>
  )
}
