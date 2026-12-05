import { expect, type Page } from '@playwright/test'

/** Comptes du royaume de test (infra/keycloak/recallio-realm.json). */
export const USERS = {
  alice: { username: 'alice', password: 'alice', displayName: 'Alice Martin' },
  bob: { username: 'bob', password: 'bob', displayName: 'Bob Durand' },
  /** Réservée au parcours du premier login : elle ne suit encore aucun sujet sur une pile neuve. */
  carol: { username: 'carol', password: 'carol', displayName: 'Carol Petit' },
  /** Réservé au parcours de suppression du compte : il n'existe plus ensuite, ni ici ni chez Keycloak. */
  dave: { username: 'dave', password: 'dave', displayName: 'Dave Leroy' },
  /** Réservée au parcours du carnet d'erreurs : ses cartes ratées ne reviennent dans la file de personne d'autre. */
  erin: { username: 'erin', password: 'erin', displayName: 'Erin Morel' },
} as const

export type TestUser = { username: string; password: string; displayName: string }

/**
 * Se connecte comme un vrai utilisateur : bouton « Se connecter », formulaire Keycloak, retour dans la PWA
 * (Authorization Code + PKCE). Les jetons étant en sessionStorage, chaque test démarre déconnecté.
 */
export async function signIn(page: Page, user: TestUser, startPath = '/') {
  await page.goto(startPath)
  await page.getByRole('button', { name: 'Se connecter' }).first().click()

  await page.locator('#username').fill(user.username)
  await page.locator('#password').fill(user.password)
  await page.locator('#kc-login').click()

  await expect(page.getByRole('link', { name: user.displayName })).toBeVisible()
}

/**
 * Un compte qui n'existe pas encore : le royaume de test laisse s'inscrire, comme celui de production. Son nom
 * d'utilisateur change à chaque appel, pour qu'un parcours rejoué sans nettoyer la pile retrouve un nouveau venu.
 */
export function newAccount(firstName: string, lastName: string): TestUser & { email: string } {
  const username = `${firstName.toLowerCase()}-${Date.now()}`
  return {
    username,
    password: `${username}-secret`,
    displayName: `${firstName} ${lastName}`,
    email: `${username}@example.com`,
  }
}

/**
 * Crée son compte depuis la page de connexion de Keycloak, déjà ouverte : « Créer un compte », le formulaire, puis le
 * retour dans la PWA, connecté.
 */
export async function register(page: Page, account: ReturnType<typeof newAccount>) {
  await page.getByRole('link', { name: 'Créer un compte' }).click()
  const [firstName, lastName] = account.displayName.split(' ')
  await page.locator('#username').fill(account.username)
  await page.locator('#password').fill(account.password)
  await page.locator('#password-confirm').fill(account.password)
  await page.locator('#email').fill(account.email)
  await page.locator('#firstName').fill(firstName)
  await page.locator('#lastName').fill(lastName)
  await page.locator('#kc-register-form input[type="submit"]').click()

  await expect(page.getByRole('link', { name: account.displayName })).toBeVisible()
}

/**
 * Arrive sur une page réservée aux comptes sans en avoir : « Se connecter », puis un compte tout neuf, et le retour sur
 * la page demandée.
 */
export async function signUp(
  page: Page,
  account: ReturnType<typeof newAccount>,
  startPath: string,
) {
  await page.goto(startPath)
  await page.getByRole('button', { name: 'Se connecter' }).first().click()
  await register(page, account)
}

/**
 * Nom accessible de la case d'un sujet : son titre en tête du libellé, suivi ou non du nombre de cartes. Une simple
 * chaîne ne suffit pas, Playwright la cherche partout sans tenir compte de la casse (« Go » dans « Algorithmes »).
 */
export function subjectCheckbox(title: string): RegExp {
  return new RegExp(`^${title}(?![\\p{L}])`, 'u')
}

/**
 * Suit au moins ces sujets, depuis la section « Sujets » du profil : fonctionne que l'utilisateur ait déjà choisi ses sujets ou non, ce qui
 * rend les parcours indépendants de leur ordre d'exécution.
 */
export async function followSubjects(page: Page, titles: string[]) {
  await page.goto('/profile/subjects')
  const form = page.getByRole('form', { name: 'Mes sujets' })
  for (const title of titles) {
    await form.getByRole('checkbox', { name: subjectCheckbox(title) }).check()
  }
  await form.getByRole('button', { name: 'Enregistrer mes sujets' }).click()
  await expect(form.getByText('Sujets enregistrés.')).toBeVisible()
}
