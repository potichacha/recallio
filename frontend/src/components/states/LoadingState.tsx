/** Un bloc de la silhouette, comme le `.sk` des planches (ADR 0077) : un aplat de la couleur creuse, aux coins ronds. */
const BLOCK = 'rounded-[0.875rem] bg-surface-sunken'

/**
 * La silhouette de ce qui arrive : une page de texte, une grille de tuiles, une carte, une seule ligne, une liste de
 * rangées, une porte (son bandeau, puis ses cartes), ou l'accueil (les révisions du jour, puis la carte dominante,
 * comme sur la planche `Chargement`). Elle prend la forme et à peu près la hauteur de ce qu'elle remplace : rien ne
 * saute quand les données arrivent (stabilité mesurée, ADR 0058).
 */
export type LoadingShape = 'page' | 'tiles' | 'card' | 'line' | 'rows' | 'door' | 'home'

const TILES = 6
const ROWS = 4

function Silhouette({ shape }: { shape: LoadingShape }) {
  if (shape === 'line') return <div className={`${BLOCK} h-5 w-2/3`} />
  if (shape === 'tiles') {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: TILES }, (_, index) => (
          <div key={index} className={`${BLOCK} h-16 rounded-xl`} />
        ))}
      </div>
    )
  }
  if (shape === 'rows') {
    return (
      <div className="flex flex-col gap-3">
        {Array.from({ length: ROWS }, (_, index) => (
          <div key={index} className={`${BLOCK} h-[4.5rem] rounded-2xl`} />
        ))}
      </div>
    )
  }
  if (shape === 'door') {
    return (
      <div className="flex flex-col gap-3.5">
        <div
          className={`${BLOCK} -mx-4 -mt-2 h-36 rounded-t-none rounded-b-3xl md:mx-0 md:mt-0 md:rounded-3xl`}
        />
        <div className={`${BLOCK} h-[4.5rem] rounded-2xl`} />
        <div className={`${BLOCK} h-[4.5rem] rounded-2xl`} />
        <div className={`${BLOCK} h-[4.5rem] rounded-2xl`} />
      </div>
    )
  }
  if (shape === 'home') {
    return (
      <div className="flex flex-col gap-3.5 md:gap-5">
        <div className={`${BLOCK} h-[3.75rem] rounded-[1.25rem]`} />
        <div className={`${BLOCK} h-[14.5rem] rounded-3xl`} />
      </div>
    )
  }
  if (shape === 'card') {
    return (
      <div className="flex flex-col gap-3 rounded-2xl bg-surface p-4.5 shadow-relief">
        <div className={`${BLOCK} h-4 w-1/3`} />
        <div className={`${BLOCK} h-5 w-full`} />
        <div className={`${BLOCK} h-5 w-4/5`} />
        <div className={`${BLOCK} h-12 w-full rounded-xl`} />
        <div className={`${BLOCK} h-12 w-full rounded-xl`} />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <div className={`${BLOCK} h-8 w-1/2`} />
      <div className={`${BLOCK} h-4 w-full`} />
      <div className={`${BLOCK} h-4 w-5/6`} />
      <div className={`${BLOCK} h-4 w-2/3`} />
      <div className={`${BLOCK} mt-2 h-[4.5rem] rounded-2xl`} />
      <div className={`${BLOCK} h-[4.5rem] rounded-2xl`} />
    </div>
  )
}

/**
 * Un écran ou un bloc qui charge (ADR 0058) : la silhouette grise de ce qui arrive, plutôt qu'une ligne de texte. Elle
 * n'apparaît qu'après un court délai, pour qu'une réponse rapide n'en montre aucune, et ne pulse pas pour qui a demandé
 * moins d'animations. La silhouette est muette : `label` dit aux lecteurs d'écran ce qui charge.
 */
export function LoadingState({
  label = 'Chargement…',
  shape = 'page',
}: {
  label?: string
  shape?: LoadingShape
}) {
  return (
    <div aria-busy="true">
      <p className="sr-only">{label}</p>
      <div aria-hidden="true" className="motion-safe:animate-skeleton motion-reduce:animate-appear">
        <Silhouette shape={shape} />
      </div>
    </div>
  )
}
