import { expect, type Page } from '@playwright/test'

/** Plus long que la correction (5 s, recallio.live.reveal-seconds) qui précède chaque question, et la fin. */
export const NEXT_QUESTION_TIMEOUT_MS = 10_000
/** Le moins de questions que l'écran propose : dix, chacune suivie de cinq secondes de correction. */
export const QUESTIONS = 10
/** Le délai d'un parcours qui joue une partie à code jusqu'au classement. */
export const GAME_TIMEOUT_MS = 240_000

/** Ne garde que Go parmi les sujets de la partie : le parcours ne dépend pas des sujets que suit le compte. */
export async function chooseOnlyGo(page: Page) {
  const subjects = page.getByRole('group', { name: 'Les sujets' })
  const go = subjects.getByRole('button', { name: 'Go', exact: true })
  if ((await go.getAttribute('aria-pressed')) !== 'true') await go.click()
  for (const chosen of await subjects.getByRole('button', { pressed: true }).all()) {
    if ((await chosen.innerText()).trim() !== 'Go') await chosen.click()
  }
  await expect(subjects.getByRole('button', { pressed: true })).toHaveCount(1)
}

/** Le code de la salle d'attente de l'hôte, tel qu'il s'affiche : six chiffres, en deux groupes de trois. */
export async function shownGameCode(host: Page): Promise<string> {
  return host
    .getByRole('region', { name: 'Le code de la partie' })
    .getByText(/^\d{3}\s\d{3}$/)
    .innerText()
}

/** Répond à la question affichée par sa première tuile, sans chercher la bonne réponse. */
async function answerFirstTile(page: Page) {
  const tiles = page.getByRole('group', {
    name: /^(Choisis une réponse|Plusieurs réponses possibles)$/,
  })
  await tiles.getByRole('button').first().click()
  // Une question à plusieurs réponses attend « Valider » ; une autre part au premier toucher.
  const validate = page.getByRole('button', { name: 'Valider' })
  if (await validate.isVisible()) await validate.click()
}

/**
 * Joue la partie lancée jusqu'au classement final, où chacun lit sa place : chaque joueur répond à chaque question,
 * et la correction arrive dès que tous ont répondu, sans attendre la fin du chrono.
 */
export async function playToFinalStandings(players: Page[]) {
  const found = new RegExp(`sur ${players.length} (a|ont) trouvé\\.`)
  for (let question = 1; question <= QUESTIONS; question++) {
    for (const page of players) {
      // La question suivante vient après les 5 secondes de correction : on l'attend plus longtemps.
      await expect(page.getByText(`${question} / ${QUESTIONS}`, { exact: true })).toBeVisible({
        timeout: NEXT_QUESTION_TIMEOUT_MS,
      })
      await expect(page.getByRole('timer')).toBeVisible()
      await answerFirstTile(page)
    }
    for (const page of players) {
      await expect(page.getByText(found)).toBeVisible()
      await expect(page.getByRole('region', { name: 'Classement' })).toBeVisible()
    }
  }
  for (const page of players) {
    await expect(page.getByRole('heading', { name: /^Tu finis (1er|2e) !$/ })).toBeVisible({
      timeout: NEXT_QUESTION_TIMEOUT_MS,
    })
    await expect(page.getByRole('list', { name: 'Podium' }).getByRole('listitem')).toHaveCount(
      players.length,
    )
  }
}
