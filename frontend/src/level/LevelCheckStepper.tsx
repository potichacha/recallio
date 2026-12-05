import { Check, X } from '@phosphor-icons/react'
import type { LevelCheckDomain } from '../api/levelChecks'
import type { DomainVerdict } from './levelCheckRun'

const DOT = 'flex size-8 items-center justify-center rounded-full text-[0.8125rem] font-black'

/**
 * Les domaines du test de niveau, en pastilles (ADR 0077, planche `TestNiveau`) : une coche pour un domaine réussi,
 * une croix pour un domaine à voir, la couleur de la marque là où l'on en est. Un sujet compte une douzaine de
 * domaines : les pastilles passent à la ligne, et seul le domaine en cours est nommé, au-dessus de sa question. Un
 * lecteur d'écran lit le nom et le verdict de chacun.
 *
 * @param verdicts les domaines déjà posés, dans l'ordre : le suivant est celui où l'on en est
 */
export function LevelCheckStepper({
  domains,
  verdicts,
}: {
  domains: LevelCheckDomain[]
  verdicts: DomainVerdict[]
}) {
  return (
    <ol
      aria-label="Les domaines du test"
      className="flex flex-wrap gap-1.5 rounded-[1.375rem] bg-surface-muted p-3 md:bg-surface md:shadow-relief"
    >
      {domains.map((domain, index) => {
        const verdict = verdicts[index]
        const current = index === verdicts.length
        if (verdict) {
          return (
            <li key={domain.id}>
              <span
                aria-hidden="true"
                className={`${DOT} ${verdict.passed ? 'bg-success text-on-success' : 'bg-danger-soft text-danger-strong'}`}
              >
                {verdict.passed ? (
                  <Check weight="bold" className="size-4" />
                ) : (
                  <X weight="bold" className="size-4" />
                )}
              </span>
              <span className="sr-only">
                {domain.title} : {verdict.passed ? 'réussi' : 'à voir dans le Tour'}
              </span>
            </li>
          )
        }
        return (
          <li key={domain.id} aria-current={current ? 'step' : undefined}>
            <span
              aria-hidden="true"
              className={`${DOT} ${current ? 'bg-brand text-on-brand outline-3 outline-brand-line' : 'bg-surface-sunken text-ink'}`}
            >
              {index + 1}
            </span>
            <span className="sr-only">
              {domain.title}
              {current ? ' : en cours' : ''}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
