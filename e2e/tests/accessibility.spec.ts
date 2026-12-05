import { expect, test, type Page } from './support/test'
import { followSubjects, signIn, USERS } from './support/auth'
import { seriousViolations } from './support/axe'
import {
  ADMIN_PAGES,
  declaredRoutes,
  EXCLUDED_ROUTES,
  matchesRoute,
  MEMBER_PAGES,
  VISITOR_PAGES,
} from './support/pages'

/** La largeur d'un écran de 1280 px zoomé à 400 % : une page doit encore s'y lire sans défiler de côté (WCAG 1.4.10). */
const REFLOW_WIDTH = 320

/** Attend que la page soit affichée : son titre est là, et plus rien ne charge. */
async function settled(page: Page) {
  await expect(page.locator('main h1').first()).toBeVisible()
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0)
}

/**
 * Ce qu'une page doit à sa structure, en plus de ce qu'axe mesure : un seul titre de niveau 1 (WCAG 1.3.1, 2.4.6), et
 * un onglet qui porte ce titre (WCAG 2.4.2). Une page sans `h1` laisserait l'onglet à « Recallio ».
 */
async function expectStructure(page: Page, path: string) {
  await expect(page.locator('h1'), `un seul h1 sur ${path}`).toHaveCount(1)
  await expect(page, `le titre de l'onglet de ${path}`).toHaveTitle(/.+ · Recallio$/)
}

/** Ce qui dépasse de l'écran, en pixels : zéro quand la page ne défile que de haut en bas. */
function sidewaysOverflow(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
}

/** Répond à la carte affichée sans chercher la bonne réponse, pour en voir la correction. */
async function answerBlindly(page: Page) {
  const card = page.locator('main form').first()
  const choice = card.getByRole('radio').or(card.getByRole('checkbox')).first()
  await expect(choice.or(card.getByRole('textbox').first())).toBeVisible()
  if (await choice.isVisible()) {
    await choice.check()
  } else {
    for (const blank of await card.getByRole('textbox').all()) await blank.fill('x')
  }
  await card.getByRole('button', { name: 'Vérifier' }).click()
  await expect(card.getByText(/^(Juste !|Pas tout à fait\.)$/)).toBeVisible()
}

test.describe('Accessibilité : les pages contrôlées', () => {
  // Le garde-fou : une route ajoutée à routes.tsx doit entrer dans une des listes, ou dans les exclusions, avec sa
  // raison. Sans lui, une page nouvelle échapperait aux contrôles sans que personne ne l'ait décidé.
  test('every route of the application is checked, or excluded on purpose', () => {
    const pages = [...VISITOR_PAGES, ...MEMBER_PAGES, ...ADMIN_PAGES]
    const routes = declaredRoutes()
    // Si la lecture de routes.tsx ne trouvait plus rien, le garde-fou passerait à tort.
    expect(routes.length).toBeGreaterThan(40)

    const unchecked = routes.filter((route) => {
      if (route in EXCLUDED_ROUTES) return false
      // La route « * » attrape tout : c'est une adresse inconnue qui la contrôle.
      if (route === '*') return !VISITOR_PAGES.includes('/une-adresse-qui-n-existe-pas')
      return !pages.some((page) => matchesRoute(route, page))
    })
    expect(unchecked, 'routes sans page contrôlée ni exclusion').toEqual([])

    // Une exclusion qui ne désigne plus aucune route est à retirer : elle cacherait la prochaine.
    const stale = Object.keys(EXCLUDED_ROUTES).filter((route) => !routes.includes(route))
    expect(stale, 'exclusions sans route').toEqual([])
  })
})

// Chaque thème a ses couleurs (ADR 0058) : axe remesure chaque contraste dans l'un et dans l'autre.
for (const scheme of ['light', 'dark'] as const) {
  test.describe(`Accessibilité, thème ${scheme === 'light' ? 'clair' : 'sombre'}`, () => {
    test.use({ colorScheme: scheme })

    test('the pages of a visitor have no serious violation', async ({ page }) => {
      test.slow()
      for (const path of VISITOR_PAGES) {
        await page.goto(path)
        await settled(page)
        await expect(page.locator('html')).toHaveAttribute('data-theme', scheme)
        await expectStructure(page, path)
        expect(await seriousViolations(page), path).toEqual([])
      }
      // Une carte corrigée : le verdict, ses icônes et ses couleurs.
      await page.goto('/try/go')
      await answerBlindly(page)
      expect(await seriousViolations(page), 'une carte corrigée').toEqual([])
    })

    test('the pages of a signed-in user have no serious violation', async ({ page }) => {
      test.slow()
      await signIn(page, USERS.bob, '/profile')
      await followSubjects(page, ['Java'])
      for (const path of MEMBER_PAGES) {
        await page.goto(path)
        await settled(page)
        await expectStructure(page, path)
        expect(await seriousViolations(page), path).toEqual([])
      }
      // Une carte de révision, avant d'y répondre.
      await page.goto('/review?subject=java')
      await page.getByRole('button', { name: 'Commencer' }).click()
      await expect(page.locator('article').first()).toBeVisible()
      expect(await seriousViolations(page), 'une carte').toEqual([])
    })

    test('the pages of an admin have no serious violation', async ({ page }) => {
      await signIn(page, USERS.alice, '/profile')
      for (const path of ADMIN_PAGES) {
        await page.goto(path)
        await settled(page)
        await expectStructure(page, path)
        expect(await seriousViolations(page), path).toEqual([])
      }
    })
  })
}

