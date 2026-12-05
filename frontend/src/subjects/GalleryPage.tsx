import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import type { ReactNode } from 'react'
import { useCatalogSubjects, type Subject } from '../api/content'
import { PageHeader } from '../components/ui/PageHeader'
import { lead } from '../components/ui/typography'
import { SubjectGallery } from './SubjectGallery'
import { useIsAdmin } from './useIsAdmin'

/**
 * Une page qui s'ouvre sur les sujets (ADR 0052) : Cours, Tour ou Révisions. Un sujet s'ouvre s'il est publié (ou pour
 * un admin, qui relit les brouillons) et s'il a ce que la page propose ; les autres sont annoncés en préparation.
 */
export function GalleryPage({
  title,
  intro,
  back,
  offers,
  linkTo,
  children,
}: {
  title: string
  intro: string
  /** Où mène le chevron de l'en-tête : la porte d'où l'on vient. */
  back: { to: string; label: string }
  /** Vrai si le sujet a ce que la page propose : des cartes, un Tour... */
  offers: (subject: Subject) => boolean
  linkTo: (subject: Subject) => string
  children?: ReactNode
}) {
  const subjects = useCatalogSubjects()
  const admin = useIsAdmin()

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={title} eyebrow="Apprendre" back={back}>
        <p className={`${lead()} text-ink-muted`}>{intro}</p>
      </PageHeader>
      {subjects.isPending && <LoadingState label="Chargement des sujets…" shape="tiles" />}
      {subjects.isError && (
        <ErrorState
          message="Impossible de charger les sujets."
          onRetry={() => void subjects.refetch()}
        />
      )}
      {subjects.isSuccess && (
        <SubjectGallery
          subjects={subjects.data}
          isOpen={(subject) => (subject.status === 'PUBLISHED' || admin) && offers(subject)}
          linkTo={linkTo}
        />
      )}
      {children}
    </section>
  )
}
