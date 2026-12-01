import { Play } from '@phosphor-icons/react'
import { useState } from 'react'
import { useLocation } from 'react-router'
import { ApiError } from '../api/errors'
import { useRunProgram, type ProgramFile } from '../api/tour'
import { useSession } from '../auth/session'
import { ExerciseEditor } from '../review/ExerciseEditor'
import { ProgramOutput } from './ProgramOutput'
import { ResetButton } from './ResetButton'
import { button } from '../components/ui/button'

/** Le bouton jaune de la barre du programme, dont le focus se voit sur un fond sombre. */
const RUN = `my-1.5 ${button({ variant: 'sun' })} focus-visible:outline-code-ink`

/**
 * Le programme d'une page du Tour (ADR 0037) : on le modifie, on l'exécute dans le bac à sable, on lit ce qu'il écrit.
 * « Réinitialiser » rend le programme de la page. Lire le Tour est public ; exécuter demande d'être connecté. C'est le
 * panneau sombre des maquettes (ADR 0077) : « Exécuter » est dans sa barre, à côté du nom du fichier.
 */
export function Playground({ files }: { files: ProgramFile[] }) {
  const session = useSession()
  const location = useLocation()
  const [edited, setEdited] = useState(files)
  // L'éditeur ne lit son contenu qu'à sa création : le recréer est la seule façon de rendre le programme de la page.
  const [version, setVersion] = useState(0)
  const run = useRunProgram()

  const edit = (path: string, content: string) =>
    setEdited((current) => current.map((file) => (file.path === path ? { path, content } : file)))

  const reset = () => {
    setEdited(files)
    setVersion((current) => current + 1)
    run.reset()
  }

  const actions = (
    <>
      <ResetButton onClick={reset} />
      {session.status === 'authenticated' ? (
        <button
          type="button"
          disabled={run.isPending}
          onClick={() => run.mutate(edited)}
          className={RUN}
        >
          <Play weight="fill" aria-hidden className="size-4" />
          {run.isPending ? 'Exécution…' : 'Exécuter'}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => session.login(location.pathname + location.search)}
          className={RUN}
        >
          Se connecter pour exécuter
        </button>
      )}
    </>
  )

  return (
    <section aria-label="Programme" className="flex flex-col gap-3">
      <ExerciseEditor
        key={version}
        label="Fichiers du programme"
        files={edited}
        tests={[]}
        readOnly={false}
        onEdit={edit}
        tone="code"
        actions={actions}
      />
      {run.error && (
        <p role="alert" className="text-sm font-bold text-danger">
          {run.error instanceof ApiError ? run.error.message : 'L’exécution a échoué.'}
        </p>
      )}
      {run.data && <ProgramOutput run={run.data} />}
    </section>
  )
}
