import { Link } from 'react-router'
import { usePlus } from '../api/plus'
import { useProfile } from '../api/profile'
import { useSession } from '../auth/session'
import { button } from './ui/button'

/**
 * La carte « Plus » du menu latéral d'un ordinateur (ADR 0077, 0079), pour un compte qui n'a pas Plus. Avec Plus, rien :
 * son état est sur l'écran « Plus » et dans le profil. Un visiteur ne la voit pas, ni un compte dont le droit n'est pas
 * encore lu. Elle fait partie du JavaScript de l'ouverture : elle reste courte.
 */
export function PlusCard() {
  const session = useSession()
  // Le profil d'abord : c'est son premier appel qui crée le compte, avec le fuseau du navigateur.
  const profile = useProfile(session.status === 'authenticated')
  const plus = usePlus(profile.isSuccess)
  if (!plus.data || plus.data.active) return null
  return (
    <aside
      aria-label="Recallio Plus"
      className="mt-auto hidden flex-col gap-2.5 rounded-[1.375rem] bg-hero p-4 text-on-hero shadow-hero md:flex"
    >
      <p className="leading-tight font-black">Prépare ton entretien à fond</p>
      <Link to="/plus" className={button({ variant: 'sun' })}>
        Découvrir Plus
      </Link>
    </aside>
  )
}
