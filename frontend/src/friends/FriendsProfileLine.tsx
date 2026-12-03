import { Link } from 'react-router'
import { TEXT_LINK } from '../legal/textLink'
import { FRIENDS_PATH } from './invitationLink'

/** La ligne « Amis » du profil (ADR 0081) : le lien vers l'écran « Amis ». Elle ne lit rien du serveur. */
export function FriendsProfileLine() {
  return (
    <p className="flex min-h-11 max-w-md items-center gap-3 text-sm">
      <span className="flex flex-col gap-x-3 sm:flex-row">
        <span className="font-medium">Amis</span>
        <span className="text-ink-muted">Seuls tes amis te voient</span>
      </span>
      <Link
        to={FRIENDS_PATH}
        className={`ml-auto flex min-h-11 shrink-0 items-center ${TEXT_LINK}`}
      >
        Voir mes amis
      </Link>
    </p>
  )
}
