import { FastForward } from '@phosphor-icons/react'
import { EmptyState } from '../components/states/EmptyState'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { NotFoundState } from '../components/states/NotFoundState'
import { Link, useParams } from 'react-router'
import { ApiError } from '../api/errors'
import { useTour, useTourProgress } from '../api/tour'
import { useSession } from '../auth/session'
import { ChapterExercises } from './ChapterExercises'
import { firstStepToDiscover, tourPath, tourSteps } from './tourSteps'
import { button } from '../components/ui/button'
import { PageHeader } from '../components/ui/PageHeader'
import { heading, lead } from '../components/ui/typography'

const PRIMARY_LINK = `self-start ${button()}`

/**
 * Le sommaire du Tour d'un sujet (ADR 0037) : ses domaines, ses chapitres et ses notions, dans l'ordre où on les
 * découvre. Public, comme le catalogue. Un utilisateur connecté y voit ses notions validées et celles qu'il connaît
 * déjà, montrées au test de niveau (ADR 0068), que le Tour saute.
 */
export function TourOutlinePage() {
  const { slug = '' } = useParams()
  const tour = useTour(slug)
  const session = useSession()
  const progress = useTourProgress(slug, session.status === 'authenticated')
  const validated = new Set(progress.data?.validatedNotions)
  const known = new Set(progress.data?.knownNotions)

  if (tour.error instanceof ApiError && tour.error.status === 404) {
    return (
      <NotFoundState
        title="Sujet introuvable"
        text="Ce sujet n’existe pas, ou n’a pas encore de Tour."
        back={{ to: '/subjects', label: 'Retour aux sujets' }}
      />
    )
  }
  if (tour.isError) {
    return (
      <ErrorState
        layout="page"
        heading="h1"
        message="Impossible de charger le Tour."
        onRetry={() => void tour.refetch()}
      />
    )
  }
  if (!tour.data) return <LoadingState label="Chargement du Tour…" shape="rows" />

  const { subjectTitle, domains } = tour.data
  // Commencer le Tour, c'est commencer par la première notion à découvrir : les bases connues sont sautées.
  const first = firstStepToDiscover(tour.data, validated, known) ?? tourSteps(tour.data)[0]
  const notions = domains.flatMap((domain) => domain.chapters).flatMap((chapter) => chapter.notions)
  // Une notion validée puis sortie du Tour ne compte plus.
  const validatedCount = notions.filter((notion) => validated.has(notion.slug)).length
  const knownCount = notions.filter(
    (notion) => known.has(notion.slug) && !validated.has(notion.slug),
  ).length
  const lastPage = progress.data?.lastPage
  const resumed = lastPage ? notions.find((notion) => notion.slug === lastPage.notion) : undefined
  // Seul le chapitre où l'on en est s'ouvre d'emblée (audit, élément 5) : celui de la page où l'on s'est arrêté,
  // sinon celui de la première notion à découvrir. Le sommaire entier ferait des milliers de pixels sur un téléphone.
  const current = resumed ?? notions.find((notion) => notion.slug === first?.notion) ?? notions[0]
  const levelCheck = `/subjects/${encodeURIComponent(slug)}/level-check`

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <PageHeader
          back={{ to: '/learn', label: 'Retour à Apprendre' }}
          eyebrow="Apprendre"
          title={`Le Tour de ${subjectTitle}`}
        />
        {first ? (
          <>
            <p className={`${lead()} text-ink-muted`}>
              Apprends {subjectTitle} pas à pas. Chaque page explique une notion et propose un
              programme à modifier et à exécuter.
            </p>
            {lastPage && resumed ? (
              <>
                <Link to={tourPath(slug, lastPage)} className={PRIMARY_LINK}>
                  Reprendre le Tour
                </Link>
                <p className="text-sm text-ink-muted">
                  Tu en étais à « {resumed.title} »
                  {resumed.pageCount > 1 && `, page ${lastPage.page} sur ${resumed.pageCount}`}.
                </p>
              </>
            ) : (
              <Link to={tourPath(slug, first)} className={PRIMARY_LINK}>
                Commencer le Tour
              </Link>
            )}
            {progress.data && (
              <p className="text-sm text-ink-muted">
                {validatedCount} / {notions.length} notion{notions.length > 1 ? 's' : ''} validée
                {notions.length > 1 ? 's' : ''}
                {knownCount > 0 && ` · ${knownCount} connue${knownCount > 1 ? 's' : ''}`}
              </p>
            )}
            {progress.data && (
              <p className="text-sm">
                {known.size > 0 ? (
                  <Link to={levelCheck} className="font-medium text-brand-strong underline">
                    Refaire le test de niveau
                  </Link>
                ) : (
                  <>
                    Déjà des bases ?{' '}
                    <Link to={levelCheck} className="font-medium text-brand-strong underline">
                      Passe le test de niveau
                    </Link>
                  </>
                )}
              </p>
            )}
          </>
        ) : (
          <EmptyState
            title="Ce sujet n’a pas encore de Tour."
            text="Son cours et ses cartes sont déjà là."
            pose="thinking"
          />
        )}
      </div>
      {domains.map((domain) => (
        <section
          key={domain.id}
          aria-labelledby={`tour-${domain.id}`}
          className="flex flex-col gap-3"
        >
          <h2 id={`tour-${domain.id}`} className={heading({ size: 'md' })}>
            {domain.title}
          </h2>
          {domain.chapters.map((chapter) => {
            const done = chapter.notions.filter((notion) => validated.has(notion.slug)).length
            return (
              <details
                key={chapter.id}
                open={chapter.notions.some((notion) => notion.slug === current?.slug)}
                className="rounded-2xl bg-surface p-4 shadow-relief"
              >
                <summary className="cursor-pointer">
                  <h3 className="inline font-medium text-ink-soft">{chapter.title}</h3>
                  <span className="text-sm text-ink-muted">
                    {' · '}
                    {progress.data
                      ? `${done} / ${chapter.notions.length} validée${chapter.notions.length > 1 ? 's' : ''}`
                      : `${chapter.notions.length} notion${chapter.notions.length > 1 ? 's' : ''}`}
                  </span>
                </summary>
                <div className="mt-2 flex flex-col gap-2">
                  <ol aria-label={chapter.title} className="flex flex-col gap-1">
                    {chapter.notions.map((notion) => (
                      <li key={notion.slug}>
                        <Link
                          to={tourPath(slug, { notion: notion.slug, page: 1 })}
                          className="font-bold text-brand-strong underline underline-offset-2"
                        >
                          {notion.title}
                        </Link>
                        {notion.pageCount > 1 && (
                          <span className="text-sm text-ink-muted">
                            {' '}
                            · {notion.pageCount} pages
                          </span>
                        )}
                        {validated.has(notion.slug) ? (
                          <span className="text-sm font-medium text-success"> · validée</span>
                        ) : (
                          known.has(notion.slug) && <KnownMark />
                        )}
                      </li>
                    ))}
                  </ol>
                  {chapter.exercises.length > 0 && (
                    <ChapterExercises
                      subject={slug}
                      title={chapter.title}
                      exercises={chapter.exercises}
                    />
                  )}
                </div>
              </details>
            )
          })}
        </section>
      ))}
    </section>
  )
}

/** Une notion montrée au test de niveau : l'icône et le mot, jamais la couleur seule. */
function KnownMark() {
  return (
    <span className="text-sm font-medium text-ink-muted">
      {' · '}
      <FastForward weight="bold" aria-hidden className="inline size-4 align-[-0.15em]" />
      {' Connue'}
    </span>
  )
}
