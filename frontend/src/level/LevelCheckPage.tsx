import { ArrowUUpLeft, CheckCircle, ListNumbers, X } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../api/errors'
import { useLevelCheck, type LevelCheck, type LevelCheckDomainResult } from '../api/levelChecks'
import { useLayoutMode } from '../components/layoutMode'
import { Rico } from '../components/Rico'
import { EmptyState } from '../components/states/EmptyState'
import { ErrorState } from '../components/states/ErrorState'
import { LoadingState } from '../components/states/LoadingState'
import { button } from '../components/ui/button'
import { card } from '../components/ui/card'
import { eyebrow } from '../components/ui/typography'
import { learningPathOf } from '../tour/tourSteps'
import { LevelCheckDomainStep } from './LevelCheckDomainStep'
import { LevelCheckResult } from './LevelCheckResult'
import { LevelCheckStepper } from './LevelCheckStepper'
import { estimatedMinutes, isOver, notionCount, type DomainVerdict } from './levelCheckRun'

/**
 * Le test de niveau d'un sujet (ADR 0068, planche `TestNiveau` de l'ADR 0077) : deux questions par domaine des bases,
 * posées une à la fois, pour sauter dans le Tour et en révision ce qu'on sait déjà. Deux domaines ratés de suite
 * arrêtent le test. Réservé aux comptes : les notions connues sont à l'utilisateur. Sans la navigation sur un
 * téléphone, comme une leçon : une croix le quitte.
 */
export function LevelCheckPage() {
  const { slug = '' } = useParams()
  const check = useLevelCheck(slug)
  const [cancelled, setCancelled] = useState(false)
  useLayoutMode({ focus: true })

  return (
    <section className="flex min-h-[calc(100dvh-1rem)] flex-col gap-4 md:min-h-0">
      <header className="flex items-center gap-2">
        <Link
          to={learningPathOf(slug)}
          aria-label="Quitter le test"
          className="-ml-2.5 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-surface-muted"
        >
          <X weight="bold" aria-hidden className="size-6" />
        </Link>
        {/* Son nom est dit d'un trait (« Test de niveau : Go »), comme le titre de l'onglet. */}
        <h1
          aria-label={check.data ? `Test de niveau : ${check.data.subjectTitle}` : undefined}
          className="flex flex-1 flex-col"
        >
          <span className={`${eyebrow()} text-brand-strong`}>
            Test de niveau{check.data && <span className="sr-only"> : </span>}
          </span>
          {check.data && <span className="text-lg font-black">{check.data.subjectTitle}</span>}
        </h1>
        {check.data && (
          <span className="text-[0.8125rem] font-extrabold text-ink-muted">
            environ {estimatedMinutes(check.data.domains)} min
          </span>
        )}
      </header>
      {cancelled && (
        <p role="status" className="rounded-2xl bg-surface-muted px-4 py-3 font-bold text-ink-soft">
          Test annulé : le Tour et tes révisions reprennent toutes les bases.
        </p>
      )}
      <Body
        subject={slug}
        check={check}
        onCancelled={() => setCancelled(true)}
        onStart={() => setCancelled(false)}
      />
    </section>
  )
}

function Body({
  subject,
  check,
  onCancelled,
  onStart,
}: {
  subject: string
  check: ReturnType<typeof useLevelCheck>
  onCancelled: () => void
  onStart: () => void
}) {
  if (check.error instanceof ApiError && [404, 422].includes(check.error.status)) {
    return (
      <EmptyState
        title="Pas de test de niveau pour ce sujet"
        text={check.error.message}
        pose="thinking"
      >
        <Link to="/tours" className={button({ variant: 'secondary', size: 'sm' })}>
          Voir les Tours
        </Link>
      </EmptyState>
    )
  }
  if (check.isError) {
    return (
      <ErrorState
        layout="page"
        message="Impossible de charger le test de niveau."
        onRetry={() => void check.refetch()}
      />
    )
  }
  if (!check.data) return <LoadingState label="Chargement du test…" shape="card" />
  // Un nouveau tirage (après l'annulation) repart de l'introduction.
  return (
    <LevelCheckRun
      key={check.dataUpdatedAt}
      subject={subject}
      check={check.data}
      onCancelled={onCancelled}
      onStart={onStart}
    />
  )
}

