import { signIn, USERS } from './support/auth'
import { seriousViolations } from './support/axe'
import { expect, test } from './support/test'

/** La forme d'un code d'accès (ADR 0079) : cinq groupes de cinq, sans 0, O, 1 ni I. */
const ACCESS_CODE = /^(?:[2-9A-HJ-NP-Z]{5}-){4}[2-9A-HJ-NP-Z]{5}$/
/** Un code qui a la forme d'un code, mais qu'aucun lot n'a créé : il a une chance sur 2 puissance 125 d'exister. */
const UNKNOWN_CODE = 'ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ'
const PLUS_DAYS = 30

/**
 * « Plus » et les codes d'accès (ADR 0079). Erin reçoit Plus : ni Bob, dont la révision intensive compte les questions
 * gratuites, ni Carol, réservée au premier login. Sur une pile déjà utilisée, Erin a déjà Plus : le code le prolonge,
 * et le parcours passe encore. Chaque passage lui coûte un essai raté, sur les dix d'une heure.
 */
test.describe('Recallio Plus et les codes d’accès (ADR 0079)', () => {
  test('an admin creates a batch of one code, a user redeems it and sees Plus active', async ({
    page,
    browser,
  }) => {
    // L'admin crée un lot d'un code, depuis son profil.
    await signIn(page, USERS.alice, '/profile')
    await page.getByRole('link', { name: 'Codes d’accès' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Codes d’accès' })).toBeVisible()
    const label = `Parcours ${Date.now()}`
    const form = page.getByRole('form', { name: 'Créer un lot' })
    await form.getByRole('textbox', { name: 'Libellé' }).fill(label)
    await form.getByRole('spinbutton', { name: /^Nombre de codes/ }).fill('1')
    await form.getByRole('spinbutton', { name: /^Jours de Plus par code/ }).fill(String(PLUS_DAYS))
    await form.getByRole('button', { name: 'Créer le lot' }).click()

    // Le code, lisible cette seule fois, avec l'avertissement.
    const created = page.getByRole('region', { name: `1 code créé pour « ${label} »` })
    await expect(created).toContainText('ils ne seront plus jamais affichés')
    const code = (await created.getByRole('listitem').innerText()).trim()
    expect(code).toMatch(ACCESS_CODE)
    expect(await seriousViolations(page)).toEqual([])
    await expect(page.getByRole('link', { name: label })).toBeVisible()

    // Un autre compte, dans un autre navigateur : il n'a que le code, reçu par message.
    const context = await browser.newContext()
    const member = await context.newPage()
    const sent: string[] = []
    member.on('request', (request) => sent.push(request.url()))
    await signIn(member, USERS.erin, '/plus')
    await expect(
      member.getByRole('heading', { level: 1, name: 'Prépare ton entretien à fond' }),
    ).toBeVisible()
    await expect(member.getByRole('region', { name: 'Ce que Plus apporte' })).toContainText(
      'Révision intensive illimitée',
    )
    await expect(member.locator('main [aria-busy="true"]')).toHaveCount(0)
    expect(await seriousViolations(member)).toEqual([])
    await member.getByRole('link', { name: /^(J’ai un code|Ajouter un code)$/ }).click()

    // Un code inconnu ne dit pas pourquoi il ne marche pas.
    await expect(member.getByRole('heading', { level: 1, name: 'J’ai un code' })).toBeVisible()
    const field = member.getByRole('textbox', { name: 'Ton code' })
    await field.fill(UNKNOWN_CODE)
    await member.getByRole('button', { name: 'Vérifier le code' }).click()
    await expect(member.getByRole('alert')).toContainText('Ce code ne marche pas.')
    expect(await seriousViolations(member)).toEqual([])

    // Le bon code, en minuscules et sans tirets : l'écran dit ce qu'il donne avant de l'utiliser.
    await field.fill(code.replaceAll('-', '').toLowerCase())
    await expect(field).toHaveValue(code)
    await member.getByRole('button', { name: 'Vérifier le code' }).click()
    await expect(
      member.getByRole('heading', { level: 2, name: `${PLUS_DAYS} jours de Plus offerts` }),
    ).toBeVisible()
    expect(await seriousViolations(member)).toEqual([])
    await member.getByRole('button', { name: `Activer mes ${PLUS_DAYS} jours` }).click()

    // La confirmation, puis l'écran « Plus », qui montre le droit actif.
    await expect(member.getByRole('heading', { level: 1, name: 'Plus est activé' })).toBeVisible()
    await expect(member.getByText(/^Ton Plus est actif jusqu’au \d+ \S+ \d{4}/)).toBeVisible()
    await member.getByRole('link', { name: 'Voir mon Plus' }).click()
    const status = member.getByRole('region', { name: 'Plus est actif' })
    await expect(status).toContainText(/Jusqu’au \d+ \S+ \d{4}/)
    await expect(status).toContainText(/Il te reste \d+ jours?\./)
    expect(await seriousViolations(member)).toEqual([])

    // La révision intensive n'a plus de limite du jour, et le profil dit que Plus est actif.
    await member.goto('/practice/drill')
    await expect(member.getByRole('button', { name: 'Lancer' })).toBeVisible()
    await expect(member.getByText(/gratuites? restantes?/)).toHaveCount(0)
    await member.goto('/profile')
    await expect(member.getByText(/^Actif jusqu’au \d+ \S+ \d{4}$/)).toBeVisible()

    // Un code est un secret : aucune adresse ne l'a porté.
    expect(sent.join('\n')).not.toContain(code)
    expect(sent.join('\n')).not.toContain(code.replaceAll('-', ''))
    await context.close()

    // L'admin retrouve son lot : un code utilisé sur un, reconnu à ses quatre derniers caractères.
    await page.getByRole('link', { name: label }).click()
    await expect(page.getByRole('heading', { level: 1, name: label })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Codes' }).getByRole('listitem')).toContainText([
      code.slice(-4),
    ])
    await expect(page.getByRole('region', { name: 'Codes' })).toContainText('1 utilisation sur 1')
    await expect(page.getByRole('main')).not.toContainText(code)
    expect(await seriousViolations(page)).toEqual([])

    // Révoquer demande une confirmation.
    await page.getByRole('button', { name: 'Révoquer le lot' }).click()
    await page.getByRole('button', { name: 'Oui, révoquer' }).click()
    await expect(page.getByRole('status')).toContainText('ses codes ne marchent plus')
  })

  test('refuses the batches to a user who is not an admin', async ({ page }) => {
    await signIn(page, USERS.bob, '/profile')
    await expect(page.getByRole('link', { name: 'Codes d’accès' })).toHaveCount(0)
    await page.goto('/admin/access-codes')

    await expect(page.getByText('Cette page est réservée aux administrateurs.')).toBeVisible()
    await expect(page.getByRole('form', { name: 'Créer un lot' })).toHaveCount(0)
  })

  test('offers Plus from the side menu of a desktop, to an account that has not got it', async ({
    page,
  }) => {
    await signIn(page, USERS.bob, '/practice')
    await page
      .getByRole('complementary', { name: 'Recallio Plus' })
      .getByRole('link', { name: 'Découvrir Plus' })
      .click()

    await expect(page).toHaveURL(/\/plus$/)
    await expect(page.getByRole('link', { name: 'J’ai un code' })).toBeVisible()
  })
})
