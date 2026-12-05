import {
  Briefcase,
  CalendarBlank,
  CaretLeft,
  CheckCircle,
  Code,
  ListChecks,
  Path,
  Plant,
  type Icon,
} from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { useNavigate } from 'react-router'
import { useCatalogSubjects, type Subject } from '../api/content'
import { usePlanInterview } from '../api/interviews'
import { useChooseTrack, useFollowSubjects, useProfile } from '../api/profile'
import { interviewDateBounds } from '../components/interviewDate'
import { useLayoutMode } from '../components/layoutMode'
import { Rico, type RicoPose } from '../components/Rico'
import { EmptyState } from '../components/states/EmptyState'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { SegmentedProgress } from '../components/ui/SegmentedProgress'
import { eyebrow, heading } from '../components/ui/typography'
import { LegalLinks } from '../legal/LegalText'
import { SubjectLogo } from '../subjects/SubjectLogo'
import { useIsAdmin } from '../subjects/useIsAdmin'

type Goal = 'beginner' | 'language' | 'interview'

/** Un but : son nom, ce qu'il veut dire, son pictogramme sur sa tuile, et ce que l'étape suivante proposera. */
const GOALS: {
  goal: Goal
  label: string
  detail: string
  icon: Icon
  tile: string
  hint: { icon: Icon; text: string }
}[] = [
  {
    goal: 'beginner',
    label: 'Je débute',
    detail: 'Je n’ai jamais programmé. On part de zéro.',
    icon: Plant,
    tile: 'bg-success-soft text-success-strong',
    hint: {
      icon: Path,
      text: 'On t’ouvre « Programmer de zéro » : des leçons courtes, où tu écris de vrais programmes.',
    },
  },
  {
    goal: 'language',
    label: 'J’apprends un autre langage',
    detail: 'Je programme déjà. Un test peut me faire sauter les bases.',
    icon: Code,
    tile: 'bg-info-soft text-info',
    hint: {
      icon: ListChecks,
      text: 'Une fois ton langage choisi, tu pourras passer un test de niveau pour sauter ce que tu sais déjà.',
    },
  },
  {
    goal: 'interview',
    label: 'Je prépare un entretien',
    detail: 'J’ai une date, ou j’en aurai bientôt une.',
    icon: Briefcase,
    tile: 'bg-brand text-on-brand',
    hint: {
      icon: CalendarBlank,
      text: 'Après le sujet, tu pourras donner la date de ton entretien : on en fera un plan.',
    },
  },
]

/** Le sujet de qui n'a jamais programmé (ADR 0039) : proposé dès qu'il s'ouvre. */
const BEGINNER_SUBJECT = 'programmer-de-zero'

/**
 * Les écrans du premier login, un par étape : le but, puis ce qu'il demande. Qui débute n'a pas de sujet à choisir ;
 * qui apprend un langage le choisit, puis part dans son Tour ou passe d'abord le test de niveau ; qui prépare un
 * entretien choisit son sujet, puis peut en donner la date.
 */
type Step = 'goal' | 'subject' | 'start' | 'level' | 'date'

const STEPS: Record<Goal, Step[]> = {
  beginner: ['goal', 'start'],
  language: ['goal', 'subject', 'level'],
  interview: ['goal', 'subject', 'date'],
}

/** Tant que le but n'est pas choisi, la progression montre le chemin le plus long. */
const LONGEST_PATH = 3

/** Une grande tuile à choisir : un contour net, un bord épais en dessous, et la couleur de la marque une fois cochée. */
const OPTION =
  'flex w-full cursor-pointer items-center gap-3.5 rounded-[1.375rem] border-2 border-line-strong bg-surface px-4 py-3.5 text-left shadow-press-soft has-checked:border-[3px] has-checked:border-brand has-checked:bg-brand-soft has-checked:px-[0.9375rem] has-checked:py-[0.8125rem] has-checked:shadow-press has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand'

/** L'action du bas d'un écran : en bas de l'écran sur un téléphone, sous le contenu sur un ordinateur. */
const ACTIONS = 'mt-auto flex flex-col gap-3 pb-4 md:mt-2'

