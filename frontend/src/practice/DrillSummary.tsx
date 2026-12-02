import { CheckCircle } from '@phosphor-icons/react'
import { Link } from 'react-router'
import type { DrillCorrection } from '../api/drill'
import { EmptyState } from '../components/states/EmptyState'
import { button } from '../components/ui/button'
import { card } from '../components/ui/card'
import { eyebrow, heading } from '../components/ui/typography'
import { DrillLimit } from './DrillLimit'
import { summarizeDrill, type NotionScore } from './drillScore'

const PERCENT = 100
const MINUTE_MS = 60_000
/** À partir de cette part de réponses justes, la séance est « belle ». */
const GOOD_SESSION_PERCENT = 70
/** Sous cette part de réponses justes, la barre d'une notion est rouge ; au-dessus, ambre. */
const WEAK_NOTION_PERCENT = 50

const RING_RADIUS = 54
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

const SUBJECT_LIST = new Intl.ListFormat('fr', { style: 'long', type: 'conjunction' })

/** L'anneau du score : la part des réponses justes, écrite en son centre. */
function ScoreRing({
  correct,
  answered,
  percent,
}: {
  correct: number
  answered: number
  percent: number
}) {
  return (
    <div className="relative size-[8.25rem] shrink-0">
      <svg
        role="img"
        aria-label={`${correct} réponse${correct > 1 ? 's' : ''} juste${correct > 1 ? 's' : ''} sur ${answered}, soit ${percent} %`}
        viewBox="0 0 132 132"
        className="size-full"
      >
        <circle
          cx="66"
          cy="66"
          r={RING_RADIUS}
          strokeWidth="14"
          className="fill-none stroke-surface-sunken"
        />
        <circle
          cx="66"
          cy="66"
          r={RING_RADIUS}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={`${(percent / PERCENT) * RING_LENGTH} ${RING_LENGTH}`}
          transform="rotate(-90 66 66)"
          className={`fill-none ${percent > 0 ? 'stroke-info' : 'stroke-none'}`}
        />
      </svg>
      <div
        aria-hidden="true"
        className="absolute inset-0 flex flex-col items-center justify-center"
      >
        <span className="text-[2.125rem] leading-none font-black tracking-[-0.0375rem]">
          {percent} %
        </span>
        <span className="text-[0.8125rem] font-extrabold text-ink-muted">
          {correct} sur {answered}
        </span>
      </div>
    </div>
  )
}

/** Une notion à retravailler : ses réponses justes sur une barre, et le lien vers sa leçon, dans un autre onglet. */
function ToRework({ score }: { score: NotionScore }) {
  const percent = Math.round((score.correct / score.total) * PERCENT)
  const weak = percent < WEAK_NOTION_PERCENT
  return (
    <li className="flex items-center gap-3">
      <div className="flex-1">
        <p className="mb-1.5 text-[0.9375rem] font-black">
          {score.subjectTitle} · {score.notionTitle}{' '}
          <span className={`font-extrabold ${weak ? 'text-danger-strong' : 'text-warning'}`}>
            {score.correct} sur {score.total}
          </span>
        </p>
        <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-surface-sunken">
          <span
            className={`block h-full rounded-full ${weak ? 'bg-danger' : 'bg-warning'}`}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
      <Link
        to={`/subjects/${encodeURIComponent(score.subjectSlug)}/course/${encodeURIComponent(score.notionSlug)}`}
        target="_blank"
        rel="noopener"
        aria-label={`Revoir la leçon ${score.notionTitle} (nouvel onglet)`}
        className="flex min-h-11 items-center text-sm font-black text-brand-strong underline"
      >
        Revoir
      </Link>
    </li>
  )
}

/**
 * Le bilan d'une séance de révision intensive (ADR 0078), calculé par l'écran avec les corrections reçues : le score,
 * puis les notions à retravailler, avec le lien vers la leçon de chacune, et celles qui sont solides. Rien n'est
 * enregistré ailleurs : quitter l'écran oublie la séance.
 *
 * @param subjectTitles les sujets de la séance, pour le rappeler sous le titre
 * @param durationMs ce que la séance a duré
 * @param limitReached la limite du jour a arrêté la séance (ADR 0079) : le mur remplace « Rejouer »
 * @param onReplay une autre séance, avec les mêmes réglages et une graine neuve
 */
export function DrillSummary({
  corrections,
  subjectTitles,
  durationMs,
  limitReached,
  dailyLimit,
  onReplay,
}: {
  corrections: DrillCorrection[]
  subjectTitles: string[]
  durationMs: number
  limitReached: boolean
  dailyLimit?: number
  onReplay: () => void
}) {
  const { answered, correct, percent, toRework, solid } = summarizeDrill(corrections)
  const minutes = Math.max(1, Math.round(durationMs / MINUTE_MS))
  const finish = (
    <Link to="/practice" className={button({ variant: 'secondary', size: 'lg' })}>
      Finir
    </Link>
  )

  return (
    <section className="flex flex-col gap-3.5">
      <header className="flex items-center gap-4">
        {answered > 0 && <ScoreRing correct={correct} answered={answered} percent={percent} />}
        <div>
          <p className={`${eyebrow()} text-info`}>Bilan</p>
          <h1 className={`mt-1 ${heading()}`}>
            {percent >= GOOD_SESSION_PERCENT ? 'Belle séance' : 'Séance terminée'}
          </h1>
          <p className="mt-1.5 text-[0.9375rem] leading-[1.4] font-bold text-ink-muted">
            {SUBJECT_LIST.format(subjectTitles)} · {minutes} min
          </p>
        </div>
      </header>

      {answered === 0 && (
        <EmptyState
          title="Tu n’as répondu à aucune question."
          text="Le bilan se remplit dès la première réponse corrigée."
          pose="neutral"
        />
      )}

      {toRework.length > 0 && (
        <section aria-labelledby="drill-to-rework" className={`flex flex-col gap-3 ${card()}`}>
          <h2 id="drill-to-rework" className={heading({ size: 'md' })}>
            À retravailler
          </h2>
          <ul className="flex flex-col gap-3">
            {toRework.map((score) => (
              <ToRework key={`${score.subjectSlug}/${score.notionSlug}`} score={score} />
            ))}
          </ul>
        </section>
      )}

      {solid.length > 0 && (
        <section
          aria-labelledby="drill-solid"
          className="flex flex-col gap-2.5 rounded-2xl bg-success-soft px-4.5 py-4 shadow-[0_5px_0_0_var(--color-success-line)]"
        >
          <h2 id="drill-solid" className={heading({ size: 'md' })}>
            Solide
          </h2>
          <ul className="flex flex-col gap-2.5">
            {solid.map((score) => (
              <li
                key={`${score.subjectSlug}/${score.notionSlug}`}
                className="flex items-center gap-2.5 text-[0.9375rem]"
              >
                <CheckCircle
                  weight="fill"
                  aria-hidden
                  className="size-[1.375rem] shrink-0 text-success"
                />
                <span className="flex-1 font-extrabold">
                  {score.subjectTitle} · {score.notionTitle}
                </span>
                <span className="font-black text-success-strong">
                  {score.correct} sur {score.total}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-center text-[0.8125rem] leading-[1.4] font-bold text-ink-muted">
        Cet entraînement ne change pas tes révisions du jour.
      </p>

      {limitReached ? (
        <>
          <DrillLimit dailyLimit={dailyLimit} />
          {finish}
        </>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3">
          {finish}
          <button
            type="button"
            onClick={onReplay}
            className={button({ variant: 'practice', size: 'lg' })}
          >
            Rejouer
          </button>
        </div>
      )}
    </section>
  )
}
