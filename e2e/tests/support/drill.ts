import { expect, type Page } from '@playwright/test'

/**
 * Coche un sujet de la révision intensive (ADR 0078) s'il ne l'est pas déjà : les réglages de la dernière séance sont
 * retenus sur l'appareil.
 */
export async function chooseDrillSubject(page: Page, title: string) {
  const chip = page.getByRole('button', { name: title, exact: true })
  if ((await chip.getAttribute('aria-pressed')) !== 'true') await chip.click()
  await expect(chip).toHaveAttribute('aria-pressed', 'true')
}

/** Répond à la question affichée sans chercher la bonne réponse, et attend son verdict, rendu par le serveur. */
export async function answerDrillQuestion(page: Page) {
  const question = page.locator('main article')
  await question.getByRole('radio').or(question.getByRole('checkbox')).first().check()
  await question.getByRole('button', { name: 'Valider' }).click()
  await expect(question.getByRole('status')).toHaveText(/Bien joué !|Pas tout à fait/)
}
