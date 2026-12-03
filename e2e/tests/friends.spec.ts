import { signIn, USERS, type TestUser } from './support/auth'
import { seriousViolations } from './support/axe'
import { expect, test, type Page } from './support/test'

/** Un lien d'invitation (ADR 0081) : le jeton, 24 octets en base64url, est dans le fragment de l'adresse. */
const INVITATION_LINK = /\/friends\/invite#([A-Za-z0-9_-]{32})$/
/** Un jeton qui a la forme d'un jeton, mais qu'aucun compte n'a créé. */
const UNKNOWN_TOKEN = 'Z'.repeat(32)

/** Attend que l'écran « Amis » ait lu ses amis, sa ligue et ses quêtes. */
async function friendsLoaded(page: Page) {
  await expect(page.getByRole('heading', { level: 1, name: 'Amis' })).toBeVisible()
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0)
  await expect(
    page
      .getByRole('heading', { level: 2, name: 'À deux, on tient mieux' })
      .or(page.getByRole('region', { name: 'Tes amis' })),
  ).toBeVisible()
}

/** Retire tous les amis du compte : une pile déjà utilisée peut en garder d'un passage interrompu. */
async function removeEveryFriend(page: Page) {
  const remove = page.getByRole('button', { name: /^Retirer / })
  while ((await remove.count()) > 0) {
    const before = await remove.count()
    await remove.first().click()
    await page.getByRole('button', { name: 'Oui, retirer' }).click()
    await expect(remove).toHaveCount(before - 1)
  }
}

/** Le formulaire de Keycloak, pour qui arrive sur une page qui demande de se connecter. */
async function fillSignIn(page: Page, user: TestUser) {
  await page.locator('#username').fill(user.username)
  await page.locator('#password').fill(user.password)
  await page.locator('#kc-login').click()
}

/**
 * Les amis (ADR 0081). Alice invite, Bob ouvre son lien sans être connecté. À la fin, Alice retire Bob : le parcours se
 * rejoue sur une pile déjà utilisée. Il remplace le lien d'invitation d'Alice, et coûte à Erin un lien raté sur les dix
 * d'une heure.
 */
