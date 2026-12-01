import { expect, test } from './support/test'
import { followSubjects, signIn, USERS } from './support/auth'
import { answerCard } from './support/review'

/** L'objectif quotidien vaut 3 cartes dans la pile de test (infra/compose.e2e.yaml). */
const DAILY_GOAL = 3

test.describe('Streak', () => {
  test('starts a streak once the daily goal is reached', async ({ page }) => {
    await signIn(page, USERS.alice, '/profile')
    await followSubjects(page, ['Java'])
    await page.goto('/review')
    await page
      .getByRole('list', { name: 'Tes sujets' })
      .getByRole('link', { name: /^Java\b/ })
      .click()
    await page.getByRole('button', { name: 'Commencer' }).click()

    const reached = page.getByRole('status').filter({ hasText: 'Objectif atteint' })
    for (let review = 0; review < DAILY_GOAL && !(await reached.isVisible()); review++) {
      await answerCard(page)
      await expect(page.getByText(/\d+ cartes? révisées?/)).toContainText(String(review + 1))
    }

    await expect(reached).toHaveText('Objectif atteint ! Ta série passe à 1 jour.')
    await expect(page.getByLabel('Série : 1 jour')).toBeVisible()

    // La série de l'en-tête mène à « Ta progression » (ADR 0077) : la série, ses gels et le calendrier y sont.
    await page.getByRole('link', { name: 'Série : 1 jour' }).click()
    await expect(page.getByRole('heading', { name: 'Ta progression' })).toBeVisible()
    await expect(page.getByText('Série', { exact: true }).locator('..')).toContainText('1 jour')
    // Les derniers jours : seul aujourd'hui a l'objectif atteint.
    await expect(page.getByLabel(/ : objectif atteint$/)).toHaveCount(1)
  })
})
