import { expect, test, type Locator, type Page } from './support/test'
import { signIn, USERS } from './support/auth'

/** Une exécution passe par le vrai runner et un conteneur du bac à sable Go (ADR 0037) : quelques secondes. */
const RUN_TIMEOUT = 30_000

/** La hauteur du sommaire, en écrans : 4 pour le Tour Go replié en novembre 2026, une douzaine quand tout était déplié. */
const MAX_OUTLINE_SCREENS = 6

test.describe('Le Tour', () => {
  test('reads the Go Tour without an account', async ({ page }) => {
    await page.goto('/subjects/go/tour')
    await expect(page.getByRole('heading', { name: 'Le Tour de Go' })).toBeVisible()

    await page.getByRole('link', { name: 'Commencer le Tour' }).click()

    await expect(page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Se connecter pour exécuter' })).toBeVisible()
  })

  // Le sommaire entier faisait près de 10 000 px de haut sur un téléphone (audit, élément 5) : seul le chapitre où
  // l'on en est s'ouvre.
  test('folds the chapters of the outline on a phone, except the first one @mobile', async ({
    page,
  }) => {
    await page.goto('/subjects/go/tour')
    await expect(page.getByRole('heading', { name: 'Le Tour de Go' })).toBeVisible()

    await expect(page.getByRole('link', { name: 'Bienvenue', exact: true })).toBeVisible()
    const screens = await page.evaluate(
      () => document.documentElement.scrollHeight / window.innerHeight,
    )
    expect(screens).toBeLessThan(MAX_OUTLINE_SCREENS)
  })

  test('runs the program of a page in the sandbox, goes to the next page, then resumes there', async ({
    page,
  }) => {
    await signIn(page, USERS.alice, '/subjects/go')
    await page.getByRole('link', { name: 'Le Tour', exact: true }).click()
    // Le lien de la première notion : « Commencer le Tour » devient « Reprendre le Tour » dès la première page ouverte.
    await page.getByRole('link', { name: 'Bienvenue', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible()

    await page.getByRole('button', { name: 'Exécuter' }).click()

    await expect(page.getByLabel('Sortie standard')).toContainText(
      'Bienvenue dans le Tour de Go !',
      { timeout: RUN_TIMEOUT },
    )
    // La première leçon n'a qu'une page : la suite est la leçon suivante.
    await page.getByRole('link', { name: 'Leçon suivante' }).click()
    await expect(page.getByRole('heading', { name: 'Le premier programme' })).toBeVisible()

    await page.getByRole('link', { name: 'Sommaire du Tour' }).click()
    await expect(page.getByRole('link', { name: 'Reprendre le Tour' })).toHaveAttribute(
      'href',
      '/subjects/go/tour/hello-world',
    )
  })

  test('validates the first lesson with its questions, one at a time, retrying with the corrections', async ({
    page,
  }) => {
    await signIn(page, USERS.alice, '/subjects/go/tour')
    await page.getByRole('link', { name: 'Bienvenue', exact: true }).click()
    // Sur une pile qui a déjà servi, la leçon a pu être validée avant : ses questions se refont.
    await page
      .getByRole('region', { name: 'Valider la leçon' })
      .getByRole('link', { name: /^(Passer aux questions|Refaire les questions)$/ })
      .click()

    // Un premier essai, le premier choix partout : chaque verdict montre la bonne réponse. La première leçon du Tour
    // Go n'a que des cartes à choix : on y répond en cochant.
    const rights = await answerEveryQuestion(page, async (question) => {
      await question.getByRole('radio').or(question.getByRole('checkbox')).first().check()
    })
    const done = page.getByRole('heading', { name: 'Leçon terminée !' })
    const retry = page.getByRole('button', { name: 'Refaire les questions' })
    await expect(done.or(retry)).toBeVisible()
    if (await retry.isVisible()) {
      await retry.click()
      // Les choix sont mélangés à chaque affichage : on retrouve les bons par leur texte.
      let asked = 0
      await answerEveryQuestion(page, async (question) => {
        const wanted = rights[asked++] ?? []
        for (const option of await question.locator('label').all()) {
          const text = ((await option.textContent()) ?? '').trim()
          if (wanted.includes(text)) await option.locator('input').check()
        }
      })
    }

    await expect(done).toBeVisible()
    // « Continuer » ramène au chemin ; le sommaire du Tour dit la notion validée.
    await page.getByRole('link', { name: 'Continuer' }).click()
    await expect(page).toHaveURL(/\/learn\?subject=go$/)
    await page.goto('/subjects/go/tour')
    await expect(page.getByRole('listitem').filter({ hasText: 'Bienvenue' })).toContainText(
      'validée',
    )
  })

  test('practices every card of a notion, the server correcting what it can', async ({ page }) => {
    await signIn(page, USERS.alice, '/subjects/go/tour')
    await page.getByRole('link', { name: 'Bienvenue', exact: true }).click()
    await page.getByRole('link', { name: 'S’entraîner sur cette notion' }).click()

    await expect(page.getByRole('heading', { name: /^S’entraîner : / })).toBeVisible()
    // Les formats alternent : une question de cours, puis un vrai ou faux, tous deux corrigés sur leurs choix
    // (ADR 0051).
    for (const number of [1, 2]) {
      await expect(page.getByText(new RegExp(`^Carte ${number} sur \\d+$`))).toBeVisible()
      await page.getByRole('radio').first().check()
      await page.getByRole('button', { name: 'Vérifier' }).click()
      await expect(page.getByText(/^(Juste !|Pas tout à fait\.)$/)).toBeVisible()
      if (number === 1) await page.getByRole('button', { name: 'Carte suivante' }).click()
    }
    await page.getByRole('link', { name: 'Revenir au Tour' }).click()
    await expect(page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible()
  })

  test('checks the program of an « À toi » in the sandbox, without revealing the output', async ({
    page,
  }) => {
    await signIn(page, USERS.alice, '/subjects/go/tour')
    await page.getByRole('link', { name: 'Le premier programme', exact: true }).click()
    const task = page.getByRole('region', { name: 'À toi' })

    // Le code de départ, tel quel, ne donne pas la sortie attendue.
    await task.getByRole('button', { name: 'Vérifier mon programme' }).click()

    await expect(
      task.getByText('Pas encore : la sortie ne correspond pas à celle attendue.'),
    ).toBeVisible({ timeout: RUN_TIMEOUT })
    await expect(task.getByLabel('Sortie standard')).toContainText('Go a été rendu public en ...')
  })
})

/**
 * Répond aux questions d'une leçon, une à la fois, et rend pour chacune le texte de ses bons choix, lu dans sa
 * correction.
 */
async function answerEveryQuestion(
  page: Page,
  answer: (question: Locator) => Promise<void>,
): Promise<string[][]> {
  const position = page.getByRole('img', { name: /^Question 1 sur \d+$/ })
  await expect(position).toBeVisible()
  const total = Number(/sur (\d+)$/.exec((await position.getAttribute('aria-label')) ?? '')?.[1])
  const rights: string[][] = []
  for (let asked = 1; asked <= total; asked++) {
    await expect(page.getByRole('img', { name: `Question ${asked} sur ${total}` })).toBeVisible()
    const question = page.locator('main form')
    await answer(question)
    await question.getByRole('button', { name: 'Valider' }).click()
    await expect(question.getByText(/^(Juste !|Pas tout à fait\.)$/)).toBeVisible()
    rights.push(
      await question.locator('label').evaluateAll((options) =>
        options
          .map((option) => (option.textContent ?? '').trim())
          .filter((text) => /Bonne réponse(, non cochée)?$/.test(text))
          .map((text) => text.replace(/Bonne réponse(, non cochée)?$/, '').trim()),
      ),
    )
    await question.getByRole('button', { name: /^(Continuer|Terminer la leçon)$/ }).click()
  }
  return rights
}
