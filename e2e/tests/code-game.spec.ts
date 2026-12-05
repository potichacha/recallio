import { expect, test } from './support/test'
import { signIn, USERS } from './support/auth'
import { chooseOnlyGo, GAME_TIMEOUT_MS, playToFinalStandings } from './support/codeGame'

test.describe('Parties à code (ADR 0080, 0082)', () => {
  test('alice creates a game, bob joins with its six digits, they play to the final standings', async ({
    browser,
  }) => {
    test.setTimeout(GAME_TIMEOUT_MS)
    const alice = await (await browser.newContext()).newPage()
    const bob = await (await browser.newContext()).newPage()

    // Alice crée la partie depuis la porte « Jouer », sur un seul sujet.
    await signIn(alice, USERS.alice, '/play')
    await alice.getByRole('link', { name: 'Créer une partie' }).click()
    await chooseOnlyGo(alice)
    await alice.getByRole('button', { name: 'Créer la partie' }).click()
    const waitingRoom = alice.getByRole('region', { name: 'Le code de la partie' })
    const shownCode = await waitingRoom.getByText(/^\d{3}\s\d{3}$/).innerText()
    const code = shownCode.replace(/\D/g, '')
    expect(code).toHaveLength(6)
    await expect(waitingRoom.getByText('1 joueur est là')).toBeVisible()

    // Bob n'est pas connecté : la page s'ouvre à un visiteur (ADR 0082), et « Se connecter » le ramène à la saisie.
    await signIn(bob, USERS.bob, '/play/join')
    // La saisie tolère les espaces : le code est tapé comme il se lit.
    await bob.getByLabel('Le code à six chiffres').fill(shownCode)
    await expect(
      bob.getByText(`Partie de ${USERS.alice.displayName} · Go · 1 joueur`),
    ).toBeVisible()
    await bob.getByRole('button', { name: 'Rejoindre' }).click()
    await expect(bob.getByText('En attente du lancement par l’hôte.')).toBeVisible()

    // Alice voit Bob arriver sans recharger la page, puis lance la partie : le code ne vaut plus.
    await expect(waitingRoom.getByText('2 joueurs sont là')).toBeVisible()
    await expect(waitingRoom).toContainText(USERS.bob.displayName)
    await alice.getByRole('button', { name: 'Lancer la partie' }).click()
    await expect(alice.getByText(shownCode)).toHaveCount(0)

    // Le classement final réunit les deux joueurs : chacun y lit sa place.
    await playToFinalStandings([alice, bob])
    await expect(alice.getByRole('list', { name: 'Podium' })).toContainText(USERS.bob.displayName)
    await expect(alice.getByRole('button', { name: 'Partager le classement' })).toBeVisible()

    // Alice rejoue : une nouvelle salle, un nouveau code, et Bob y est déjà sans rien taper.
    await alice.getByRole('button', { name: 'Rejouer avec les mêmes joueurs' }).click()
    await expect(alice.getByRole('heading', { name: 'Ta partie' })).toBeVisible()
    await expect(bob.getByText('En attente du lancement par l’hôte.')).toBeVisible()
    const again = await alice
      .getByRole('region', { name: 'Le code de la partie' })
      .getByText(/^\d{3}\s\d{3}$/)
      .innerText()
    expect(again.replace(/\D/g, '')).toHaveLength(6)
    await expect(
      alice.getByRole('region', { name: 'Le code de la partie' }).getByText('2 joueurs sont là'),
    ).toBeVisible()
  })

  test('a visitor without an account joins with the code, plays as a guest, and reads the final standings', async ({
    browser,
  }) => {
    test.setTimeout(GAME_TIMEOUT_MS)
    const alice = await (await browser.newContext()).newPage()
    // Un autre contexte de navigateur, jamais connecté : ni jeton OIDC, ni stockage partagé avec l'hôte.
    const guest = await (await browser.newContext()).newPage()
    const guestName = 'Sam'
    // Le pseudo, puis la marque « invité » : ce que voit l'invité de sa ligne, et ce qu'en voit l'hôte.
    const ownLine = /Sam\s*\(toi\)\s*invité/
    const markedLine = /Sam\s*invité/

    await signIn(alice, USERS.alice, '/play/new')
    await chooseOnlyGo(alice)
    // Ouverte aux invités par défaut : l'hôte n'a rien à régler.
    await expect(alice.getByRole('switch', { name: 'Ouverte aux invités' })).toBeChecked()
    await alice.getByRole('button', { name: 'Créer la partie' }).click()
    const waitingRoom = alice.getByRole('region', { name: 'Le code de la partie' })
    const shownCode = await waitingRoom.getByText(/^\d{3}\s\d{3}$/).innerText()
    await expect(waitingRoom.getByText('Pas besoin de compte pour rejoindre')).toBeVisible()

    // Le lien partagé préremplit le code ; l'invité choisit un pseudo, sans jamais se connecter.
    await guest.goto(`/play/join?code=${shownCode.replace(/\D/g, '')}`)
    await expect(guest.getByText('Pas besoin de compte pour jouer')).toBeVisible()
    await expect(
      guest.getByText(`Partie de ${USERS.alice.displayName} · Go · 1 joueur`),
    ).toBeVisible()
    // Sans pseudo, rien ne part : l'écran le demande.
    await guest.getByRole('button', { name: 'Rejoindre' }).click()
    await expect(guest.getByRole('alert')).toContainText('Choisis un pseudo')
    await guest.getByLabel('Ton pseudo').fill(guestName)
    await guest.getByRole('button', { name: 'Vert' }).click()
    await guest.getByRole('button', { name: 'Rejoindre' }).click()

    // La salle d'attente d'un invité : sa ligne, marquée, et rien de ce que seul l'hôte peut faire.
    await expect(guest.getByText('En attente du lancement par l’hôte.')).toBeVisible()
    const guestPlayers = guest.getByRole('list', { name: 'Les joueurs présents' })
    await expect(guestPlayers).toContainText(ownLine)
    await expect(guest.getByRole('button', { name: 'Lancer la partie' })).toHaveCount(0)
    // Le jeton n'est ni dans l'adresse, ni dans le stockage qui survit à l'onglet.
    expect(new URL(guest.url()).search).toBe('')
    expect(await guest.evaluate(() => localStorage.getItem('recallio.guest-seats'))).toBeNull()
    expect(
      await guest.evaluate(() => sessionStorage.getItem('recallio.guest-seats')),
    ).not.toBeNull()

    // Un rechargement ne lui fait pas perdre sa place, et n'en prend pas une seconde.
    await guest.reload()
    await expect(guestPlayers).toContainText(ownLine)
    await expect(waitingRoom.getByText('2 joueurs sont là')).toBeVisible()
    await expect(waitingRoom).toContainText(markedLine)

    await alice.getByRole('button', { name: 'Lancer la partie' }).click()
    // Le classement final : l'invité y lit sa place, peut la partager, et se voit proposer un compte, sans promesse.
    await playToFinalStandings([alice, guest])
    await expect(alice.getByRole('list', { name: 'Podium' })).toContainText(markedLine)
    await expect(guest.getByRole('button', { name: 'Partager le classement' })).toBeVisible()
    await expect(
      guest.getByText('ton score de cette partie n’est rattaché à aucun compte'),
    ).toBeVisible()
    await expect(guest.getByRole('button', { name: 'Créer un compte' })).toBeVisible()
    await expect(guest.getByRole('button', { name: 'Rejouer avec les mêmes joueurs' })).toHaveCount(
      0,
    )
    // La partie finie, le jeton ne sert plus : l'onglet l'a oublié.
    await expect
      .poll(() => guest.evaluate(() => sessionStorage.getItem('recallio.guest-seats')))
      .toBeNull()

    // L'hôte rejoue : l'invité n'est pas repris, l'écran le lui dit et le renvoie à la saisie d'un code.
    await alice.getByRole('button', { name: 'Rejouer avec les mêmes joueurs' }).click()
    await expect(alice.getByRole('heading', { name: 'Ta partie' })).toBeVisible()
    await expect(
      alice.getByRole('region', { name: 'Le code de la partie' }).getByText('1 joueur est là'),
    ).toBeVisible()
    await expect(guest.getByText('L’hôte a relancé une partie.')).toBeVisible()
    await guest.getByRole('link', { name: 'Rejoindre avec un code' }).click()
    await expect(guest.getByRole('heading', { name: 'Rejoins la partie' })).toBeVisible()
  })

  test('a game kept to accounts answers a visitor like an unknown code', async ({ browser }) => {
    const alice = await (await browser.newContext()).newPage()
    const visitor = await (await browser.newContext()).newPage()

    await signIn(alice, USERS.alice, '/play/new')
    await chooseOnlyGo(alice)
    await alice.getByRole('switch', { name: 'Ouverte aux invités' }).click()
    await alice.getByRole('button', { name: 'Créer la partie' }).click()
    const waitingRoom = alice.getByRole('region', { name: 'Le code de la partie' })
    const shownCode = await waitingRoom.getByText(/^\d{3}\s\d{3}$/).innerText()
    await expect(
      waitingRoom.getByText('Il faut un compte pour rejoindre cette partie.'),
    ).toBeVisible()

    await visitor.goto('/play/join')
    await visitor.getByLabel('Le code à six chiffres').fill(shownCode)

    await expect(visitor.getByRole('alert')).toContainText(
      'Aucune partie n’attend avec ce code. Vérifie les six chiffres : elle a peut-être déjà commencé, ou elle est réservée aux comptes.',
    )
    await expect(visitor.getByRole('button', { name: 'Rejoindre' })).toBeDisabled()
    await expect(visitor.getByRole('button', { name: 'Me connecter' })).toBeVisible()
  })

  test('the address of a game asks a visitor to join with a code or to sign in', async ({
    page,
  }) => {
    await page.goto('/live/00000000-0000-7000-8000-000000000000')

    await expect(page.getByRole('heading', { name: 'Une partie se joue ici' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Rejoindre avec un code' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Me connecter' })).toBeVisible()
  })

  test('a wrong code says so, without telling whether a game ever had it', async ({ page }) => {
    await signIn(page, USERS.bob, '/play/join')

    await page.getByLabel('Le code à six chiffres').fill('000 000')

    await expect(page.getByRole('alert')).toContainText('Aucune partie n’attend avec ce code.')
    await expect(page.getByRole('button', { name: 'Rejoindre' })).toBeDisabled()
  })
})
