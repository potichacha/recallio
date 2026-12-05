import { CaretLeft } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { eyebrow as eyebrowRecipe, heading } from './typography'

/**
 * L'en-tête d'un écran qui n'a pas le bandeau d'une porte (ADR 0077) : le retour, en chevron, comme sur les planches
 * `Amis` et `Code` ; un surtitre facultatif ; le titre de l'écran ; puis ce qui le suit (une phrase, des actions). Les
 * écrans d'avant la refonte (le catalogue, le cours, les groupes, le profil, les pages des admins) le partagent : un
 * seul dessin pour tous les titres.
 *
 * @param back où mène le chevron, et son nom pour les lecteurs d'écran (« Retour à mes groupes »)
 * @param eyebrow le surtitre, en capitales : la porte, le sujet, la catégorie
 * @param aside ce qui se pose à droite du titre : une pastille, un bouton
 * @param children ce qui suit le titre, sur toute la largeur
 */
export function PageHeader({
  title,
  back,
  eyebrow,
  aside,
  children,
}: {
  title: ReactNode
  back?: { to: string; label: string }
  eyebrow?: ReactNode
  aside?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="flex flex-col gap-2">
      <div className="flex items-start gap-1">
        {back && (
          <Link
            to={back.to}
            aria-label={back.label}
            title={back.label}
            className="-mt-1 -ml-2.5 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-surface-muted"
          >
            <CaretLeft weight="bold" aria-hidden className="size-6" />
          </Link>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {eyebrow && <p className={`${eyebrowRecipe()} text-brand-strong`}>{eyebrow}</p>}
          <h1 className={`${heading()} break-words`}>{title}</h1>
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      {children}
    </header>
  )
}