/** Le déroulé du test : l'introduction, les domaines un par un, puis le résultat. */
function LevelCheckRun({
  subject,
  check,
  onCancelled,
  onStart,
}: {
  subject: string
  check: LevelCheck
  onCancelled: () => void
  onStart: () => void
}) {
  const [started, setStarted] = useState(false)
  const [verdicts, setVerdicts] = useState<DomainVerdict[]>([])
  const [knownNotions, setKnownNotions] = useState(check.knownNotions)
  const domainCount = check.domains.length

  if (!started) {
    return (
      <Intro
        check={check}
        onStart={() => {
          onStart()
          setStarted(true)
        }}
      />
    )
  }
  if (isOver(verdicts, domainCount)) {
    return (
      <LevelCheckResult
        subject={subject}
        check={check}
        verdicts={verdicts}
        knownNotions={knownNotions}
        onCancelled={onCancelled}
      />
    )
  }
  const domain = check.domains[verdicts.length]
  const next = (result: LevelCheckDomainResult) => {
    setVerdicts([...verdicts, { domain: result.domain, passed: result.passed }])
    setKnownNotions(result.knownNotions)
  }
  return (
    <>
      <LevelCheckStepper domains={check.domains} verdicts={verdicts} />
      <LevelCheckDomainStep
        key={domain.id}
        subject={subject}
        domain={domain}
        rank={verdicts.length + 1}
        domainCount={domainCount}
        isLast={(passed) => isOver([...verdicts, { domain: domain.id, passed }], domainCount)}
        onNext={next}
      />
    </>
  )
}

/** Ce que le test pose et ce qu'il change, avant la première question. */
function Intro({ check, onStart }: { check: LevelCheck; onStart: () => void }) {
  const minutes = estimatedMinutes(check.domains)
  const rules = [
    {
      icon: ListNumbers,
      text: `${check.domains.length} domaines des bases, environ ${minutes} minute${minutes > 1 ? 's' : ''} si tu les connais tous.`,
    },
    {
      icon: CheckCircle,
      text: 'Un domaine réussi, c’est toutes ses réponses justes : ses notions sont sautées.',
    },
    {
      icon: ArrowUUpLeft,
      text: 'Tu pourras annuler le test à la fin, si tu t’es surestimé.',
    },
  ]
  return (
    <>
      <div className="flex items-end gap-2">
        <Rico pose="reading" size={88} decorative />
        <p className="flex-1 pb-1.5 text-[1.375rem] leading-[1.2] font-black tracking-[-0.0125rem]">
          Tu connais déjà un peu {check.subjectTitle} ?
        </p>
      </div>
      <p className="font-bold text-ink-soft">
        Deux questions par domaine des bases, une à la fois. Chaque domaine réussi est sauté dans le
        Tour et passe après le reste en révision. On s’arrête dès que ça coince : deux domaines
        ratés de suite, et le Tour prend le relais.
      </p>
      <ul className={`${card()} flex flex-col gap-3 max-md:bg-surface-muted max-md:shadow-none`}>
        {rules.map(({ icon: Icon, text }) => (
          <li
            key={text}
            className="flex items-center gap-3 text-[0.9375rem] font-bold text-ink-soft"
          >
            <Icon weight="bold" aria-hidden className="size-6 shrink-0 text-brand" />
            {text}
          </li>
        ))}
      </ul>
      {check.knownNotions > 0 && (
        <p className="text-sm font-bold text-ink-muted">
          Tu as déjà passé ce test : {notionCount(check.knownNotions)} sautée
          {check.knownNotions > 1 ? 's' : ''}. Le refaire n’enlève rien.
        </p>
      )}
      <button
        type="button"
        onClick={onStart}
        className={`mt-auto mb-4 w-full md:mt-2 md:w-auto md:min-w-56 md:self-start ${button({ size: 'lg' })}`}
      >
        Commencer le test
      </button>
    </>
  )
}