/**
 * Premier login (ADR 0052, planche `Onboarding` de l'ADR 0077) : le but, puis le sujet, une étape par écran. Le but
 * règle le parcours et la première étape : qui apprend part dans le Tour, en parcours « apprendre » (ADR 0032), ou
 * passe d'abord le test de niveau (ADR 0068) ; qui prépare un entretien part choisir la durée de sa première session,
 * et peut donner la date de son entretien (ADR 0066). Le sujet choisi est suivi : il entre à l'accueil.
 */
export function WelcomePage() {
  const profile = useProfile()
  const subjects = useCatalogSubjects()
  const admin = useIsAdmin()
  // Sans la navigation sur un téléphone, comme une leçon : rien d'autre à faire ici que de choisir.
  useLayoutMode({ focus: true })

  if (profile.isSuccess && subjects.isSuccess) {
    return (
      <WelcomeSteps
        followed={profile.data.followedSubjects}
        subjects={subjects.data.filter((subject) => subject.status === 'PUBLISHED' || admin)}
      />
    )
  }
  return (
    <section className="flex flex-col gap-4 md:mx-auto md:w-full md:max-w-xl">
      <StepTitle pose="pointing" eyebrowText="Bienvenue" title="Qu’est-ce qui t’amène ?" />
      {profile.isError || subjects.isError ? (
        <ErrorState
          message="Impossible de charger tes sujets."
          onRetry={() => {
            void profile.refetch()
            void subjects.refetch()
          }}
        />
      ) : (
        <LoadingState shape="tiles" />
      )}
    </section>
  )
}

/** Rico, puis le surtitre et le titre de l'étape. Le titre reçoit le focus quand l'étape change. */
function StepTitle({
  pose,
  eyebrowText,
  title,
  titleRef,
}: {
  pose: RicoPose
  eyebrowText: string
  title: string
  titleRef?: Ref<HTMLHeadingElement>
}) {
  return (
    <div className="flex items-end gap-2">
      <Rico pose={pose} size={88} decorative />
      <div className="flex-1 pb-1.5">
        <p className={`${eyebrow()} text-brand-strong`}>{eyebrowText}</p>
        <h1
          ref={titleRef}
          tabIndex={-1}
          className={`mt-1.5 focus-visible:outline-none ${heading()}`}
        >
          {title}
        </h1>
      </div>
    </div>
  )
}

/** Une tuile à choisir : un bouton radio, dont le dessin est la tuile entière, cochée d'une coche et non d'une seule couleur. */
function Option({
  name,
  checked,
  onChange,
  children,
}: {
  name: string
  checked: boolean
  onChange: () => void
  children: ReactNode
}) {
  return (
    <label className={OPTION}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      {children}
      {checked && (
        <CheckCircle weight="fill" aria-hidden className="ml-auto size-6 shrink-0 text-brand" />
      )}
    </label>
  )
}

