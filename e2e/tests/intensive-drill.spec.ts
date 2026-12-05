import { newAccount, signIn, signUp, USERS } from './support/auth'
import { answerDrillQuestion, chooseDrillSubject } from './support/drill'
import { expect, test } from './support/test'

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
    await chooseDrillSubject(page, 'Go')
    await chooseDrillSubject(page, 'Java')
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
    await answerDrillQuestion(page)
    await expect(question.getByText('Ta formulation')).toBeVisible()
    await expect(question.getByText('Ma formulation reste ici.')).toBeVisible()
    await expect(question.getByText(/^(La bonne réponse|Les bonnes réponses)$/)).toBeVisible()
    expect(sent.join('\n')).not.toContain('Ma formulation')

    // Sans fin : la question suivante arrive ; la croix mène au bilan à tout moment.
    await question.getByRole('button', { name: 'Question suivante' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Question 2' })).toBeVisible()
    await question.getByRole('button', { name: 'Montrer les choix' }).click()
    await answerDrillQuestion(page)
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
    await answerDrillQuestion(page)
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

  // Le mur du jour (ADR 0079) : ce que « Plus » lève. Un compte créé pour l'occasion, pour que ses vingt réponses ne
  // prennent rien à celles des autres parcours.
  test('stops a new account at its twenty free answers of the day, and leads it to Plus', async ({
    page,
  }) => {
    // Une inscription, puis vingt réponses corrigées une à une : plus long qu'un parcours ordinaire.
    test.setTimeout(90_000)
    const freeAnswers = 20
    await signUp(page, newAccount('Louis', 'Faure'), '/practice/drill')
    await chooseDrillSubject(page, 'Go')
    const formulateFirst = page.getByRole('switch', { name: 'Formuler d’abord' })
    if ((await formulateFirst.getAttribute('aria-checked')) === 'true') await formulateFirst.click()
    await expect(
      page.getByText(`${freeAnswers} questions gratuites restantes aujourd’hui.`),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Lancer' }).click()

    for (let answered = 1; answered <= freeAnswers; answered++) {
      await expect(
        page.getByRole('heading', { level: 1, name: `Question ${answered}` }),
      ).toBeVisible()
      await answerDrillQuestion(page)
      if (answered < freeAnswers) {
        await page.getByRole('button', { name: 'Question suivante' }).click()
      }
    }

    // La vingtième réponse corrigée, le bilan montre le mur à la place de « Rejouer ».
    await page.getByRole('button', { name: 'Terminer et voir le bilan' }).click()
    const wall = page
      .getByRole('status')
      .filter({ hasText: `Tu as fait tes ${freeAnswers} questions gratuites d’aujourd’hui.` })
    await expect(wall).toContainText('Ça repart demain')
    await expect(page.getByRole('button', { name: 'Rejouer' })).toHaveCount(0)

    // Le mur mène à « Plus », qui n'annonce ni prix ni achat : un code, et le retour à la révision intensive.
    await wall.getByRole('link', { name: 'Illimité avec Plus' }).click()
    await expect(page).toHaveURL(/\/plus$/)
    await expect(page.getByRole('link', { name: 'J’ai un code' })).toBeVisible()

    // Les réglages d'une nouvelle séance le disent d'emblée : rien ne se lance avant demain.
    await page.goto('/practice/drill')
    await expect(wall).toBeVisible()
    await expect(page.getByRole('button', { name: 'Lancer' })).toHaveCount(0)
  })
})
