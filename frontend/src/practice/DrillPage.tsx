import { useState } from 'react'
import { useSubjects } from '../api/content'
import type { DrillCorrection } from '../api/drill'
import { newDrillSeed, saveDrillSettings, type DrillSettings } from './drillSettings'
import { DrillSession, type DrillOutcome } from './DrillSession'
import { DrillSetup } from './DrillSetup'
import { DrillSummary } from './DrillSummary'

/** Une séance lancée : ses réglages, la graine de son tirage, et ce que le compteur du jour disait à son départ. */
type Run = {
  settings: DrillSettings
  seed: number
  startedAt: number
  freeRemaining?: number
  dailyLimit?: number
}

type Phase =
  | { name: 'setup' }
  | { name: 'session'; run: Run }
  | {
      name: 'summary'
      run: Run
      corrections: DrillCorrection[]
      limitReached: boolean
      durationMs: number
    }

/**
 * La révision intensive (ADR 0077, 0078), sous la porte « S'entraîner » : les réglages, puis des questions sans fin sur
 * plusieurs sujets, corrigées par le serveur, puis un bilan par notion. Tout tient dans cette page : la séance n'existe
 * que dans le navigateur, le serveur ne gardant que le compteur du jour. Rien n'est écrit dans la répétition espacée.
 */
export function DrillPage() {
  const [phase, setPhase] = useState<Phase>({ name: 'setup' })
  const subjects = useSubjects()

  const start = (settings: DrillSettings, usage: Pick<Run, 'freeRemaining' | 'dailyLimit'>) => {
    saveDrillSettings(settings)
    setPhase({
      name: 'session',
      run: { settings, seed: newDrillSeed(), startedAt: Date.now(), ...usage },
    })
  }

  if (phase.name === 'setup') return <DrillSetup onStart={start} />

  const { run } = phase
  if (phase.name === 'session') {
    const end = ({ corrections, limitReached }: DrillOutcome) =>
      setPhase({
        name: 'summary',
        run,
        corrections,
        limitReached,
        durationMs: Date.now() - run.startedAt,
      })
    return (
      <DrillSession
        // Rejouer repart d'une graine neuve : la clé oublie les questions et les corrections de la séance d'avant.
        key={run.seed}
        draw={{ subjects: run.settings.subjects, level: run.settings.level, seed: run.seed }}
        formulateFirst={run.settings.formulateFirst}
        freeRemaining={run.freeRemaining}
        onEnd={end}
        onChangeSettings={() => setPhase({ name: 'setup' })}
      />
    )
  }

  const titleOf = (slug: string) =>
    subjects.data?.find((subject) => subject.slug === slug)?.title ?? slug
  // Ce qu'il reste après cette séance : le dernier compte que le serveur a rendu, sinon celui du départ.
  const freeRemaining = phase.corrections.at(-1)?.remainingToday ?? run.freeRemaining
  return (
    <DrillSummary
      corrections={phase.corrections}
      subjectTitles={run.settings.subjects.map(titleOf)}
      durationMs={phase.durationMs}
      limitReached={phase.limitReached}
      dailyLimit={run.dailyLimit}
      onReplay={() =>
        setPhase({
          name: 'session',
          run: { ...run, seed: newDrillSeed(), startedAt: Date.now(), freeRemaining },
        })
      }
    />
  )
}
