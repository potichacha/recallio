import { Copy, Export } from '@phosphor-icons/react'
import { useState } from 'react'
import {
  useRevokeFriendInvitation,
  type CreatedFriendInvitation,
  type FriendInvitation,
} from '../api/friends'
import { button } from '../components/ui/button'
import { heading } from '../components/ui/typography'
import { useFocusOnAppear } from '../components/useFocusOnAppear'
import { friendProblem } from './friendText'
import { formatExpiry, invitationUrl } from './invitationLink'

type Feedback = 'copied' | 'copy-failed' | 'revoked'

const FEEDBACK: Record<Feedback, string> = {
  copied: 'Lien copié.',
  'copy-failed': 'La copie n’a pas fonctionné : sélectionne le lien pour le copier.',
  revoked: 'Ton lien est révoqué : il ne marche plus.',
}

const TEXT = 'text-[0.9375rem] leading-snug font-bold text-ink-soft'

/**
 * « Inviter » (ADR 0081) : créer son lien d'invitation, le copier ou le partager, et le révoquer. Le serveur ne garde
 * que l'empreinte du jeton : le lien n'est lisible qu'ici, juste après sa création, et ne vit que dans l'état de
 * l'écran. En créer un autre arrête le précédent : le panneau le dit avant de le faire.
 *
 * @param invitation ce que le serveur sait du lien en cours : s'il marche, et jusqu'à quand
 * @param created le lien que l'écran vient de créer, s'il y en a un : l'écran le garde tant qu'il reste ouvert
 * @param creating vrai pendant la création
 * @param problem ce qui a empêché la création
 * @param onCreate crée le lien, ou remplace le précédent
 * @param onRevoked le lien ne marche plus : l'écran l'oublie
 */
export function InvitePanel({
  invitation,
  created,
  creating,
  problem: creationProblem,
  onCreate,
  onRevoked,
  onClose,
}: {
  invitation: FriendInvitation
  created: CreatedFriendInvitation | undefined
  creating: boolean
  problem: string | undefined
  onCreate: () => void
  onRevoked: () => void
  onClose: () => void
}) {
  const revoke = useRevokeFriendInvitation()
  const [feedback, setFeedback] = useState<Feedback>()
  const title = useFocusOnAppear<HTMLHeadingElement>(true)
  const busy = creating || revoke.isPending
  const problem = creationProblem ?? (revoke.isError ? friendProblem(revoke.error) : undefined)

  const create = () => {
    if (busy) return
    setFeedback(undefined)
    revoke.reset()
    onCreate()
  }

  const revokeLink = () => {
    setFeedback(undefined)
    revoke.mutate(undefined, {
      onSuccess: () => {
        onRevoked()
        setFeedback('revoked')
      },
    })
  }

  const url = created ? invitationUrl(created.token) : undefined

  const copy = async () => {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setFeedback('copied')
    } catch {
      setFeedback('copy-failed')
    }
  }
  const share = () => {
    if (!url) return
    // Fermer la fenêtre de partage n'est pas une erreur : rien à dire.
    void navigator
      .share({ title: 'Recallio', text: 'Révise avec moi sur Recallio.', url })
      .catch(() => {})
  }

  return (
    <section
      aria-labelledby="invite-title"
      className="flex flex-col gap-3 rounded-2xl border-2 border-brand bg-surface p-4.5 motion-safe:animate-enter md:rounded-3xl"
    >
      <h2
        ref={title}
        id="invite-title"
        tabIndex={-1}
        className={`${heading({ size: 'md' })} focus-visible:outline-none`}
      >
        Inviter un ami
      </h2>

      {url && created ? (
        <>
          <p className={TEXT}>
            Envoie ce lien à la personne que tu invites. Il marche jusqu’au{' '}
            {formatExpiry(created.expiresAt)}, pour toutes celles à qui tu l’envoies. Copie-le
            maintenant : il ne se réaffichera pas.
          </p>
          <input
            type="text"
            readOnly
            aria-label="Ton lien d’invitation"
            value={url}
            onFocus={(event) => event.currentTarget.select()}
            className="w-full rounded-xl border-2 border-line-strong bg-surface-muted px-3 py-3 font-mono text-[0.8125rem] text-ink"
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void copy()} className={button({ size: 'md' })}>
              <Copy weight="bold" aria-hidden className="size-5" />
              Copier le lien
            </button>
            {typeof navigator.share === 'function' && (
              <button
                type="button"
                onClick={share}
                className={button({ variant: 'secondary', size: 'md' })}
              >
                <Export weight="bold" aria-hidden className="size-5" />
                Partager
              </button>
            )}
          </div>
          <p className="text-[0.8125rem] leading-snug font-bold text-ink-muted">
            Qui ouvre ton lien voit ton nom affiché, et devient ton ami en l’acceptant.
          </p>
        </>
      ) : invitation.active ? (
        <>
          <p className={TEXT}>
            Tu as déjà un lien qui marche
            {invitation.expiresAt ? `, jusqu’au ${formatExpiry(invitation.expiresAt)}` : ''}. Il ne
            peut pas se réafficher : en créer un nouveau arrête l’ancien, que tes invités ne
            pourront plus ouvrir.
          </p>
          <button
            type="button"
            aria-disabled={busy}
            onClick={create}
            className={`self-start ${button({ size: 'md' })} ${busy ? 'opacity-50' : ''}`}
          >
            Remplacer mon lien
          </button>
        </>
      ) : (
        <>
          <p className={TEXT}>
            Crée ton lien d’invitation et envoie-le à qui tu veux. On ne devient amis que par ce
            lien : personne ne peut te chercher.
          </p>
          <button
            type="button"
            aria-disabled={busy}
            onClick={create}
            className={`self-start ${button({ size: 'md' })} ${busy ? 'opacity-50' : ''}`}
          >
            {creating ? 'Création…' : 'Créer mon lien'}
          </button>
        </>
      )}

      {/* Toujours là, pour qu'un lecteur d'écran annonce les messages quand ils arrivent. */}
      <p role="status" className="text-sm font-bold text-ink-soft empty:hidden">
        {feedback ? FEEDBACK[feedback] : null}
      </p>
      <p role="alert" className="text-[0.9375rem] font-bold text-danger-strong empty:hidden">
        {problem}
      </p>

      <div className="flex flex-wrap gap-2 border-t-2 border-line pt-3">
        {(created ?? invitation.active) && (
          <button
            type="button"
            disabled={busy}
            onClick={revokeLink}
            className={button({ variant: 'danger', size: 'md' })}
          >
            Révoquer mon lien
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className={button({ variant: 'ghost', size: 'md' })}
        >
          Fermer
        </button>
      </div>
    </section>
  )
}
