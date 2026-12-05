import { CaretLeft } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Door } from './doors'
import { eyebrow as eyebrowRecipe, heading } from './typography'

/** Le fond d'une porte, son texte et son bord épais ; puis la couleur de son surtitre. */
const DOORS: Record<Door, { banner: string; eyebrow: string }> = {
  learn: { banner: 'bg-brand text-on-brand shadow-door-learn', eyebrow: 'text-brand-soft' },
  practice: { banner: 'bg-info text-on-info shadow-door-practice', eyebrow: 'text-info-soft' },
  play: { banner: 'bg-sun text-on-sun shadow-door-play', eyebrow: 'text-on-sun' },
}

/**
 * Le bandeau en tête d'une porte (ADR 0077) : un fond à sa couleur, aux coins bas arrondis, avec un surtitre, le titre
 * de l'écran et une illustration qui dépasse en haut à droite. Sur un téléphone, il va d'un bord à l'autre de l'écran,
 * sous l'en-tête : ses marges négatives reprennent celles de la page (`Layout`). Sur un ordinateur, c'est un bloc de la
 * colonne, aux quatre coins arrondis.
 *
 * @param illustration un dessin décoratif, caché aux lecteurs d'écran ; le texte passe devant
 * @param children ce qui suit le titre : une phrase, un lien
 * @param back un retour, à gauche du titre : l'écran est une page de la porte, pas la porte elle-même (planche
 *     `Classe`)
 */
export function DoorBanner({
  door,
  eyebrow,
  title,
  illustration,
  back,
  children,
}: {
  door: Door
  eyebrow: string
  title: string
  illustration?: ReactNode
  back?: { to: string; label: string }
  children?: ReactNode
}) {
  const colors = DOORS[door]
  const text = (
    <>
      <p className={`relative ${eyebrowRecipe()} ${colors.eyebrow}`}>{eyebrow}</p>
      <h1 className={`relative mt-1.5 max-w-60 md:max-w-md ${heading()}`}>{title}</h1>
      {children && <div className="relative mt-2">{children}</div>}
    </>
  )
  return (
    <header
      className={`relative -mx-4 -mt-2 overflow-hidden rounded-b-3xl md:mx-0 md:mt-0 md:rounded-3xl ${back ? 'flex items-start py-3 pr-5 pb-4.5 pl-2 md:py-6 md:pr-7 md:pl-4' : 'px-5 pt-6 pb-5.5 md:px-7'} ${colors.banner}`}
    >
      {illustration && (
        <div aria-hidden="true" className="absolute -top-5 -right-6">
          {illustration}
        </div>
      )}
      {back ? (
        <>
          <Link
            to={back.to}
            aria-label={back.label}
            className="relative flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-current"
          >
            <CaretLeft weight="bold" aria-hidden className="size-6" />
          </Link>
          <div className="min-w-0 flex-1 pt-2.5">{text}</div>
        </>
      ) : (
        text
      )}
    </header>
  )
}
