import { Warning } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import type { CreatedAccessCodeBatch } from '../../api/accessCodes'
import { button } from '../../components/ui/button'
import { plural } from './labels'
import { heading } from '../../components/ui/typography'

/**
 * Les codes d'un lot qui vient d'être créé (ADR 0079) : le serveur ne les rend que cette fois, et n'en garde que
 * l'empreinte. L'écran les montre aussitôt, avec de quoi les copier, et prévient qu'ils ne reviendront pas. Ils ne
 * vivent que dans l'état de la page : ni stockage, ni cache ; quitter la page les oublie.
 *
 * @param onDismiss l'admin a noté les codes : l'écran les oublie
 */
export function CreatedCodes({
  created,
  onDismiss,
}: {
  created: CreatedAccessCodeBatch
  onDismiss: () => void
}) {
  const title = useRef<HTMLHeadingElement>(null)
  const [copy, setCopy] = useState<'copied' | 'failed'>()
  // Le titre reçoit le focus : un lecteur d'écran annonce les codes, et le clavier repart d'ici.
  useEffect(() => title.current?.focus(), [created])

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(created.codes.join('\n'))
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
  }

  const count = created.codes.length
  return (
    <section
      aria-labelledby="created-codes-title"
      className="flex flex-col gap-3 rounded-xl border border-warning-line bg-warning-soft p-4"
    >
      <h2
        id="created-codes-title"
        ref={title}
        tabIndex={-1}
        className={`${heading({ size: 'md' })} focus-visible:outline-none`}
      >
        {plural(count, 'code')} créé{count > 1 ? 's' : ''} pour « {created.batch.label} »
      </h2>
      <p className="flex items-start gap-2 font-semibold">
        <Warning weight="fill" aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
        Note-les maintenant : ils ne seront plus jamais affichés. Recallio n’en garde qu’une
        empreinte, et un code perdu ne se retrouve pas.
      </p>
      <ol className="flex flex-col gap-1 font-mono text-sm sm:text-base">
        {created.codes.map((code) => (
          <li key={code} className="rounded-lg bg-surface px-3 py-2 break-all">
            {code}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void copyAll()} className={button()}>
          Copier tout
        </button>
        <button type="button" onClick={onDismiss} className={button({ variant: 'secondary' })}>
          J’ai noté les codes
        </button>
      </div>
      <p role="status" className="text-sm font-semibold empty:hidden">
        {copy === 'copied' && 'Codes copiés.'}
        {copy === 'failed' && 'La copie n’a pas marché : sélectionne les codes à la main.'}
      </p>
    </section>
  )
}
