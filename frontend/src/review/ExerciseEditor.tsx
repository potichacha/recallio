import { LoadingState } from '../components/states/LoadingState'
import { lazy, Suspense, useId, useState, type ReactNode } from 'react'
import type { ExerciseFile } from '../api/review'

const CodeEditor = lazy(() => import('../components/CodeEditor'))

type Tab = { file: ExerciseFile; editable: boolean }

/**
 * L'habillage des onglets. `code` est le panneau sombre des maquettes « trois portes » (ADR 0077) : les onglets et les
 * actions dans une barre, l'éditeur dessous, d'un seul bloc en relief.
 */
const TONES = {
  default: {
    frame: 'flex flex-col gap-2',
    bar: 'flex flex-wrap items-center gap-1',
    tab: 'rounded-t-lg border-b-2 px-3 py-1.5 font-mono text-xs',
    selected: 'border-brand text-brand-strong',
    other: 'border-transparent text-ink-muted hover:text-ink-soft',
    note: 'text-ink-faint',
    panel: '',
  },
  code: {
    frame: 'flex flex-col overflow-hidden rounded-2xl bg-code shadow-press',
    bar: 'flex flex-wrap items-center gap-1 bg-code-bar pr-2 pl-3',
    tab: 'min-h-11 border-b-2 px-2 font-mono text-xs focus-visible:outline-code-ink',
    selected: 'border-sun text-code-ink',
    other: 'border-transparent text-code-muted hover:text-code-ink',
    note: 'text-code-muted',
    // L'éditeur perd son propre cadre : c'est le panneau qui l'entoure.
    panel: '[&>div]:rounded-none [&>div]:border-0',
  },
}

/**
 * Les fichiers d'un exercice, un onglet chacun : ceux du code de départ se modifient, les tests se lisent. Chaque
 * éditeur reste monté quand on change d'onglet : le texte, le curseur et l'historique d'annulation sont gardés. Le Tour
 * s'en sert aussi pour ses programmes, sans tests (ADR 0037).
 */
export function ExerciseEditor({
  files,
  tests,
  readOnly,
  onEdit,
  label = "Fichiers de l'exercice",
  tone = 'default',
  actions,
}: {
  files: ExerciseFile[]
  tests: ExerciseFile[]
  readOnly: boolean
  onEdit: (path: string, content: string) => void
  /** Le nom de la liste des onglets, pour les lecteurs d'écran. */
  label?: string
  tone?: keyof typeof TONES
  /** Les boutons posés au bout de la barre des onglets : « Exécuter », « Réinitialiser ». */
  actions?: ReactNode
}) {
  const id = useId()
  const tabs: Tab[] = [
    ...files.map((file) => ({ file, editable: true })),
    ...tests.map((file) => ({ file, editable: false })),
  ]
  const [selected, setSelected] = useState(tabs[0]?.file.path)
  const look = TONES[tone]

  return (
    <div className={look.frame}>
      <div className={look.bar}>
        <div role="tablist" aria-label={label} className="flex flex-1 flex-wrap gap-1">
          {tabs.map(({ file, editable }, index) => (
            <button
              key={file.path}
              type="button"
              role="tab"
              id={`${id}-tab-${index}`}
              aria-selected={file.path === selected}
              aria-controls={`${id}-panel-${index}`}
              onClick={() => setSelected(file.path)}
              className={`${look.tab} ${file.path === selected ? look.selected : look.other}`}
            >
              {file.path}
              {!editable && <span className={`ml-1 font-sans ${look.note}`}>(test)</span>}
            </button>
          ))}
        </div>
        {actions}
      </div>
      {tabs.map(({ file, editable }, index) => (
        <div
          key={file.path}
          role="tabpanel"
          id={`${id}-panel-${index}`}
          aria-labelledby={`${id}-tab-${index}`}
          hidden={file.path !== selected}
          className={look.panel}
        >
          <Suspense fallback={<LoadingState label="Chargement de l’éditeur…" shape="line" />}>
            <CodeEditor
              label={file.path}
              value={file.content}
              readOnly={readOnly || !editable}
              onChange={editable ? (content) => onEdit(file.path, content) : undefined}
            />
          </Suspense>
        </div>
      ))}
    </div>
  )
}
