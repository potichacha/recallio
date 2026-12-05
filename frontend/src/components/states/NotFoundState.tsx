import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { button } from '../ui/button'
import { EmptyState } from './EmptyState'

/**
 * Un écran dont le sujet n'existe pas, ou plus (« Sujet introuvable », « Invitation invalide ») : pas une panne, donc
 * rien à réessayer. Rico réfléchit, le titre dit ce qui manque, et un lien ramène là d'où l'on peut repartir. C'est le
 * seul titre de l'écran.
 *
 * @param back où repartir, et le nom du lien
 */
export function NotFoundState({
  title,
  text,
  back,
  children,
}: {
  title: string
  text?: string
  back: { to: string; label: string }
  children?: ReactNode
}) {
  return (
    <EmptyState layout="page" heading="h1" pose="thinking" title={title} text={text}>
      {children}
      <Link to={back.to} className={button({ variant: 'secondary', size: 'lg' })}>
        {back.label}
      </Link>
    </EmptyState>
  )
}
