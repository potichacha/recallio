import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { NotFoundState } from '../components/states/NotFoundState'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/errors'
import { useAcceptInvitation, useInvitation } from '../api/groups'
import { button } from '../components/ui/button'
import { PageHeader } from '../components/ui/PageHeader'
import { lead } from '../components/ui/typography'

/** La page ouverte par un lien d'invitation : voir le groupe, puis le rejoindre. */
export function JoinPage() {
  const { token = '' } = useParams()
  const invitation = useInvitation(token)
  const accept = useAcceptInvitation()
  const navigate = useNavigate()

  if (invitation.error instanceof ApiError && invitation.error.status === 404) {
    return (
      <NotFoundState
        title="Invitation invalide"
        text="Ce lien n’est plus valide : il a expiré ou a été remplacé. Demandes-en un nouveau au créateur du groupe."
        back={{ to: '/groups', label: 'Mes groupes' }}
      />
    )
  }
  if (invitation.isError) {
    return (
      <ErrorState
        layout="page"
        heading="h1"
        message="Impossible de charger l'invitation."
        onRetry={() => void invitation.refetch()}
      />
    )
  }
  if (invitation.isPending) {
    return <LoadingState label="Chargement de l'invitation…" shape="card" />
  }

  const { groupId, groupName, memberCount, alreadyMember } = invitation.data
  return (
    <section className="flex max-w-md flex-col items-start gap-4">
      <PageHeader eyebrow="Invitation" title={`Rejoindre « ${groupName} »`} />
      <p className={`${lead()} text-ink-muted`}>
        Ce groupe compte {memberCount} membre{memberCount > 1 ? 's' : ''}. En le rejoignant, ses
        membres verront ton nom.
      </p>
      {alreadyMember ? (
        <>
          <p>Tu fais déjà partie de ce groupe.</p>
          <Link
            to={`/groups/${groupId}`}
            className="font-extrabold text-brand-strong underline underline-offset-2"
          >
            Ouvrir le groupe
          </Link>
        </>
      ) : (
        <button
          type="button"
          onClick={() =>
            accept.mutate(token, {
              onSuccess: (group) => navigate(`/groups/${group.id}`, { replace: true }),
            })
          }
          disabled={accept.isPending}
          className={button()}
        >
          Rejoindre le groupe
        </button>
      )}
      {accept.isError && (
        <p role="alert" className="text-sm font-bold text-danger-strong">
          {accept.error instanceof ApiError
            ? accept.error.message
            : 'Tu n’as pas pu rejoindre le groupe.'}
        </p>
      )}
    </section>
  )
}
