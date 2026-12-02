import { signIn, USERS } from './support/auth'
import { expect, test, type Page } from './support/test'

/** Coche le sujet s'il ne l'est pas déjà : les réglages de la dernière séance sont retenus sur l'appareil. */
async function chooseSubject(page: Page, title: string) {
  const chip = page.getByRole('button', { name: title, exact: true })
  if ((await chip.getAttribute('aria-pressed')) !== 'true') await chip.click()
  await expect(chip).toHaveAttribute('aria-pressed', 'true')
}

/** Répond à la question affichée sans chercher la bonne réponse, et attend son verdict. */
async function answerBlindly(page: Page) {
  const question = page.locator('main article')
  await question.getByRole('radio').or(question.getByRole('checkbox')).first().check()
  await question.getByRole('button', { name: 'Valider' }).click()
  await expect(question.getByRole('status')).toHaveText(/Bien joué !|Pas tout à fait/)
}

/**
 * La révision intensive (ADR 0077, 0078). Chaque passage fait corriger trois réponses : un compte sans Plus en a vingt
 * par jour (ADR 0079), ce que la pile, neuve à chaque run de la CI, ne dépasse pas.
 */
test.describe('La révision intensive (ADR 0078)', () => {
  test('sets a session, formulates before the choices, then reads the summary @mobile', async ({
    page,
  }) => {
    await signIn(page, USERS.bob, '/practice')
    await page.getByRole('link', { name: /^Révision intensive/ }).click()

    // Les réglages : les sujets, le poste visé, « formuler d'abord », et ce qu'il reste aujourd'hui sans Plus.
    await expect(page).toHaveURL(/\/practice\/drill$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Révision intensive' })).toBeVisible()
    await chooseSubject(page, 'Go')
    await chooseSubject(page, 'Java')
    await page.getByRole('button', { name: 'Junior' }).click()
    const formulateFirst = page.getByRole('switch', { name: 'Formuler d’abord' })
    if ((await formulateFirst.getAttribute('aria-checked')) !== 'true') await formulateFirst.click()
    await expect(
      page.getByText(/^\d+ questions? gratuites? restantes? aujourd’hui\.$/),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Lancer' }).click()

    // La question, sans ses choix : on formule d'abord, et rien de ce texte ne part vers le serveur.
    await expect(page.getByRole('heading', { level: 1, name: 'Question 1' })).toBeVisible()
    const sent: string[] = []
    page.on('request', (request) => sent.push(`${request.url()} ${request.postData() ?? ''}`))
    const question = page.locator('main article')
    await expect(question.getByRole('img', { name: /^\d+ choix cachés$/ })).toBeVisible()
    await expect(question.getByRole('radio').or(question.getByRole('checkbox'))).toHaveCount(0)
    await question
      .getByRole('textbox', { name: 'Ta réponse, avec tes mots' })
      .fill('Ma formulation reste ici.')
    await question.getByRole('button', { name: 'Montrer les choix' }).click()

    // Les choix apparaissent, le serveur corrige, et la formulation reste à côté de la bonne réponse.
    await answerBlindly(page)
    await expect(question.getByText('Ta formulation')).toBeVisible()
    await expect(question.getByText('Ma formulation reste ici.')).toBeVisible()
    await expect(question.getByText(/^(La bonne réponse|Les bonnes réponses)$/)).toBeVisible()
    expect(sent.join('\n')).not.toContain('Ma formulation')

    // Sans fin : la question suivante arrive ; la croix mène au bilan à tout moment.
    await question.getByRole('button', { name: 'Question suivante' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Question 2' })).toBeVisible()
    await question.getByRole('button', { name: 'Montrer les choix' }).click()
    await answerBlindly(page)
    await page.getByRole('button', { name: 'Terminer et voir le bilan' }).click()

    // Le bilan : le score, chaque notion, et ce que l'entraînement ne change pas.
    await expect(
      page.getByRole('heading', { level: 1, name: /^(Belle séance|Séance terminée)$/ }),
    ).toBeVisible()
    await expect(
      page.getByRole('img', { name: /^\d réponses? justes? sur 2, soit \d+ %$/ }),
    ).toBeVisible()
    await expect(
      page.getByRole('region', { name: /^(À retravailler|Solide)$/ }).first(),
    ).toBeVisible()
    await expect(
      page.getByText('Cet entraînement ne change pas tes révisions du jour.'),
    ).toBeVisible()

    // Rejouer repart de la première question, avec les mêmes réglages.
    await page.getByRole('button', { name: 'Rejouer' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Question 1' })).toBeVisible()
    await question.getByRole('button', { name: 'Montrer les choix' }).click()
    await answerBlindly(page)
    await page.getByRole('button', { name: 'Terminer et voir le bilan' }).click()
    await page.getByRole('link', { name: 'Finir' }).click()
    await expect(page).toHaveURL(/\/practice$/)

    // Les réglages sont retenus sur l'appareil.
    await page.getByRole('link', { name: /^Révision intensive/ }).click()
    await expect(page.getByRole('button', { name: 'Junior' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(page.getByRole('button', { name: 'Go', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})
