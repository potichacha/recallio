import { ArrowsClockwise, CheckCircle, Cursor, type Icon } from '@phosphor-icons/react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useCatalogSubjects, type Subject } from '../api/content'
import { ApiError } from '../api/errors'
import { recordVisitOncePerSession } from '../api/funnel'
import { useCheckTrialAnswer, useTrial, type TrialQuestion } from '../api/trial'
import { useSession } from '../auth/session'
import { CARD_TYPE_LABELS } from '../components/cardTypeLabels'
import { GradedQuestion } from '../components/GradedQuestion'
import { emptyDraft, isDraftComplete, toGradedAnswer } from '../components/gradedAnswers'
import { Rico } from '../components/Rico'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { card } from '../components/ui/card'
import { eyebrow, heading } from '../components/ui/typography'
import { PlayBadge, PracticeBadge } from '../dashboard/DoorTiles'
import { LegalLinks } from '../legal/LegalText'
import { answerFeedback } from '../review/feedback'
import { SubjectGallery } from '../subjects/SubjectGallery'
import type { TrialStart } from './trialStart'

/**
 * La hauteur tenue par la question et par les chiffres avant qu'ils n'arrivent : rien de visible ne se déplace quand
 * les données arrivent (ADR 0058), ce que mesure `e2e/tests/speed.spec.ts`.
 */
const QUESTION_HEIGHT = 'min-h-[26rem]'
const FIGURES_HEIGHT = 'min-h-20'

/** L'écusson de « Apprendre » : une pousse, sur la couleur de la marque. */
function LearnBadge() {
  return (
    <svg aria-hidden="true" viewBox="0 0 52 52" className="size-13 shrink-0">
      <rect width="52" height="52" rx="16" className="fill-brand" />
      <path
        d="M26 40V22M26 22c0-7-5-10-11-10 0 7 4 10 11 10zM26 28c0-6 5-9 11-9 0 6-4 9-11 9z"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="fill-none stroke-on-brand"
      />
    </svg>
  )
}

/**
 * Les trois portes (ADR 0077), telles qu'elles existent : ce qu'on y fait, et ce qu'un visiteur peut déjà en voir.
 * S'entraîner et jouer demandent un compte : la page ne promet pas le contraire.
 */
const DOORS: {
  title: string
  text: string
  badge: ReactNode
  style: string
  link?: { to: string; label: string }
}[] = [
  {
    title: 'Apprendre',
    text: 'Un chemin de leçons courtes : un texte, un programme à modifier et à exécuter, puis quelques questions pour valider.',
    badge: <LearnBadge />,
    style: 'bg-brand-soft shadow-press-soft',
    link: { to: '/learn', label: 'Voir les sujets' },
  },
  {
    title: 'S’entraîner',
    text: 'Des questions en boucle, plusieurs sujets mélangés, corrigées tout de suite ; et un examen blanc pour te mesurer.',
    badge: <PracticeBadge />,
    style: 'bg-info-soft shadow-tile-practice',
  },
  {
    title: 'Jouer',
    text: 'Une partie à plusieurs, rejointe par un code : les mêmes questions, un chrono, un classement. Et un défi chaque jour.',
    badge: <PlayBadge />,
    style: 'bg-sun-soft shadow-tile-play',
    link: { to: '/play', label: 'Voir les jeux' },
  },
]

const STEPS: { icon: Icon; title: string; text: string }[] = [
  {
    icon: Cursor,
    title: 'Tu réponds',
    text: 'Une question à la fois : un choix, un code à compléter, un exercice.',
  },
  {
    icon: CheckCircle,
    title: 'Le serveur corrige',
    text: 'Tu sais tout de suite si c’est juste, et pourquoi.',
  },
  {
    icon: ArrowsClockwise,
    title: 'La carte revient au bon moment',
    text: 'Juste avant que tu l’oublies : c’est la répétition espacée.',
  },
]

/**
 * La page publique (ADR 0077, planche `Landing`) : un bloc d'accroche à la couleur de la marque, où un visiteur répond
 * à une vraie question avant de lire quoi que ce soit, puis les chiffres du catalogue, les trois portes et les sujets.
 * Elle compte sa visite, la première étape du parcours mesuré (ADR 0064).
 */
