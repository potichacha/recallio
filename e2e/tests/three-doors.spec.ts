import { expect, test } from './support/test'
import { newAccount, register } from './support/auth'
import {
  chooseOnlyGo,
  GAME_TIMEOUT_MS,
  playToFinalStandings,
  shownGameCode,
} from './support/codeGame'
import { answerDrillQuestion, chooseDrillSubject } from './support/drill'
import { validateLesson } from './support/lesson'
import { answerCard } from './support/review'

/** Une exécution passe par le vrai runner et un conteneur du bac à sable Go (ADR 0037) : quelques secondes. */
const RUN_TIMEOUT = 30_000
/** La partie à code, plus la leçon, les révisions et la révision intensive qui la précèdent. */
const JOURNEY_TIMEOUT_MS = GAME_TIMEOUT_MS + 120_000

/**
 * Le critère de fin de la refonte « trois portes » (ADR 0077), d'un seul tenant : « un nouveau venu choisit son but,
 * suit une leçon, fait ses révisions du jour, s'entraîne en boucle sur deux sujets, et joue une partie avec un ami qui
 * l'a rejointe par un code ». Chaque écran a son propre parcours, qui en vérifie le détail (onboarding, tour,
 * review-session, intensive-drill, code-game) : celui-ci vérifie l'enchaînement, d'une porte à l'autre, par la
 * navigation, avec un compte créé pour l'occasion.
 */
