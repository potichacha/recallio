import { useState } from 'react'
import { Link } from 'react-router'
import type { Subject } from '../api/content'
import { SUBJECT_CATEGORIES } from '../components/subjectCategories'
import { heading } from '../components/ui/typography'
import { SubjectLogo } from './SubjectLogo'

const TILE = 'flex h-full w-full items-center gap-3 rounded-2xl p-3 text-left'
// Dans une grille, une tuile ne rétrécit pas sous son contenu : un long titre (« Entretien comportemental ») la faisait
// déborder de l'écran d'un téléphone. Il passe donc à la ligne : avec une césure entre deux syllabes, comme dans un
// texte français, et, en dernier recours, n'importe où plutôt que de pousser.
const TITLE = 'min-w-0 text-[0.9375rem] leading-tight font-extrabold wrap-anywhere hyphens-auto'

/**
 * Les sujets d'une page (Cours, Tour ou Révisions, ADR 0052), rangés par catégorie, chacun avec son logo. Un sujet prêt
 * s'ouvre ; un sujet en préparation est grisé, et le toucher dit qu'il arrive. Une catégorie vide n'est pas affichée.
 */
export function SubjectGallery({
  subjects,
  isOpen,
  linkTo,
  headingLevel = 2,
}: {
  subjects: Subject[]
  /** Le niveau du titre de chaque catégorie : 3 quand la galerie est déjà sous un titre de section. */
  headingLevel?: 2 | 3
  isOpen: (subject: Subject) => boolean
  linkTo: (subject: Subject) => string
}) {
  const [touched, setTouched] = useState<Subject>()
  const Heading = `h${headingLevel}` as const

  return (
    <div className="flex flex-col gap-6">
      {/* Annonce, pour un lecteur d'écran, le sujet en préparation qu'on vient de toucher. */}
      <p role="status" className="sr-only">
        {touched && `${touched.title} : work in progress, ce sujet arrive bientôt.`}
      </p>
      {SUBJECT_CATEGORIES.map(({ category, label }) => {
        const inCategory = subjects.filter((subject) => subject.category === category)
        if (inCategory.length === 0) return null
        return (
          <section
            key={category}
            aria-labelledby={`gallery-${category}`}
            className="flex flex-col gap-3"
          >
            <Heading id={`gallery-${category}`} className={heading({ size: 'md' })}>
              {label}
            </Heading>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {inCategory.map((subject) => (
                <li key={subject.slug} className="min-w-0">
                  {isOpen(subject) ? (
                    <Link
                      to={linkTo(subject)}
                      className={`${TILE} bg-surface shadow-relief hover:bg-surface-muted`}
                    >
                      <SubjectLogo subject={subject} />
                      <span className={TITLE}>{subject.title}</span>
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setTouched(subject)}
                      className={`${TILE} border-2 border-dashed border-line-strong bg-surface-muted`}
                    >
                      <span className="opacity-60 grayscale">
                        <SubjectLogo subject={subject} />
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className={`${TITLE} text-ink-soft`}>{subject.title}</span>{' '}
                        <span className="text-xs font-bold text-ink-muted">
                          {touched?.slug === subject.slug ? 'Work in progress' : 'En préparation'}
                        </span>
                      </span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
