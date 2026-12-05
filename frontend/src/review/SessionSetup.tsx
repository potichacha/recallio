import { useState, type FormEvent } from 'react'
import { useMistakes } from '../api/mistakes'
import { mistakesPath } from '../practice/mistakesPath'
import { Link } from 'react-router'
import { useCatalogSubjects } from '../api/content'
import { useFollowSubjects, useProfile } from '../api/profile'
import { useReviewStats } from '../api/stats'
import { Chip, Choices } from '../components/ChoiceChips'
import { button } from '../components/ui/button'
import { SubjectLogo } from '../subjects/SubjectLogo'
import {
  DEFAULT_MINUTES,
  loadSessionSettings,
  saveSessionSettings,
  SESSION_MINUTES,
  type SessionMinutes,
  type SessionSettings,
} from './sessionSettings'
import { PageHeader } from '../components/ui/PageHeader'
import { lead } from '../components/ui/typography'

const DURATIONS: SessionMinutes[] = [...SESSION_MINUTES, null]

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`

/**
 * Le lancement d'une session sur un sujet, choisi dans la page Révisions (ADR 0048, 0052) : sa durée, retenue sur
 * l'appareil. Le serveur corrige toutes les cartes qu'on révise (ADR 0063) : il n'y a plus de questions à choisir.
 * Réviser un sujet le fait suivre : il entre au tableau de bord.
 */
export function SessionSetup({
  subject,
  onStart,
}: {
  subject: string
  onStart: (settings: SessionSettings) => void
}) {
  const profile = useProfile()
  const subjects = useCatalogSubjects()
  const stats = useReviewStats()
  const mistakeCount = useMistakes(subject).data?.cards.length ?? 0
  const follow = useFollowSubjects()
  const [stored] = useState(loadSessionSettings)
  const [minutes, setMinutes] = useState<SessionMinutes>(
    stored.minutes === undefined ? DEFAULT_MINUTES : stored.minutes,
  )

  const info = subjects.data?.find((candidate) => candidate.slug === subject)
  const counts = stats.data?.subjects.find((candidate) => candidate.slug === subject)

  const start = (event: FormEvent) => {
    event.preventDefault()
    const followed = profile.data?.followedSubjects
    if (followed && !followed.includes(subject)) follow.mutate([...followed, subject])
    const settings = { subject, minutes }
    saveSessionSettings(settings)
    onStart(settings)
  }

  return (
    <form onSubmit={start} className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <PageHeader
          back={{ to: '/review', label: 'Changer de sujet' }}
          eyebrow="Révisions"
          title={`Réviser ${info?.title ?? subject}`}
          aside={info && <SubjectLogo subject={info} />}
        >
          {counts && (
            <p className={`${lead()} text-ink-muted`}>
              {counts.counts.dueNow} à revoir · {plural(counts.newToday, 'nouvelle')}
            </p>
          )}
        </PageHeader>
        {mistakeCount > 0 && (
          <Link
            to={mistakesPath(subject)}
            className="self-start text-sm font-medium text-brand-strong hover:underline"
          >
            Revoir mes erreurs de la semaine ({mistakeCount})
          </Link>
        )}
      </header>
      <Choices legend="Durée">
        {DURATIONS.map((value) => (
          <Chip
            key={value ?? 'none'}
            name="minutes"
            checked={minutes === value}
            onChange={() => setMinutes(value)}
          >
            {value === null ? 'Sans limite' : `${value} min`}
          </Chip>
        ))}
      </Choices>
      <button type="submit" className={`sm:self-start ${button({ size: 'lg' })}`}>
        Commencer
      </button>
    </form>
  )
}
