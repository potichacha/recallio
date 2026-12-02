import { ArrowRight, Check } from '@phosphor-icons/react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useSubjects } from '../api/content'
import { useDrillUsage } from '../api/drill'
import { useProfile } from '../api/profile'
import { EmptyState } from '../components/states/EmptyState'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { card } from '../components/ui/card'
import { chip } from '../components/ui/chip'
import { DoorBanner } from '../components/ui/DoorBanner'
import { segment } from '../components/ui/segment'
import { DRILL_PATH, PLUS_LINK, PLUS_PATH, type PlusOrigin } from '../plus/plusPath'
import { DrillLimit } from './DrillLimit'
import {
  DEFAULT_DRILL_LEVEL,
  DEFAULT_FORMULATE_FIRST,
  DRILL_LEVELS,
  initialDrillSubjects,
  loadDrillSettings,
  MAX_DRILL_SUBJECTS,
  MIN_DRILL_SUBJECTS,
  toggleDrillSubject,
  type DrillSettings,
} from './drillSettings'

const LEGEND = 'mb-2.5 text-[1.0625rem] font-black tracking-[-0.0125rem]'

/** L'éclair de la porte, sur son disque : le dessin du bandeau, décoratif. */
function Bolt() {
  return (
    <svg viewBox="0 0 150 150" className="size-[9.375rem]">
      <circle cx="80" cy="70" r="70" className="fill-info-press" />
      <path d="M88 22L46 78h28l-6 44 46-60H84z" className="fill-on-badge-practice" />
    </svg>
  )
}

/**
 * Ce qu'il reste aujourd'hui sans Plus, sous « Lancer », et le lien vers l'écran « Plus », d'où l'on revient ici ; rien
 * avec Plus, qui n'a pas de limite.
 */
function FreeQuestionsLeft({ remaining }: { remaining: number | null | undefined }) {
  return (
    <p className="min-h-5 text-center text-sm font-bold text-ink-soft">
      {remaining != null && (
        <>
          <span>
            {`${remaining} question${remaining > 1 ? 's' : ''} gratuite${remaining > 1 ? 's' : ''} restante${remaining > 1 ? 's' : ''} aujourd’hui.`}
          </span>{' '}
          <Link
            to={PLUS_PATH}
            state={{ from: DRILL_PATH } satisfies PlusOrigin}
            className={PLUS_LINK}
          >
            Illimité avec Plus
          </Link>
        </>
      )}
    </p>
  )
}

/**
 * Les réglages de la révision intensive (ADR 0077, 0078) : de un à cinq sujets parmi ceux que l'utilisateur peut voir,
 * les siens d'abord, le poste visé, et « formuler d'abord ». Les derniers réglages sont proposés d'emblée. Sans Plus,
 * l'écran dit ce qu'il reste aujourd'hui, et montre le mur quand il ne reste rien (ADR 0079).
 *
 * @param onStart lance une séance avec ces réglages ; `freeRemaining` est ce qu'il reste sans Plus, absent avec Plus
 */