test.describe('Les amis (ADR 0081)', () => {
  test('two accounts become friends by a link, meet in the league and share a quest', async ({
    page,
    browser,
  }) => {
    // Alice crée son lien, depuis l'écran « Amis ».
    await signIn(page, USERS.alice, '/friends')
    await friendsLoaded(page)
    await removeEveryFriend(page)
    const empty = page.getByRole('heading', { level: 2, name: 'À deux, on tient mieux' })
    await expect(empty).toBeVisible()
    expect(await seriousViolations(page)).toEqual([])
    await page.getByRole('button', { name: 'Inviter un ami' }).click()
    const panel = page.getByRole('region', { name: 'Inviter un ami' })
    // Un lien d'un passage précédent marche peut-être encore : l'écran prévient avant de le remplacer.
    const replace = panel.getByRole('button', { name: 'Remplacer mon lien' })
    const field = panel.getByRole('textbox', { name: 'Ton lien d’invitation' })
    await expect(replace.or(field)).toBeVisible()
    if (await replace.isVisible()) {
      await expect(panel).toContainText('en créer un nouveau arrête l’ancien')
      await replace.click()
    }
    const link = await field.inputValue()
    const token = INVITATION_LINK.exec(link)?.[1] ?? ''
    expect(token, link).not.toBe('')
    await expect(panel).toContainText(/Il marche jusqu’au \d+ \S+ \d{4}/)
    expect(await seriousViolations(page)).toEqual([])

    // Bob reçoit le lien par message. Il n'est pas connecté : la page le lui demande, et garde son invitation.
    const context = await browser.newContext()
    const member = await context.newPage()
    const sent: string[] = []
    member.on('request', (request) => sent.push(request.url().split('#')[0]))
    await member.goto(link)
    await expect(
      member.getByRole('heading', { level: 1, name: 'Quelqu’un t’invite sur Recallio' }),
    ).toBeVisible()
    // Le jeton a quitté la barre d'adresse.
    await expect(member).toHaveURL(/\/friends\/invite$/)
    expect(await seriousViolations(member)).toEqual([])
    await member.getByRole('button', { name: 'Se connecter ou créer un compte' }).click()
    await fillSignIn(member, USERS.bob)

    // De retour de la connexion, le même lien : le serveur dit qui invite, sans rien accepter.
    await expect(member.getByRole('heading', { level: 1, name: /^.+ t’invite$/ })).toBeVisible()
    await expect(member).toHaveURL(/\/friends\/invite$/)
    // Le jeton mis de côté pendant la connexion n'est plus sur l'appareil.
    const stored = await member.evaluate(() =>
      JSON.stringify({ ...sessionStorage, ...localStorage }),
    )
    expect(stored).not.toContain(token)
    expect(await seriousViolations(member)).toEqual([])
    await member.getByRole('button', { name: 'Accepter' }).click()
    await expect(
      member.getByRole('heading', { level: 1, name: /et toi êtes amis !$/ }),
    ).toBeVisible()
    expect(await seriousViolations(member)).toEqual([])

    // Le jeton est un secret : aucune adresse demandée ne l'a porté.
    expect(sent.join('\n')).not.toContain(token)

    // Les deux se voient dans la ligue de la semaine.
    await member.getByRole('link', { name: 'Voir mes amis' }).click()
    await friendsLoaded(member)
    const memberLeague = member.getByRole('region', { name: 'Ligue de la semaine' })
    await expect(memberLeague.getByRole('listitem')).toHaveCount(2)
    await expect(memberLeague).toContainText('Toi')
    await expect(memberLeague).toContainText(/\d jours? tenus? sur 7/)
    await expect(
      member.getByText(
        'Seuls tes amis te voient ici. Ton profil reste privé tant que tu ne l’ouvres pas.',
      ),
    ).toBeVisible()
    expect(await seriousViolations(member)).toEqual([])
    await page.reload()
    await friendsLoaded(page)
    await expect(
      page.getByRole('region', { name: 'Ligue de la semaine' }).getByRole('listitem'),
    ).toHaveCount(2)
    await expect(
      page.getByRole('region', { name: /^(\d+ jours? avec|Une série à lancer avec) / }),
    ).toBeVisible()

    // Bob propose une quête à deux ; Alice l'accepte.
    const memberQuest = member.getByRole('region', { name: 'Quête à deux' })
    await memberQuest.getByRole('button', { name: /^Proposer à / }).click()
    await expect(memberQuest).toContainText(/En attente de la réponse de /)
    expect(await seriousViolations(member)).toEqual([])
    await page.reload()
    await friendsLoaded(page)
    const quest = page.getByRole('region', { name: 'Quête à deux' })
    await expect(quest).toContainText('Une proposition pour toi')
    expect(await seriousViolations(page)).toEqual([])
    await quest.getByRole('button', { name: /^Accepter la quête de / }).click()
    await expect(quest).toContainText(/Toi : \d+ · /)
    await expect(quest).not.toContainText('Une proposition pour toi')
    expect(await seriousViolations(page)).toEqual([])
    await context.close()

    // Alice retire Bob, après une confirmation qui dit que la quête part avec lui.
    await page.getByRole('button', { name: /^Retirer / }).click()
    await expect(page.getByRole('group', { name: /de tes amis \?/ })).toContainText(
      'votre quête à deux en cours part avec elle',
    )
    expect(await seriousViolations(page)).toEqual([])
    await page.getByRole('button', { name: 'Oui, retirer' }).click()
    await expect(empty).toBeVisible()
  })

  test('says that an unknown link no longer works, without saying why', async ({ page }) => {
    await signIn(page, USERS.erin, '/profile')
    await page.getByRole('link', { name: 'Voir mes amis' }).click()
    await friendsLoaded(page)

    await page.goto(`/friends/invite#${UNKNOWN_TOKEN}`)

    await expect(page.getByRole('alert')).toContainText('Ce lien ne marche plus.')
    await expect(page).toHaveURL(/\/friends\/invite$/)
    expect(await seriousViolations(page)).toEqual([])
  })

  test('opens the friends from the side menu of a desktop', async ({ page }) => {
    await signIn(page, USERS.erin, '/')
    await page.getByRole('link', { name: 'Amis', exact: true }).click()

    await expect(page).toHaveURL(/\/friends$/)
    await friendsLoaded(page)
  })
})
