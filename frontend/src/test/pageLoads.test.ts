import { describe, expect, it } from 'vitest'
import { pagesLoaded, trackPageLoad } from './pageLoads'

/** Une promesse qu'on tient de l'extérieur, comme le chargement d'un module. */
function pending() {
  let settle = (): void => {}
  let fail = (): void => {}
  const promise = new Promise<void>((resolve, reject) => {
    settle = resolve
    fail = () => reject(new Error('Le module ne se charge pas'))
  })
  return { promise, settle, fail }
}

describe('the code of the pages that a test is loading', () => {
  it('lets a test go on at once when no page is loading', async () => {
    await expect(pagesLoaded()).resolves.toBeUndefined()
  })

  it('waits for the code of a page, and for the one it asks for in turn', async () => {
    const page = pending()
    const nested = pending()
    trackPageLoad(page.promise)
    let done = false
    const waiting = pagesLoaded().then(() => {
      done = true
    })

    // La page arrive, et demande à son tour un autre morceau : l'attente continue.
    trackPageLoad(nested.promise)
    page.settle()
    await Promise.resolve()
    expect(done).toBe(false)

    nested.settle()
    await waiting
    expect(done).toBe(true)
  })

  it('does not hang on a page that fails to load: the test then says so itself', async () => {
    const page = pending()
    trackPageLoad(page.promise)
    page.fail()

    await expect(pagesLoaded()).resolves.toBeUndefined()
  })
})