export function DrillSetup({
  onStart,
}: {
  onStart: (settings: DrillSettings, usage: { freeRemaining?: number; dailyLimit?: number }) => void
}) {
  const subjects = useSubjects()
  const profile = useProfile()
  const usage = useDrillUsage()
  const [remembered] = useState(loadDrillSettings)
  const [chosen, setChosen] = useState<string[]>()
  const [level, setLevel] = useState(remembered.level ?? DEFAULT_DRILL_LEVEL)
  const [formulateFirst, setFormulateFirst] = useState(
    remembered.formulateFirst ?? DEFAULT_FORMULATE_FIRST,
  )

  const banner = (
    <DoorBanner
      door="practice"
      eyebrow="S’entraîner"
      title="Révision intensive"
      illustration={<Bolt />}
    >
      <p className="max-w-[15.625rem] text-[0.9375rem] leading-[1.4] font-bold text-info-soft">
        Des questions sans fin, mélangées, comme en entretien.
      </p>
    </DoorBanner>
  )

  if (subjects.isError) {
    return (
      <section className="flex flex-col gap-5">
        {banner}
        <ErrorState
          message="Impossible de charger les sujets."
          onRetry={() => void subjects.refetch()}
        />
      </section>
    )
  }
  // Le compteur du jour est attendu aussi : le mur ne remplace pas « Lancer » après coup. S'il ne charge pas, l'écran
  // s'en passe, le serveur gardant la limite.
  if (subjects.isPending || profile.isPending || usage.isPending) {
    return (
      <section className="flex flex-col gap-5">
        {banner}
        <LoadingState label="Chargement des réglages…" shape="tiles" />
      </section>
    )
  }

  // Les sujets suivis d'abord, dans leur ordre ; puis les autres, dans celui du catalogue.
  const followed = profile.data?.followedSubjects ?? []
  const rank = (slug: string) =>
    followed.includes(slug) ? followed.indexOf(slug) : followed.length
  const offered = [...subjects.data].sort((a, b) => rank(a.slug) - rank(b.slug))
  const selected =
    chosen ??
    initialDrillSubjects(
      remembered.subjects,
      followed,
      offered.map((subject) => subject.slug),
    )
  const full = selected.length >= MAX_DRILL_SUBJECTS
  const limitReached = usage.data?.remaining === 0

  const start = (event: FormEvent) => {
    event.preventDefault()
    if (selected.length < MIN_DRILL_SUBJECTS || limitReached) return
    onStart(
      { subjects: selected, level, formulateFirst },
      {
        freeRemaining: usage.data?.remaining ?? undefined,
        dailyLimit: usage.data?.dailyLimit ?? undefined,
      },
    )
  }

  if (offered.length === 0) {
    return (
      <section className="flex flex-col gap-5">
        {banner}
        <EmptyState
          title="Aucun sujet n’est encore publié."
          text="La révision intensive mélange les questions des sujets publiés : reviens bientôt."
          pose="thinking"
        />
      </section>
    )
  }

  return (
    <section className="flex flex-col gap-5">
      {banner}
      <form onSubmit={start} className="flex flex-col gap-4">
        <fieldset aria-describedby="drill-subjects-hint">
          <legend className={LEGEND}>Tes sujets</legend>
          <div className="flex flex-wrap gap-2">
            {offered.map((subject) => {
              const on = selected.includes(subject.slug)
              return (
                <button
                  key={subject.slug}
                  type="button"
                  aria-pressed={on}
                  disabled={!on && full}
                  onClick={() => setChosen(toggleDrillSubject(selected, subject.slug))}
                  className={`${chip({ selected: on, door: 'practice' })} disabled:opacity-50`}
                >
                  {on && <Check weight="bold" aria-hidden className="size-4" />}
                  {subject.title}
                </button>
              )
            })}
          </div>
          <p id="drill-subjects-hint" className="mt-2 text-[0.8125rem] font-bold text-ink-muted">
            {selected.length === 0
              ? 'Choisis au moins un sujet.'
              : `De ${MIN_DRILL_SUBJECTS} à ${MAX_DRILL_SUBJECTS} sujets, mélangés dans la même séance.`}
          </p>
        </fieldset>

        <fieldset>
          <legend className={LEGEND}>Le poste visé</legend>
          <div className="grid grid-cols-3 gap-2">
            {DRILL_LEVELS.map((option) => (
              <button
                key={option.level}
                type="button"
                aria-pressed={level === option.level}
                onClick={() => setLevel(option.level)}
                className={segment({ selected: level === option.level, door: 'practice' })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className={`flex items-center gap-3 px-4 py-3.5 ${card()}`}>
          <div className="flex-1">
            <p id="drill-formulate" className="font-black">
              Formuler d’abord
            </p>
            <p
              id="drill-formulate-hint"
              className="mt-0.5 text-[0.8125rem] leading-[1.4] font-bold text-ink-muted"
            >
              Les choix restent cachés tant que tu n’as pas ta réponse.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={formulateFirst}
            aria-labelledby="drill-formulate"
            aria-describedby="drill-formulate-hint"
            onClick={() => setFormulateFirst(!formulateFirst)}
            className={`flex h-[2.125rem] w-[3.625rem] shrink-0 rounded-full p-1 ${formulateFirst ? 'justify-end bg-info' : 'justify-start bg-line-strong'}`}
          >
            <span className="size-[1.625rem] rounded-full bg-surface" />
          </button>
        </div>

        {limitReached ? (
          <DrillLimit dailyLimit={usage.data?.dailyLimit} />
        ) : (
          <>
            <button
              type="submit"
              disabled={selected.length < MIN_DRILL_SUBJECTS}
              className={`w-full md:w-auto md:min-w-56 md:self-start ${button({ variant: 'practice', size: 'lg' })}`}
            >
              Lancer
              <ArrowRight weight="bold" aria-hidden className="size-5" />
            </button>
            <FreeQuestionsLeft remaining={usage.data?.remaining} />
          </>
        )}
      </form>
    </section>
  )
}
