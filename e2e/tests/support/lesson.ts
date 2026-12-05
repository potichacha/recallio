import { expect, type Locator, type Page } from '@playwright/test'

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

/**
 * Valide la leçon dont les questions sont à l'écran (ADR 0037, 0077), jusqu'à « Leçon terminée ! ». Un premier essai,
 * le premier choix partout : chaque verdict montre la bonne réponse. Il les faut toutes justes : sinon les questions
 * se refont, avec les bons choix retrouvés par leur texte, puisqu'ils sont mélangés à chaque affichage. Ne vaut que
 * pour une leçon aux cartes à choix, comme la première du Tour Go.
 */
export async function validateLesson(page: Page) {
  const rights = await answerEveryQuestion(page, async (question) => {
    await question.getByRole('radio').or(question.getByRole('checkbox')).first().check()
  })
  const done = page.getByRole('heading', { name: 'Leçon terminée !' })
  const retry = page.getByRole('button', { name: 'Refaire les questions' })
  await expect(done.or(retry)).toBeVisible()
  if (await retry.isVisible()) {
    await retry.click()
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
}
