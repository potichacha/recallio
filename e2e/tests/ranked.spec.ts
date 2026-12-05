import { expect, test, type Page } from './support/test'
import { followSubjects, signIn, USERS } from './support/auth'

/**
 * Répond à la question affichée, juste ou non : le premier choix, ou un mot dans chaque trou. Le serveur corrige ; le
 * parcours vérifie seulement qu'il le fait.
 */
async function answerShownQuestion(page: Page, scope = page.locator('body')) {
  const radios = scope.getByRole('radio')
  const checkboxes = scope.getByRole('checkbox')
  const blanks = scope.getByRole('textbox', { name: /^Trou \d+$/ })
  if ((await radios.count()) > 0) {
    await radios.first().check()
  } else if ((await checkboxes.count()) > 0) {
    await checkboxes.first().check()
  } else {
    for (const blank of await blanks.all()) await blank.fill('x')
  }
}

/** Joue les cinq questions d'un duel, une à une, jusqu'au bout. */
async function playDuel(page: Page) {
  for (let question = 1; question <= 5; question++) {
    await expect(page.getByText(`Question ${question} sur 5`)).toBeVisible()
    await answerShownQuestion(page)
    await page.getByRole('button', { name: 'Valider' }).click()
    if (question < 5) {
      await page.getByRole('button', { name: 'Question suivante' }).click()
    }
  }
}

const OUTCOME = /^(Victoire !|Défaite|Égalité)$/

/** Ouvre le classé et y choisit un sujet suivi, par son segment. */
async function openRanked(page: Page, subject: string) {
  await page.goto('/ranked')
  await expect(page.getByRole('heading', { name: 'Ton rang' })).toBeVisible()
  await page
    .getByRole('group', { name: 'Sujet' })
    .getByRole('button', { name: subject, exact: true })
    .click()
  await expect(page.getByRole('region', { name: `Ton rang en ${subject}` })).toBeVisible()
}

test.describe('Examen blanc et classé', () => {
  test('passes a mock exam in Go and gets a mark with the correction', async ({ page }) => {
    await signIn(page, USERS.alice, '/subjects/go/exam')

    await expect(page.getByRole('heading', { name: 'Examen blanc : Go' })).toBeVisible()
    await page.getByRole('button', { name: 'Commencer l’examen' }).click()
    await expect(page.getByRole('timer', { name: 'Temps restant' })).toBeVisible()
    await answerShownQuestion(page, page.getByRole('group', { name: /^Question 1 sur \d+$/ }))
    await page.getByRole('button', { name: 'Rendre ma copie' }).click()

    await expect(page.getByRole('status')).toContainText('% de bonnes réponses')
    await expect(page.getByRole('group', { name: /^Question 1 : (juste|fausse)$/ })).toBeVisible()
  })

  test('plays an asynchronous duel between two players, then both see the result', async ({
    browser,
  }) => {
    const alice = await (await browser.newContext()).newPage()
    const bob = await (await browser.newContext()).newPage()

    // Le classé montre les sujets suivis : chacun suit Go, et l'ouvre sur ce sujet.
    await signIn(alice, USERS.alice)
    await followSubjects(alice, ['Go'])
    await openRanked(alice, 'Go')
    await alice.getByRole('button', { name: 'Chercher un duel' }).click()
    await playDuel(alice)
    await expect(alice.getByText(/Tu as fini : \d \/ 5 bonnes réponses\./)).toBeVisible()

    await signIn(bob, USERS.bob)
    await followSubjects(bob, ['Go'])
    await openRanked(bob, 'Go')
    await bob.getByRole('button', { name: 'Chercher un duel' }).click()
    await expect(
      bob.getByRole('heading', { name: 'Duel classé contre Alice Martin' }),
    ).toBeVisible()
    await playDuel(bob)

    // Le résultat : le score, et, pendant le placement, aucun point de ligue (ADR 0083).
    await expect(bob.getByRole('heading', { name: OUTCOME })).toBeVisible()
    await expect(bob.getByRole('region', { name: 'Le score' })).toContainText('Alice Martin')
    await expect(bob.getByRole('region', { name: 'Ton placement' })).toContainText(
      'Pas de points de ligue',
    )
    await alice.reload()
    await expect(alice.getByRole('heading', { name: OUTCOME })).toBeVisible()

    // Du résultat au classé, où le duel figure parmi les derniers, puis à l'échelle du sujet et retour.
    await bob.getByRole('link', { name: 'Retour au classé' }).click()
    await expect(bob.getByRole('heading', { name: 'Ton rang' })).toBeVisible()
    await expect(bob.getByRole('region', { name: 'Ton rang en Go' })).toContainText('Placement')
    await expect(bob.getByRole('region', { name: 'Derniers duels' })).toContainText('Alice Martin')
    await bob.getByRole('link', { name: 'Voir l’échelle Go' }).click()
    await expect(bob.getByRole('heading', { name: 'L’échelle Go' })).toBeVisible()
    // En placement, personne n'est encore sur l'échelle ; sur une pile déjà jouée, elle a ses lignes.
    await expect(
      bob
        .getByRole('heading', { name: 'Personne sur l’échelle pour l’instant' })
        .or(bob.getByRole('region', { name: 'Les meilleurs' })),
    ).toBeVisible()
    await bob.getByRole('link', { name: 'Retour au classé' }).click()
    await expect(bob.getByRole('heading', { name: 'Ton rang' })).toBeVisible()
    await expect(
      bob.getByRole('group', { name: 'Sujet' }).getByRole('button', { name: 'Go', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true')
  })
})