test.describe('Accessibilité', () => {
  // Reflow (WCAG 1.4.10) : une page ne défile que de haut en bas, sur un téléphone comme sur un écran zoomé à 400 %.
  test('no page of a visitor scrolls sideways at 320 px wide @mobile', async ({ page }) => {
    test.slow()
    await page.setViewportSize({ width: REFLOW_WIDTH, height: 640 })
    for (const path of VISITOR_PAGES) {
      await page.goto(path)
      await settled(page)
      expect(await sidewaysOverflow(page), path).toBe(0)
    }
    // Une carte corrigée : le panneau du verdict, collé en bas de l'écran.
    await page.goto('/try/go')
    await answerBlindly(page)
    expect(await sidewaysOverflow(page), 'une carte corrigée').toBe(0)
  })

  test('no page of a signed-in user scrolls sideways at 320 px wide', async ({ page }) => {
    test.slow()
    await signIn(page, USERS.bob, '/profile')
    await followSubjects(page, ['Java'])
    await page.setViewportSize({ width: REFLOW_WIDTH, height: 640 })
    for (const path of MEMBER_PAGES) {
      await page.goto(path)
      await settled(page)
      expect(await sidewaysOverflow(page), path).toBe(0)
    }
  })

  test('no page of an admin scrolls sideways at 320 px wide', async ({ page }) => {
    await signIn(page, USERS.alice, '/profile')
    await page.setViewportSize({ width: REFLOW_WIDTH, height: 640 })
    for (const path of ADMIN_PAGES) {
      await page.goto(path)
      await settled(page)
      expect(await sidewaysOverflow(page), path).toBe(0)
    }
  })

  // Sauter la navigation (WCAG 2.4.1) : le premier arrêt du clavier mène au contenu.
  test('the first stop of the keyboard skips the navigation', async ({ page }) => {
    await page.goto('/learn')
    await settled(page)

    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Aller au contenu' })
    await expect(skip).toBeFocused()
    await expect(skip).toBeVisible()
    await page.keyboard.press('Enter')

    await expect(page.locator('main')).toBeFocused()
  })

  // Un titre par page (WCAG 2.4.2) : l'onglet dit où l'on est, et un lecteur d'écran l'annonce.
  test('names the tab after the page', async ({ page }) => {
    await page.goto('/learn')
    await expect(page).toHaveTitle('Tes sujets, pas à pas · Recallio')

    // La page des Tours n'a plus son onglet (ADR 0077) : on l'atteint depuis la porte « Apprendre ».
    await page.getByRole('link', { name: 'Tous les Tours, langage par langage' }).click()
    await expect(page).toHaveTitle('Le Tour · Recallio')
  })

  // L'ordre du focus sur un écran de jeu (WCAG 2.1.1, 2.4.3, 2.4.7) : la question, ses réponses, « Vérifier », puis le
  // verdict, dont le bouton reçoit le focus, et la question suivante. L'essai se joue sans compte et n'enregistre rien.
  test('plays a question with the keyboard alone, the focus always in sight', async ({ page }) => {
    await page.goto('/try/go')
    const form = page.locator('main form')
    const answer = form
      .getByRole('radio')
      .or(form.getByRole('checkbox'))
      .or(form.getByRole('textbox'))
    await expect(answer.first()).toBeVisible()
    const counter = page.getByText(/^Question \d+ sur \d+$/)
    await expect(counter).toHaveText(/^Question 1 sur/)

    /** Le focus est-il sur un élément de la carte, avec un contour visible ? */
    const focusInSight = () =>
      page.evaluate(() => {
        const focused = document.activeElement
        if (!focused || !focused.closest('main form')) return false
        // Une case d'un choix est dessinée par son libellé : c'est lui qui porte le contour.
        const drawn = focused.closest('label') ?? focused
        return [focused, drawn].some((element) => {
          const style = getComputedStyle(element)
          return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0
        })
      })

    // De la croix jusqu'à la première réponse : quelques arrêts, pas un piège.
    const firstAnswer = answer.first()
    for (
      let stop = 0;
      stop < 12 && !(await firstAnswer.evaluate((el) => el === document.activeElement));
      stop++
    ) {
      await page.keyboard.press('Tab')
    }
    await expect(firstAnswer).toBeFocused()
    expect(await focusInSight(), 'le focus de la première réponse se voit').toBe(true)

    // Répondre : Espace coche un choix ; un code à trous se remplit, un trou après l'autre.
    const blanks = await form.getByRole('textbox').count()
    if (blanks > 0) {
      for (let blank = 0; blank < blanks; blank++) {
        if (blank > 0) await page.keyboard.press('Tab')
        await page.keyboard.type('x')
      }
    } else {
      await page.keyboard.press('Space')
    }

    // « Vérifier » est l'arrêt suivant, après les autres réponses s'il y en a.
    const verify = form.getByRole('button', { name: 'Vérifier' })
    for (
      let stop = 0;
      stop < 10 && !(await verify.evaluate((el) => el === document.activeElement));
      stop++
    ) {
      await page.keyboard.press('Tab')
    }
    await expect(verify).toBeFocused()
    expect(await focusInSight(), 'le focus de « Vérifier » se voit').toBe(true)
    await page.keyboard.press('Enter')

    // Le verdict arrive : le focus passe sur le bouton qui mène à la suite, sans qu'on ait à le chercher.
    await expect(form.getByText(/^(Juste !|Pas tout à fait\.)$/)).toBeVisible()
    const next = form.getByRole('button', { name: 'Question suivante' })
    await expect(next).toBeFocused()
    expect(await focusInSight(), 'le focus de « Question suivante » se voit').toBe(true)

    await page.keyboard.press('Enter')
    await expect(counter).toHaveText(/^Question 2 sur/)
  })
})
