import '@testing-library/jest-dom/vitest'
import { cleanup, configure, getConfig } from '@testing-library/react'
import { afterEach } from 'vitest'
import { pagesLoaded } from './pageLoads'

// Les pages se chargent à la demande, et c'est Vitest qui transforme alors leur code : plusieurs secondes sur une
// machine occupée, que payait le premier test de chaque fichier, parfois jusqu'à dépasser son délai. Une attente
// (`findBy`, `waitFor`, un geste de user-event) ne commence donc qu'une fois arrivé le code des pages que `renderAt` a
// demandées (pageLoads.ts) : son délai ne mesure plus que l'écran. Le délai lui-même reste large pour ce qui suit
// (une requête, un rendu), sans que personne n'attende plus longtemps pour autant.
const { asyncWrapper } = getConfig()
configure({
  asyncUtilTimeout: 8000,
  asyncWrapper: (callback) =>
    asyncWrapper(async () => {
      await pagesLoaded()
      return callback()
    }),
})

afterEach(() => {
  cleanup()
  // Les réglages retenus sur l'appareil (durée de session, sons, rappel refusé...) ne passent pas d'un test à l'autre.
  localStorage.clear()
})