export function LandingPage() {
  // Tout le catalogue, sujets en préparation compris : ils sont annoncés en bas de page, comme sur la page Apprendre.
  const subjects = useCatalogSubjects()
  const session = useSession()

  useEffect(() => {
    recordVisitOncePerSession()
  }, [])
  // Pour l'essai et les chiffres, seuls les sujets publiés comptent : la page dit la même chose à tout le monde.
  const published = subjects.data?.filter((subject) => subject.status === 'PUBLISHED') ?? []
  const trials = published.filter((subject) => subject.hasTour)
  // La place de l'essai est tenue pendant que le catalogue charge : la page ne saute pas.
  const showsTrial = subjects.isPending || trials.length > 0

  return (
    <div className="flex flex-col gap-10 pb-4">
      {/*
        Le bloc d'accroche. Sur un téléphone, il va d'un bord à l'autre et remonte sous l'en-tête, qui se pose dessus
        (mode `hero` de la mise en page, demandé par `HomePage`) : ses 4 rem du haut sont la hauteur de l'en-tête et la marge de la page.
      */}
      <div className="relative -mx-4 -mt-16 flex flex-col gap-5 overflow-hidden bg-hero px-5 pt-[5.375rem] pb-6 text-on-hero md:mx-0 md:mt-0 md:grid md:grid-cols-2 md:items-center md:gap-x-10 md:gap-y-6 md:rounded-3xl md:p-10 md:shadow-hero">
        {/* Le disque jaune d'où Rico salue, dans le coin de l'écran d'un téléphone. */}
        <svg
          aria-hidden="true"
          viewBox="0 0 360 360"
          className="absolute -top-[6.875rem] -right-[9.375rem] size-[22.5rem] md:hidden"
        >
          <circle cx="180" cy="180" r="180" className="fill-hero-shade" />
          <circle cx="180" cy="180" r="124" className="fill-sun" />
        </svg>

        <header className="relative md:col-start-1 md:row-start-1">
          <div className="absolute top-0.5 right-0 md:static md:mb-5 md:flex md:size-40 md:items-center md:justify-center md:rounded-full md:bg-sun">
            <Rico pose="waving" size={104} decorative />
          </div>
          {/* Sur un écran très étroit, le titre rétrécit pour laisser sa place à Rico. */}
          <h1 className="max-w-42 text-[1.75rem] leading-[1.02] font-black tracking-[-0.05rem] min-[360px]:max-w-60 min-[360px]:text-[2.375rem] md:max-w-md md:text-5xl">
            Prêt pour ton entretien technique.
          </h1>
          <p className="mt-3 max-w-[18.75rem] leading-[1.4] font-bold text-on-hero-muted md:max-w-md md:text-lg">
            Cinq minutes par jour pour apprendre, t’entraîner et jouer avec ton équipe.
          </p>
        </header>

        {showsTrial && (
          <section
            aria-labelledby="trial-title"
            className="relative flex flex-col gap-3 md:col-start-2 md:row-span-2 md:row-start-1"
          >
            {trials.length > 0 ? <FirstQuestion subject={trials[0]} /> : <QuestionPlaceholder />}
            {/* Les autres essais ; leur place est tenue pendant que le catalogue charge. */}
            <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2">
              {trials.length > 0 && (
                <span className="text-sm font-extrabold text-on-hero-muted">
                  Cinq questions par sujet :
                </span>
              )}
              {trials.map((subject) => (
                <Link
                  key={subject.slug}
                  to={`/try/${subject.slug}`}
                  className={button({ variant: 'onHero', size: 'sm' })}
                >
                  Essayer {subject.title}
                </Link>
              ))}
            </div>
          </section>
        )}

        <div className="relative flex flex-col gap-3.5 md:col-start-1 md:row-start-2 md:self-start">
          <ul
            aria-label="Les trois portes"
            className="grid grid-cols-3 gap-2 text-center text-[0.8125rem] font-black"
          >
            {DOORS.map(({ title }) => (
              <li key={title} className="rounded-[0.875rem] bg-hero-shade px-1 py-2.5">
                {title}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => session.login('/')}
            className={`w-full ${button({ variant: 'sun', size: 'lg' })} focus-visible:outline-on-hero`}
          >
            Créer mon compte gratuit
          </button>
        </div>
      </div>

      {subjects.isPending ? (
        <div className={FIGURES_HEIGHT} />
      ) : (
        published.length > 0 && <Figures subjects={published} />
      )}

      <section aria-labelledby="doors-title" className="flex flex-col gap-4">
        <h2 id="doors-title" className={heading({ size: 'md' })}>
          Trois façons de te préparer
        </h2>
        <ul className="grid gap-3.5 md:grid-cols-3 md:gap-5">
          {DOORS.map(({ title, text, badge, style, link }) => (
            <li key={title} className={`flex flex-col gap-2.5 rounded-2xl p-4.5 ${style}`}>
              {badge}
              <h3 className="text-[1.1875rem] font-black tracking-[-0.0125rem]">{title}</h3>
              <p className="text-[0.9375rem] leading-[1.4] font-bold text-ink-soft">{text}</p>
              {link && (
                <Link
                  to={link.to}
                  className="mt-auto self-start py-1 font-black text-brand-strong underline"
                >
                  {link.label}
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="steps-title" className="flex flex-col gap-4">
        <h2 id="steps-title" className={heading({ size: 'md' })}>
          Comment ça marche
        </h2>
        <ol className="grid gap-3.5 md:grid-cols-3 md:gap-5">
          {STEPS.map(({ icon: StepIcon, title, text }, index) => (
            <li key={title} className={`${card()} flex flex-col gap-2`}>
              <span className="flex items-center gap-2">
                <StepIcon weight="bold" aria-hidden className="size-6 shrink-0 text-brand" />
                <h3 className="font-black">
                  {index + 1}. {title}
                </h3>
              </span>
              <p className="text-[0.9375rem] font-bold text-ink-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {subjects.data && subjects.data.length > 0 && (
        <section aria-labelledby="subjects-title" className="flex flex-col gap-4">
          <h2 id="subjects-title" className={heading({ size: 'md' })}>
            Ce qu’on y apprend
          </h2>
          <SubjectGallery
            subjects={subjects.data}
            headingLevel={3}
            isOpen={(subject) => subject.status === 'PUBLISHED' && subject.cardCount > 0}
            linkTo={(subject) => `/subjects/${encodeURIComponent(subject.slug)}`}
          />
        </section>
      )}

      <section
        aria-labelledby="start-title"
        className={`${card()} flex flex-col items-start gap-3`}
      >
        <h2 id="start-title" className={heading({ size: 'md' })}>
          On commence ?
        </h2>
        <p className="font-bold text-ink-muted">
          Crée ton compte pour garder ta progression : ta série commence aujourd’hui.
        </p>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => session.login('/')} className={button()}>
            Me connecter ou créer un compte
          </button>
          <Link to="/learn" className={button({ variant: 'ghost' })}>
            Voir ce qu’on peut apprendre
          </Link>
        </div>
        <LegalLinks lead="Ce que Recallio garde sur toi, et qui l’édite :" />
      </section>
    </div>
  )
}

/** La carte claire de l'essai, posée sur le bloc d'accroche. */
const TRIAL_CARD = `flex ${QUESTION_HEIGHT} flex-col gap-3 rounded-[1.625rem] bg-surface p-4.5 text-ink shadow-hero`

/** Le surtitre de l'essai, qui nomme sa région, et où l'on en est : « 1 sur 5 ». */
function TrialHeading({ total }: { total?: number }) {
  return (
    <div className="flex items-center gap-2">
      <h2 id="trial-title" className={`flex-1 ${eyebrow()} text-brand-strong`}>
        Essaie tout de suite
      </h2>
      {total !== undefined && (
        <span className="text-[0.8125rem] font-black text-ink-muted">1 sur {total}</span>
      )}
    </div>
  )
}

/**
 * La première question de l'essai d'un sujet (ADR 0050), posée dans la page : le serveur la corrige, puis l'essai
 * continue à la deuxième. L'emplacement est réservé pendant le chargement, pour que la page ne saute pas. Si l'essai
 * n'est pas disponible, la page s'en passe : il reste son titre, et les boutons « Essayer ».
 */
function FirstQuestion({ subject }: { subject: Subject }) {
  const trial = useTrial(subject.slug)
  const question = trial.data?.questions.at(0)
  if (trial.isError || (trial.data && !question)) {
    return (
      <h2 id="trial-title" className={`${eyebrow()} text-on-hero-muted`}>
        Essaie tout de suite
      </h2>
    )
  }
  if (!question) {
    return <QuestionPlaceholder label={`Préparation d’une question de ${subject.title}…`} />
  }
  return (
    <QuestionCard subject={subject} question={question} total={trial.data?.questions.length ?? 1} />
  )
}

/** L'emplacement de la question, à sa hauteur : la suite de la page ne saute pas quand elle arrive. */
function QuestionPlaceholder({ label = 'Préparation d’une question…' }: { label?: string }) {
  return (
    <div className={TRIAL_CARD}>
      <TrialHeading />
      <LoadingState label={label} shape="card" />
    </div>
  )
}

function QuestionCard({
  subject,
  question,
  total,
}: {
  subject: Subject
  question: TrialQuestion
  total: number
}) {
  const { card: asked, notion } = question
  const check = useCheckTrialAnswer(subject.slug, notion)
  const [draft, setDraft] = useState(() => emptyDraft(asked))
  const correction = check.data
  const remaining = total - 1

  const submit = (event: FormEvent) => {
    event.preventDefault()
    check.mutate(toGradedAnswer(asked, draft), {
      onSuccess: (result) => answerFeedback(result.correct),
    })
  }

  return (
    <form onSubmit={submit} className={TRIAL_CARD}>
      <TrialHeading total={total} />
      <GradedQuestion
        question={asked}
        label={`${subject.title} · ${CARD_TYPE_LABELS[asked.type]}`}
        draft={draft}
        correction={correction}
        onChange={setDraft}
      />
      {correction ? (
        <Link
          to={`/try/${subject.slug}`}
          state={{ answered: 1, right: correction.correct ? 1 : 0 } satisfies TrialStart}
          className={`mt-auto w-full ${button({ size: 'lg' })}`}
        >
          {remaining > 0
            ? `Continuer : encore ${remaining} question${remaining > 1 ? 's' : ''}`
            : 'Voir le bilan'}
        </Link>
      ) : (
        <button
          type="submit"
          disabled={!isDraftComplete(asked, draft) || check.isPending}
          className={`mt-auto w-full ${button({ size: 'lg' })}`}
        >
          {check.isPending ? 'Vérification…' : 'Vérifier'}
        </button>
      )}
      {check.error && (
        <p role="alert" className="text-sm font-bold text-danger-strong">
          {check.error instanceof ApiError ? check.error.message : 'La vérification a échoué.'}
        </p>
      )}
      <p className="text-center text-[0.8125rem] font-bold text-ink-muted">
        Sans compte. Rien n’est enregistré.
      </p>
    </form>
  )
}

/** Les chiffres du catalogue publié, donnés par le serveur : ils suivent le contenu, sans texte à tenir à jour. */
function Figures({ subjects }: { subjects: Subject[] }) {
  const sum = (count: (subject: Subject) => number) =>
    subjects.reduce((total, subject) => total + count(subject), 0)
  const figures = [
    { label: 'cartes', value: sum((subject) => subject.cardCount) },
    { label: 'notions', value: sum((subject) => subject.notionCount) },
    { label: 'exercices de code', value: sum((subject) => subject.exerciseCount) },
  ].filter(({ value }) => value > 0)
  if (figures.length === 0) return null
  return (
    <ul
      aria-label="Le catalogue en chiffres"
      className={`grid ${FIGURES_HEIGHT} grid-cols-3 gap-2 text-center`}
    >
      {figures.map(({ label, value }) => (
        <li key={label} className="flex flex-col">
          <strong className="text-[1.625rem] leading-tight font-black tracking-[-0.025rem] text-brand-strong">
            {value.toLocaleString('fr-FR')}
          </strong>
          <span className="text-[0.8125rem] font-extrabold text-ink-muted">{label}</span>
        </li>
      ))}
    </ul>
  )
}
