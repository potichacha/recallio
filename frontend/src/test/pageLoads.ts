/**
 * Le code des pages en cours de chargement dans un test. Une page se charge à la demande (`lazy`, src/routes.tsx) :
 * dans un test, c'est Vitest qui transforme alors le module de la page et tout ce qu'il importe, ce qui prend plusieurs
 * secondes sur une machine occupée. Ce temps-là n'a pas à être pris sur l'attente d'un `findBy` : `renderAt` déclare ici
 * les pages qu'il charge, et les attentes de Testing Library (src/test/setup.ts) commencent une fois ce code arrivé.
 *
 * Ce module n'importe rien de l'application : la mise en place de chaque test le charge, même celle d'un test qui
 * n'affiche aucune page.
 */
const loading = new Set<Promise<unknown>>()

/** Déclare un chargement en cours ; il se retire de lui-même, qu'il réussisse ou non. */
export function trackPageLoad(load: Promise<unknown>) {
  loading.add(load)
  const forget = () => loading.delete(load)
  load.then(forget, forget)
}

/** Rend la main quand plus aucune page ne charge, y compris celles qu'une page chargée a demandées à son tour. */
export async function pagesLoaded() {
  while (loading.size > 0) {
    await Promise.allSettled([...loading])
  }
}