test.describe('Les trois portes (ADR 0077)', () => {
  test('a newcomer picks a goal, follows a lesson, does the reviews of the day, drills on two subjects, then plays a code game a friend joined by its code', async ({
    page,
    browser,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS)
    const newcomer = newAccount('Nina', 'Roche')
    const navigation = page.getByRole('navigation', { name: 'Navigation principale' })
    const door = (name: string) => navigation.getByRole('link', { name })

    // Un nouveau venu : la page publique, puis son compte, créé chez le fournisseur d'identité.
    await page.goto('/')
    await page.getByRole('button', { name: 'Créer mon compte gratuit' }).click()
    await register(page, newcomer)

    // Son but (ADR 0052) : qui apprend un langage choisit le sien, puis part dans le Tour, sans test de niveau.
    await expect(page.getByRole('heading', { name: 'Qu’est-ce qui t’amène ?' })).toBeVisible()
    const goOn = page.getByRole('button', { name: 'Continuer', exact: true })
    await page
      .getByRole('radiogroup', { name: 'Ton but' })
      .getByText('J’apprends un autre langage')
      .click()
    await goOn.click()
    await page
      .getByRole('radiogroup', { name: 'Ton langage' })
      .getByText('Go', { exact: true })
      .click()
    await goOn.click()
    await page.getByRole('button', { name: 'Commencer le Tour' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Le Tour de Go' })).toBeVisible()

    // La porte « Apprendre » s'ouvre désormais sur son chemin : la première unité, et sa première leçon mise en avant.
    await door('Apprendre').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Ton chemin en Go' })).toBeVisible()
    const firstUnit = page.getByRole('region', { name: 'Premiers pas' })
    await expect(firstUnit.getByText('Unité 1 · 0 leçon sur 6')).toBeVisible()
    await firstUnit.getByRole('link', { name: /^Leçon en cours : Bienvenue/ }).click()

    // La leçon : sa page, son programme exécuté dans le bac à sable, puis ses questions, jusqu'à « Leçon terminée ! ».
    await expect(page.getByRole('heading', { level: 1, name: 'Bienvenue' })).toBeVisible()
    await page.getByRole('button', { name: 'Exécuter' }).click()
    await expect(page.getByLabel('Sortie standard')).toContainText(
      'Bienvenue dans le Tour de Go !',
      { timeout: RUN_TIMEOUT },
    )
    await page
      .getByRole('region', { name: 'Valider la leçon' })
      .getByRole('link', { name: 'Passer aux questions' })
      .click()
    await validateLesson(page)

    // « Continuer » ramène au chemin, qui a avancé d'une leçon.
    await page.getByRole('link', { name: 'Continuer' }).click()
    await expect(page).toHaveURL(/\/learn\?subject=go$/)
    await expect(firstUnit.getByText('Unité 1 · 1 leçon sur 6')).toBeVisible()
    await expect(
      firstUnit.getByRole('link', { name: /^Leçon en cours : Le premier programme/ }),
    ).toBeVisible()

    // Les révisions du jour, depuis le chemin : la leçon validée a ouvert sa notion à la révision (ADR 0059).
    await page.getByRole('link', { name: /^Révisions du jour/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Révisions du jour' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Tes sujets' }).getByRole('listitem')).toHaveCount(
      1,
    )
    await page.getByRole('link', { name: 'Commencer', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Réviser : Go' })).toBeVisible()
    // Qui apprend relit la leçon de la notion avant sa première carte (ADR 0032) : celle qu'il vient de valider.
    await page.getByRole('button', { name: 'Passer à la carte' }).click()
    await expect(page.locator('article header')).toContainText('Go ·')
    await answerCard(page)
    // Une seule notion ouverte, donc une seule carte aujourd'hui (ADR 0031) : juste, la session se termine d'elle-même
    // sur son bilan ; fausse, la carte revient, et il termine.
    const summary = page.getByRole('region', { name: 'Bilan de la session' })
    const nextCard = page
      .locator('article')
      .first()
      .getByRole('button', { name: /^(Valider|Passer à la carte)$/ })
    await expect(summary.or(nextCard)).toBeVisible()
    if (await nextCard.isVisible()) {
      await page.getByRole('button', { name: 'Terminer la session' }).click()
    }
    await expect(summary).toContainText(/1 carte révisée, dont \d réussie\./)

    // L'accueil a suivi : la leçon suivante, et de là les deux autres portes.
    await door('Accueil').click()
    await expect(
      page.getByRole('heading', { level: 1, name: /^(Salut|Bienvenue) Nina$/ }),
    ).toBeVisible()
    await expect(page.getByText('Prochaine leçon : Le premier programme.')).toBeVisible()

    // « S'entraîner » : la révision intensive, sur le sujet suivi et sur un second qu'il ne suit pas (ADR 0078).
    await page.getByRole('link', { name: /^S’entraîner Des questions sans fin/ }).click()
    await expect(door('S’entraîner')).toHaveAttribute('aria-current', 'page')
    await page.getByRole('link', { name: /^Révision intensive/ }).click()
    await chooseDrillSubject(page, 'Go')
    await chooseDrillSubject(page, 'Java')
    const formulateFirst = page.getByRole('switch', { name: 'Formuler d’abord' })
    if ((await formulateFirst.getAttribute('aria-checked')) === 'true') await formulateFirst.click()
    await page.getByRole('button', { name: 'Lancer' }).click()
    for (const number of [1, 2]) {
      await expect(
        page.getByRole('heading', { level: 1, name: `Question ${number}` }),
      ).toBeVisible()
      await answerDrillQuestion(page)
      if (number === 1) await page.getByRole('button', { name: 'Question suivante' }).click()
    }
    await page.getByRole('button', { name: 'Terminer et voir le bilan' }).click()
    await expect(
      page.getByRole('img', { name: /^\d réponses? justes? sur 2, soit \d+ %$/ }),
    ).toBeVisible()
    // Ni la leçon ni cet entraînement n'ont touché à la répétition espacée : l'écran le dit.
    await expect(
      page.getByText('Cet entraînement ne change pas tes révisions du jour.'),
    ).toBeVisible()
    await page.getByRole('link', { name: 'Finir' }).click()
    await expect(page).toHaveURL(/\/practice$/)

    // « Jouer » : il crée une partie à code, qu'un ami rejoint depuis un autre navigateur, sans compte (ADR 0082).
    await door('Jouer').click()
    await page.getByRole('link', { name: 'Créer une partie' }).click()
    await chooseOnlyGo(page)
    await page.getByRole('button', { name: 'Créer la partie' }).click()
    const waitingRoom = page.getByRole('region', { name: 'Le code de la partie' })
    const code = await shownGameCode(page)

    const friend = await (await browser.newContext()).newPage()
    await friend.goto('/play/join')
    await friend.getByLabel('Le code à six chiffres').fill(code)
    await expect(
      friend.getByText(`Partie de ${newcomer.displayName} · Go · 1 joueur`),
    ).toBeVisible()
    await friend.getByLabel('Ton pseudo').fill('Sam')
    await friend.getByRole('button', { name: 'Rejoindre' }).click()
    await expect(friend.getByText('En attente du lancement par l’hôte.')).toBeVisible()

    await expect(waitingRoom.getByText('2 joueurs sont là')).toBeVisible()
    await page.getByRole('button', { name: 'Lancer la partie' }).click()
    await playToFinalStandings([page, friend])

    // Le classement réunit les deux, et se partage.
    await expect(page.getByRole('list', { name: 'Podium' })).toContainText('Sam')
    await expect(friend.getByRole('list', { name: 'Podium' })).toContainText(newcomer.displayName)
    await expect(page.getByRole('button', { name: 'Partager le classement' })).toBeVisible()
    await expect(door('Jouer')).toHaveAttribute('aria-current', 'page')
  })
})
