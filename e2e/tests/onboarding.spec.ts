import { expect, test } from './support/test'
import { signIn, USERS } from './support/auth'

test.describe('Premier login', () => {
  test('tells their goal, chooses a subject, then reviews it for the chosen length', async ({
    page,
  }) => {
    await signIn(page, USERS.carol)

    // Le but règle la première étape (ADR 0052) : qui prépare un entretien part réviser. Un écran par étape
    // (ADR 0077) : le but, le sujet, puis la date de l'entretien, facultative.
    await expect(page.getByRole('heading', { name: 'Qu’est-ce qui t’amène ?' })).toBeVisible()
    await expect(page.getByRole('img', { name: 'Étape 1 sur 3' })).toBeVisible()
    const goOn = page.getByRole('button', { name: 'Continuer', exact: true })
    await expect(goOn).toBeDisabled()
    await page
      .getByRole('radiogroup', { name: 'Ton but' })
      .getByText('Je prépare un entretien')
      .click()
    await goOn.click()

    await expect(page.getByRole('heading', { name: 'Sur quel sujet ?' })).toBeVisible()
    await page
      .getByRole('radiogroup', { name: 'Ton sujet' })
      .getByText('Go', { exact: true })
      .click()
    await goOn.click()

    await expect(
      page.getByRole('heading', { name: 'Ton entretien, c’est pour quand ?' }),
    ).toBeVisible()
    // Retour, puis de nouveau en avant : le sujet choisi est resté coché.
    await page.getByRole('button', { name: 'Retour', exact: true }).click()
    await expect(page.getByRole('radio', { name: 'Go', exact: true })).toBeChecked()
    await goOn.click()
    await page.getByRole('button', { name: 'C’est parti', exact: true }).click()

    await expect(page.getByRole('heading', { name: 'Réviser Go' })).toBeVisible()
    await page.getByRole('group', { name: 'Durée' }).getByText('5 min', { exact: true }).click()
    await page.getByRole('button', { name: 'Commencer' }).click()
    await expect(page.getByRole('timer', { name: 'Temps restant' })).toHaveText('Encore 5 min')
    await expect(page.locator('article header')).toContainText('Go ·')
    // La première carte se corrige sur le serveur (ADR 0051) : on la valide, sans rien retourner.
    await expect(
      page.locator('article').first().getByRole('button', { name: 'Valider' }),
    ).toBeVisible()
  })
})