function WelcomeSteps({ followed, subjects }: { followed: string[]; subjects: Subject[] }) {
  const [goal, setGoal] = useState<Goal>()
  const [picked, setPicked] = useState<string>()
  const [interviewOn, setInterviewOn] = useState('')
  const [position, setPosition] = useState(0)
  const follow = useFollowSubjects()
  const chooseTrack = useChooseTrack()
  const planInterview = usePlanInterview()
  const navigate = useNavigate()
  const { min, max } = interviewDateBounds()
  const title = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)

  // D'une étape à l'autre, le focus passe sur le titre du nouvel écran ; pas à l'arrivée, où la page s'en charge.
  useEffect(() => {
    if (moved.current) title.current?.focus()
  }, [position])

  const goals = GOALS.filter(
    ({ goal: value }) =>
      value !== 'beginner' || subjects.some((subject) => subject.slug === BEGINNER_SUBJECT),
  )
  const candidates = subjects.filter(
    (subject) =>
      subject.slug !== BEGINNER_SUBJECT &&
      (goal === 'language' ? subject.hasTour : subject.cardCount > 0),
  )
  const subject =
    goal === 'beginner'
      ? BEGINNER_SUBJECT
      : candidates.find((candidate) => candidate.slug === picked)?.slug
  const subjectTitle = subjects.find((candidate) => candidate.slug === subject)?.title ?? ''
  const steps = goal ? STEPS[goal] : undefined
  const step = steps?.[position] ?? 'goal'
  const total = steps?.length ?? LONGEST_PATH
  const chosen = GOALS.find(({ goal: value }) => value === goal)

  const go = (to: number) => {
    moved.current = true
    setPosition(to)
  }

  /** @param firstStep pour qui connaît un autre langage : le Tour, ou d'abord le test de niveau (ADR 0068) */
  const start = async (firstStep: 'tour' | 'level-check' = 'tour') => {
    if (!goal || !subject) return
    try {
      await follow.mutateAsync([...new Set([...followed, subject])])
      if (goal !== 'interview') await chooseTrack.mutateAsync({ subject, track: 'LEARN' })
    } catch {
      // L'erreur est dite sous le bouton : on reste sur l'écran pour réessayer.
      return
    }
    if (goal === 'interview' && interviewOn !== '') {
      try {
        await planInterview.mutateAsync({ subject, date: interviewOn })
      } catch {
        // Une date refusée ne bloque pas l'arrivée : elle se corrige ensuite sur « Ta progression ».
      }
    }
    const slug = encodeURIComponent(subject)
    navigate(goal === 'interview' ? `/review?subject=${slug}` : `/subjects/${slug}/${firstStep}`)
  }
  const busy = follow.isPending || chooseTrack.isPending || planInterview.isPending
  const failed = (follow.isError || chooseTrack.isError) && (
    <p role="alert" className="text-sm font-bold text-danger-strong">
      Ton choix n’a pas pu être enregistré. Réessaie.
    </p>
  )
  const goOn = (
    <button
      type="button"
      onClick={() => go(position + 1)}
      disabled={step === 'goal' ? !goal : !subject}
      className={`w-full ${button({ size: 'lg' })}`}
    >
      Continuer
    </button>
  )

  return (
    <section className="flex min-h-[calc(100dvh-1rem)] flex-col gap-4 md:mx-auto md:min-h-0 md:w-full md:max-w-xl">
      <header className="flex min-h-11 items-center gap-3">
        {position > 0 && (
          <button
            type="button"
            onClick={() => go(position - 1)}
            aria-label="Retour"
            className="-ml-2.5 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-surface-muted"
          >
            <CaretLeft weight="bold" aria-hidden className="size-6" />
          </button>
        )}
        <SegmentedProgress
          total={total}
          filled={position}
          current={position}
          label={`Étape ${position + 1} sur ${total}`}
        />
      </header>

      {step === 'goal' && (
        <>
          <StepTitle
            pose="pointing"
            eyebrowText="Bienvenue"
            title="Qu’est-ce qui t’amène ?"
            titleRef={title}
          />
          <div role="radiogroup" aria-label="Ton but" className="flex flex-col gap-3.5">
            {goals.map(({ goal: value, label, detail, icon: GoalIcon, tile }) => (
              <Option
                key={value}
                name="goal"
                checked={goal === value}
                onChange={() => setGoal(value)}
              >
                <span
                  className={`flex size-13 shrink-0 items-center justify-center rounded-2xl ${tile}`}
                >
                  <GoalIcon weight="bold" aria-hidden className="size-7" />
                </span>
                <span className="flex flex-col">
                  <span className="text-[1.0625rem] font-black">{label}</span>
                  <span className="mt-0.5 text-[0.84375rem] leading-[1.3] font-bold text-ink-muted">
                    {detail}
                  </span>
                </span>
              </Option>
            ))}
          </div>
          {/* Ce que la suite proposera, une fois le but choisi ; sa place est tenue, pour que rien ne saute. */}
          <div className="min-h-[4.25rem]">
            {chosen && <Hint icon={chosen.hint.icon}>{chosen.hint.text}</Hint>}
          </div>
          <div className={ACTIONS}>
            {goOn}
            <LegalLinks lead="Ce que Recallio garde sur toi, et qui l’édite :" />
          </div>
        </>
      )}

      {step === 'subject' && (
        <>
          <StepTitle
            pose="thinking"
            eyebrowText={chosen?.label ?? ''}
            title={goal === 'language' ? 'Quel langage veux-tu apprendre ?' : 'Sur quel sujet ?'}
            titleRef={title}
          />
          {candidates.length === 0 ? (
            <EmptyState
              title="Aucun sujet n’est encore ouvert pour ce but"
              text="Reviens en arrière pour en choisir un autre."
              pose="sleeping"
            />
          ) : (
            <div
              role="radiogroup"
              aria-label={goal === 'language' ? 'Ton langage' : 'Ton sujet'}
              className="grid gap-3 sm:grid-cols-2"
            >
              {candidates.map((candidate) => (
                <Option
                  key={candidate.slug}
                  name="subject"
                  checked={subject === candidate.slug}
                  onChange={() => setPicked(candidate.slug)}
                >
                  <SubjectLogo subject={candidate} />
                  <span className="min-w-0 text-[1.0625rem] font-black wrap-anywhere">
                    {candidate.title}
                  </span>
                </Option>
              ))}
            </div>
          )}
          {/* La liste des sujets peut être longue : « Continuer » reste en vue, au bas de l'écran. */}
          <div className={`sticky bottom-0 bg-surface pt-2 md:bg-canvas ${ACTIONS}`}>{goOn}</div>
        </>
      )}

      {step === 'start' && (
        <>
          <StepTitle
            pose="cheering"
            eyebrowText="Programmer de zéro"
            title="On part de zéro, pas à pas."
            titleRef={title}
          />
          <Hint icon={Path}>
            Ton chemin : des leçons courtes, un programme à modifier et à exécuter sur chacune, puis
            quelques questions pour la valider. Aucune installation.
          </Hint>
          <div className={ACTIONS}>
            {failed}
            <button
              type="button"
              onClick={() => void start()}
              disabled={busy}
              className={`w-full ${button({ size: 'lg' })}`}
            >
              C’est parti
            </button>
          </div>
        </>
      )}

      {step === 'level' && (
        <>
          <StepTitle
            pose="reading"
            eyebrowText={subjectTitle}
            title="Tu as déjà des bases ?"
            titleRef={title}
          />
          <Hint icon={ListChecks}>
            Le test de niveau pose deux questions par domaine des bases, environ cinq minutes : ce
            que tu sais déjà est sauté dans le Tour. Sinon, le Tour part du début.
          </Hint>
          <div className={ACTIONS}>
            {failed}
            <button
              type="button"
              onClick={() => void start('tour')}
              disabled={busy}
              className={`w-full ${button({ size: 'lg' })}`}
            >
              Commencer le Tour
            </button>
            <button
              type="button"
              onClick={() => void start('level-check')}
              disabled={busy}
              aria-describedby="level-check-help"
              className={`w-full ${button({ variant: 'secondary' })}`}
            >
              Passer le test de niveau
            </button>
            <p id="level-check-help" className="text-center text-sm font-bold text-ink-muted">
              si tu as déjà des bases
            </p>
          </div>
        </>
      )}

      {step === 'date' && (
        <>
          <StepTitle
            pose="timer"
            eyebrowText={subjectTitle}
            title="Ton entretien, c’est pour quand ?"
            titleRef={title}
          />
          <label className="flex flex-col gap-1.5">
            <span className="font-extrabold">
              Ton entretien est prévu le…{' '}
              <span className="font-bold text-ink-muted">(facultatif)</span>
            </span>
            <input
              type="date"
              value={interviewOn}
              min={min}
              max={max}
              onChange={(event) => setInterviewOn(event.target.value)}
              aria-describedby="interview-date-help"
              className="min-h-13 rounded-xl border-2 border-line-strong bg-surface px-4 py-2 text-lg font-extrabold"
            />
          </label>
          <Hint icon={CalendarBlank} id="interview-date-help">
            Recallio te prépare un plan, semaine par semaine, jusqu’au jour J. Tu pourras la donner
            plus tard.
          </Hint>
          <div className={ACTIONS}>
            {failed}
            <button
              type="button"
              onClick={() => void start()}
              disabled={busy}
              className={`w-full ${button({ size: 'lg' })}`}
            >
              C’est parti
            </button>
          </div>
        </>
      )}
    </section>
  )
}

/** Une précision sur fond jaune pâle, avec son pictogramme. */
function Hint({ icon: HintIcon, id, children }: { icon: Icon; id?: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 rounded-[1.125rem] bg-sun-soft px-4 py-3 text-ink">
      <HintIcon weight="bold" aria-hidden className="size-[1.375rem] shrink-0" />
      <p id={id} className="text-sm leading-[1.35] font-extrabold">
        {children}
      </p>
    </div>
  )
}
