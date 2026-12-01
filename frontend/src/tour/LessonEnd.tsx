import { Link } from 'react-router'
import { useProgress } from '../api/progress'
import { Celebration } from '../components/Celebration'
import { Rico } from '../components/Rico'
import { button } from '../components/ui/button'
import { heading } from '../components/ui/typography'
import { learningPathOf, tourPath } from './tourSteps'

/** Un chiffre de la fin de leçon, sur une tuile claire. */
function Figure({ value, label, tone }: { value: string; label: string; tone: string }) {
  return (
    <div className="rounded-2xl bg-surface px-2 py-3.5 text-center text-ink shadow-hero">
      <p className={`text-[1.625rem] leading-tight font-black tracking-[-0.025rem] ${tone}`}>
        {value}
      </p>
      <p className="text-[0.8125rem] font-extrabold text-ink-muted">{label}</p>
    </div>
  )
}

/**
 * La fin d'une leçon (ADR 0077). Toutes les réponses justes : la leçon est terminée, Rico saute de joie, et l'écran dit
 * les réponses justes et la série ; « Continuer » ramène au chemin, où la leçon suivante attend. Sinon, la leçon n'est
 * pas validée : on refait ses questions, ou on la relit. Ni XP ni quête ici : rien ne les mesure pour une leçon.
 *
 * @param correct les réponses justes de cet essai, sur `total`
 * @param onRetry refait les questions, depuis la première
 */
export function LessonEnd({
  validated,
  correct,
  total,
  subject,
  subjectTitle,
  notion,
  title,
  onRetry,
}: {
  validated: boolean
  correct: number
  total: number
  subject: string
  subjectTitle?: string
  notion: string
  title: string
  onRetry: () => void
}) {
  const streak = useProgress().data?.streak
  const answers = `${correct} / ${total}`

  if (!validated) {
    return (
      <section className="flex flex-col items-center gap-4 pt-10 text-center">
        <Rico pose="thinking" size={132} decorative />
        <h1 className={heading()}>Presque !</h1>
        <p className="max-w-sm font-bold text-ink-soft">
          {answers} réponses justes. Il te les faut toutes pour valider la leçon : les explications
          t’ont montré ce qui manquait.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className={`mt-2 w-full max-w-sm ${button({ size: 'lg' })}`}
        >
          Refaire les questions
        </button>
        <Link
          to={tourPath(subject, { notion, page: 1 })}
          className={`w-full max-w-sm ${button({ variant: 'secondary' })}`}
        >
          Revoir la leçon
        </Link>
        <Link to={learningPathOf(subject)} className={button({ variant: 'quiet' })}>
          Revenir au chemin
        </Link>
      </section>
    )
  }

  return (
    <section className="relative -mx-4 -mt-4 flex min-h-dvh flex-col gap-4.5 overflow-hidden bg-hero px-5 pt-7 pb-5 text-on-hero md:mx-0 md:mt-0 md:min-h-0 md:rounded-3xl md:p-8">
      <div className="relative mt-3 flex size-[14.375rem] items-center justify-center self-center">
        <svg aria-hidden="true" viewBox="0 0 230 230" className="absolute inset-0 size-full">
          <circle cx="115" cy="115" r="112" className="fill-hero-shade" />
          <circle cx="115" cy="115" r="88" className="fill-sun" />
          <path
            d="M115 6v22M115 202v22M6 115h22M202 115h22M38 38l15 15M177 177l15 15M192 38l-15 15M53 177l-15 15"
            strokeWidth="8"
            strokeLinecap="round"
            className="stroke-hero-track"
          />
        </svg>
        <Celebration />
        <span className="relative">
          <Rico pose="cheering" size={150} />
        </span>
      </div>
      <div className="text-center">
        <h1 className="text-4xl leading-[1.05] font-black tracking-[-0.0375rem]">
          Leçon terminée !
        </h1>
        <p className="mt-1.5 font-extrabold text-on-hero-muted">
          {subjectTitle ? `${title} · ${subjectTitle}` : title}
        </p>
      </div>
      <div
        className={`grid gap-2.5 ${streak === undefined ? 'mx-auto w-1/2 grid-cols-1' : 'grid-cols-2'}`}
      >
        <Figure value={answers} label="réponses justes" tone="text-success-strong" />
        {streak !== undefined && (
          <Figure
            value={String(streak)}
            label={`jour${streak > 1 ? 's' : ''} de série`}
            tone="text-brand-strong"
          />
        )}
      </div>
      <Link
        to={learningPathOf(subject)}
        className={`mt-auto w-full md:mt-4 md:w-auto md:min-w-56 md:self-center ${button({ variant: 'sun', size: 'lg' })} focus-visible:outline-on-hero`}
      >
        Continuer
      </Link>
    </section>
  )
}
