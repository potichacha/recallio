import { CheckCircle, XCircle } from '@phosphor-icons/react'
import type { ExerciseRun } from '../api/review'
import { heading } from '../components/ui/typography'

const STATUS_LABELS: Record<ExerciseRun['status'], string> = {
  PASSED: 'Tous les tests passent !',
  FAILED: 'Des tests échouent.',
  COMPILATION_ERROR: 'Le code ne compile pas.',
  TIMEOUT: 'Le code ne s’est pas arrêté à temps (une boucle infinie ?).',
}

/**
 * Le résultat d'une exécution, dans l'encart « Les tests » des maquettes (ADR 0077) : combien passent, puis chaque
 * test, réussi ou non, avec ce qu'il attendait ; ou les erreurs de compilation. Un test se lit à son icône et à un mot
 * pour les lecteurs d'écran, jamais à sa seule couleur.
 */
export function ExerciseRunResult({ run }: { run: ExerciseRun }) {
  const passed = run.tests.filter((test) => test.passed).length
  const allPassed = run.status === 'PASSED'
  const tone = allPassed ? 'text-success-strong' : 'text-danger-strong'
  return (
    <section
      aria-label="Résultat des tests"
      className="flex flex-col gap-2 rounded-2xl bg-surface-muted p-4"
    >
      <div className="flex flex-wrap items-baseline gap-x-2">
        <p className={`flex-1 ${heading({ size: 'md' })}`}>Les tests</p>
        {run.tests.length > 0 && (
          <p className={`text-sm font-black ${tone}`}>
            {passed} passe{passed > 1 ? 'nt' : ''} sur {run.tests.length}
          </p>
        )}
      </div>
      <p className={`text-sm font-extrabold ${tone}`}>{STATUS_LABELS[run.status]}</p>
      {run.tests.length > 0 && (
        <ul className="flex flex-col gap-1.5 text-sm font-extrabold">
          {run.tests.map((test) => (
            <li key={`${test.className}.${test.name}`} className="flex items-start gap-2.5">
              {test.passed ? (
                <CheckCircle
                  weight="fill"
                  aria-hidden
                  className="mt-px size-5 shrink-0 text-success"
                />
              ) : (
                <XCircle weight="fill" aria-hidden className="mt-px size-5 shrink-0 text-danger" />
              )}
              <span className="flex min-w-0 flex-col">
                <span>
                  <span className="sr-only">{test.passed ? 'Réussi :' : 'Échoué :'}</span>{' '}
                  <code className="font-mono break-words">{test.name}</code>
                </span>
                {!test.passed && test.message && (
                  <span className="font-mono text-xs break-words text-danger-strong">
                    {test.message}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {run.output && (
        <pre className="overflow-x-auto rounded-lg bg-code p-3 font-mono text-xs text-code-ink">
          {run.output}
        </pre>
      )}
    </section>
  )
}
