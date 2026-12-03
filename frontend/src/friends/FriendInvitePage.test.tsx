import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { fakeSession, renderAt, sentRequests, SIGNED_IN_API, stubApi } from '../test/render'
import { invitationUrl, tokenFrom } from './invitationLink'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

const TOKEN = 'q7Zr2mXv9KdP4tLsA8bNcH3yEw5uJ6fG'
const PENDING_KEY = 'recallio.friend-invitation'
const CHECKS = 'POST /api/v1/me/friend-invitation/checks'
const ACCEPT = 'POST /api/v1/me/friends'

const PREVIEW = { body: { inviterName: 'Lina', alreadyFriends: false } }
const friendWith = (created: boolean) => ({
  status: created ? 201 : 200,
  body: {
    friendshipId: '0193f6c2-0000-7000-8000-00000000000a',
    displayName: 'Lina',
    since: '2026-12-02T10:00:00Z',
    created,
  },
})

const problem = (status: number, code: string) => ({
  status,
  body: { status, code, title: 'Refus', detail: 'Le détail du serveur.' },
})

type Responses = Parameters<typeof stubApi>[0]

function stubInvitation(responses: Responses = {}) {
  const all: Responses = { ...SIGNED_IN_API, [CHECKS]: PREVIEW, ...responses }
  return { fetchMock: stubApi(all), responses: all }
}

/** Les jetons partis vers une route, lus dans le corps des requêtes. */
async function sentTokens(fetchMock: ReturnType<typeof stubApi>, path: string) {
  const requests = sentRequests(fetchMock).filter(
    (request) => request.method === 'POST' && new URL(request.url).pathname === path,
  )
  return Promise.all(
    requests.map(async (request) => ((await request.json()) as { token: string }).token),
  )
}

const title = (name: string) => screen.findByRole('heading', { level: 1, name })

afterEach(() => sessionStorage.clear())

describe('the invitation link (ADR 0081)', () => {
  it('carries the token in the fragment, never in the path nor the query', () => {
    const url = new URL(invitationUrl(TOKEN, 'https://recallio.example'))

    expect(url.pathname).toBe('/friends/invite')
    expect(url.search).toBe('')
    expect(url.hash).toBe(`#${TOKEN}`)
  })

  it('reads a token from a fragment, a whole link or the token alone, and nothing else', () => {
    expect(tokenFrom(`#${TOKEN}`)).toBe(TOKEN)
    expect(tokenFrom(`  https://recallio.example/friends/invite#${TOKEN}\n`)).toBe(TOKEN)
    expect(tokenFrom(TOKEN)).toBe(TOKEN)
    // L'ancre du lien « Aller au contenu », une adresse sans jeton, un texte quelconque.
    expect(tokenFrom('#contenu')).toBeUndefined()
    expect(tokenFrom('https://recallio.example/friends/invite')).toBeUndefined()
    expect(tokenFrom('')).toBeUndefined()
  })
})

describe('opening an invitation link (ADR 0081)', () => {
  it('reads the token in the fragment, erases it from the address, and says who invites', async () => {
    const { fetchMock } = stubInvitation()
    const router = renderAt(`/friends/invite#${TOKEN}`, signedIn())

    expect(await title('Lina t’invite')).toBeInTheDocument()
    expect(screen.getByText(/Lina verra ton nom affiché/)).toBeInTheDocument()
    expect(router.state.location.hash).toBe('')
    expect(router.state.location.pathname).toBe('/friends/invite')
    // Le jeton voyage dans le corps de la requête, une seule fois, jamais dans une adresse.
    expect(await sentTokens(fetchMock, '/api/v1/me/friend-invitation/checks')).toEqual([TOKEN])
    expect(
      sentRequests(fetchMock)
        .map((request) => request.url)
        .join('\n'),
    ).not.toContain(TOKEN)
    // Vérifier n'accepte rien, et rien n'est gardé sur l'appareil.
    expect(await sentTokens(fetchMock, '/api/v1/me/friends')).toEqual([])
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(TOKEN)
  })

  it('accepts the invitation, then leads to the friends', async () => {
    const { fetchMock } = stubInvitation({ [ACCEPT]: friendWith(true) })
    renderAt(`/friends/invite#${TOKEN}`, signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Accepter' }))

    expect(await title('Lina et toi êtes amis !')).toBeInTheDocument()
    const next = screen.getByRole('link', { name: 'Voir mes amis' })
    expect(next).toHaveAttribute('href', '/friends')
    expect(next).toHaveFocus()
    expect(await sentTokens(fetchMock, '/api/v1/me/friends')).toEqual([TOKEN])
  })

  it('leaves without accepting on « Plus tard »', async () => {
    const { fetchMock } = stubInvitation()
    renderAt(`/friends/invite#${TOKEN}`, signedIn())

    expect(await screen.findByRole('link', { name: 'Plus tard' })).toHaveAttribute('href', '/')
    expect(await sentTokens(fetchMock, '/api/v1/me/friends')).toEqual([])
  })

  it('says simply that they are already friends, when the check knows it', async () => {
    stubInvitation({ [CHECKS]: { body: { inviterName: 'Lina', alreadyFriends: true } } })
    renderAt(`/friends/invite#${TOKEN}`, signedIn())

    expect(await title('Lina et toi êtes déjà amis')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Accepter' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voir mes amis' })).toBeInTheDocument()
  })

  it('says the same when accepting answers that nothing was created', async () => {
    stubInvitation({ [ACCEPT]: friendWith(false) })
    renderAt(`/friends/invite#${TOKEN}`, signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Accepter' }))

    expect(await title('Lina et toi êtes déjà amis')).toBeInTheDocument()
  })

  it.each([
    [
      'a link that no longer works, without saying why',
      problem(422, 'friend.invitation-invalid'),
      'Ce lien ne marche plus. Demande-en un nouveau à la personne qui te l’a envoyé.',
    ],
    [
      'my own link',
      problem(409, 'friend.own-invitation'),
      'C’est ton propre lien. Envoie-le à la personne que tu veux inviter : c’est elle qui l’ouvre.',
    ],
    [
      'too many friends on my side',
      problem(409, 'friend.too-many-friends'),
      'Tu as déjà le nombre maximal d’amis. Retires-en un pour accepter cette invitation.',
    ],
    [
      'too many friends on the side of the inviter',
      problem(409, 'friend.inviter-has-too-many-friends'),
      'La personne qui t’invite a déjà le nombre maximal d’amis. Elle doit en retirer un avant que tu puisses accepter.',
    ],
    [
      'too many failed attempts',
      problem(429, 'friend.too-many-invitation-attempts'),
      'Trop de liens ratés. Attends un peu avant de réessayer : les essais se rouvrent dans l’heure.',
    ],
  ])('announces %s when the link is checked', async (_case, refusal, message) => {
    const { fetchMock } = stubInvitation({ [CHECKS]: refusal })
    renderAt(`/friends/invite#${TOKEN}`, signedIn())

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(await title('Invitation impossible')).toBeInTheDocument()
    // Le serveur a tranché : le même lien ne repart pas.
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument()
    expect(await sentTokens(fetchMock, '/api/v1/me/friend-invitation/checks')).toEqual([TOKEN])
  })

  it.each([
    [
      problem(409, 'friend.too-many-friends'),
      'Tu as déjà le nombre maximal d’amis. Retires-en un pour accepter cette invitation.',
    ],
    [
      problem(422, 'friend.invitation-invalid'),
      'Ce lien ne marche plus. Demande-en un nouveau à la personne qui te l’a envoyé.',
    ],
  ])('announces a refusal that comes when accepting', async (refusal, message) => {
    stubInvitation({ [ACCEPT]: refusal })
    renderAt(`/friends/invite#${TOKEN}`, signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Accepter' }))

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(message))
    expect(screen.queryByRole('button', { name: 'Accepter' })).not.toBeInTheDocument()
  })

  it('says when the server does not answer, and tries the same link again', async () => {
    // Sans réponse prévue pour la vérification, le faux serveur échoue comme un réseau coupé.
    const { fetchMock, responses } = stubInvitation()
    delete responses[CHECKS]
    renderAt(`/friends/invite#${TOKEN}`, signedIn())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Le serveur ne répond pas : tu es peut-être hors ligne. Vérifie ta connexion, puis réessaie.',
    )
    responses[CHECKS] = PREVIEW
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))

    expect(await title('Lina t’invite')).toBeInTheDocument()
    expect(await sentTokens(fetchMock, '/api/v1/me/friend-invitation/checks')).toEqual([
      TOKEN,
      TOKEN,
    ])
  })

  it('keeps the invitation when accepting gets no answer, to try again', async () => {
    const { responses } = stubInvitation()
    renderAt(`/friends/invite#${TOKEN}`, signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Accepter' }))
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Le serveur ne répond pas'),
    )

    responses[ACCEPT] = friendWith(true)
    await userEvent.click(screen.getByRole('button', { name: 'Accepter' }))

    expect(await title('Lina et toi êtes amis !')).toBeInTheDocument()
  })

  it('starts over when a link is opened again in the same tab', async () => {
    const { fetchMock } = stubInvitation({ [ACCEPT]: friendWith(true) })
    const router = renderAt(`/friends/invite#${TOKEN}`, signedIn())
    await userEvent.click(await screen.findByRole('button', { name: 'Accepter' }))
    await title('Lina et toi êtes amis !')

    await act(() => router.navigate(`/friends/invite#${TOKEN}`))

    expect(await title('Lina t’invite')).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.hash).toBe(''))
    expect(await sentTokens(fetchMock, '/api/v1/me/friend-invitation/checks')).toEqual([
      TOKEN,
      TOKEN,
    ])
  })

  it('leaves another anchor of the page alone, and sends nothing for it', async () => {
    const { fetchMock } = stubInvitation()
    const router = renderAt('/friends/invite#contenu', signedIn())

    expect(await title('Ouvre une invitation')).toBeInTheDocument()
    expect(router.state.location.hash).toBe('#contenu')
    expect(await sentTokens(fetchMock, '/api/v1/me/friend-invitation/checks')).toEqual([])
  })
})

describe('opening an invitation without a link in the address (ADR 0081)', () => {
  it('opens a pasted link, and sends nothing for a text that is not one', async () => {
    const { fetchMock } = stubInvitation()
    renderAt('/friends/invite', signedIn())

    const field = await screen.findByRole('textbox', { name: 'Le lien que tu as reçu' })
    await userEvent.type(field, 'bonjour')
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le lien' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Ce n’est pas un lien d’invitation entier.')
    expect(field).toBeInvalid()
    expect(await sentTokens(fetchMock, '/api/v1/me/friend-invitation/checks')).toEqual([])

    await userEvent.clear(field)
    await userEvent.click(field)
    await userEvent.paste(`https://recallio.example/friends/invite#${TOKEN}`)
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir le lien' }))

    expect(await title('Lina t’invite')).toBeInTheDocument()
    expect(await sentTokens(fetchMock, '/api/v1/me/friend-invitation/checks')).toEqual([TOKEN])
  })
})

describe('a visitor who opens an invitation link (ADR 0081)', () => {
  it('is asked to sign in, the token set aside in the tab and gone from the address', async () => {
    const fetchMock = stubApi({})
    const session = fakeSession()
    const router = renderAt(`/friends/invite#${TOKEN}`, session)

    expect(await title('Quelqu’un t’invite sur Recallio')).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.hash).toBe(''))
    // Rien n'est demandé au serveur sans compte : le nom de celui qui invite attend la connexion.
    expect(sentRequests(fetchMock).filter((request) => request.method === 'POST')).toEqual([])

    await userEvent.click(screen.getByRole('button', { name: 'Se connecter ou créer un compte' }))

    // Le retour se fait sur la même page, sans jeton dans l'adresse : il attend dans le stockage de session.
    expect(session.login).toHaveBeenCalledWith('/friends/invite')
    expect(sessionStorage.getItem(PENDING_KEY)).toBe(TOKEN)
    expect(JSON.stringify({ ...localStorage })).not.toContain(TOKEN)
  })

  it('keeps the token for the sign-in button of the header too', async () => {
    stubApi({})
    renderAt(`/friends/invite#${TOKEN}`)

    await title('Quelqu’un t’invite sur Recallio')

    await waitFor(() => expect(sessionStorage.getItem(PENDING_KEY)).toBe(TOKEN))
  })

  it('finds the link again after signing in, and forgets the token set aside', async () => {
    sessionStorage.setItem(PENDING_KEY, TOKEN)
    const { fetchMock } = stubInvitation()
    renderAt('/friends/invite', signedIn())

    expect(await title('Lina t’invite')).toBeInTheDocument()
    expect(sessionStorage.getItem(PENDING_KEY)).toBeNull()
    expect(await sentTokens(fetchMock, '/api/v1/me/friend-invitation/checks')).toEqual([TOKEN])
  })

  it('asks to sign in without promising an invitation when there is no link', async () => {
    stubApi({})
    renderAt('/friends/invite')

    expect(await title('Ouvre une invitation')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Se connecter ou créer un compte' }),
    ).toBeInTheDocument()
    expect(sessionStorage.getItem(PENDING_KEY)).toBeNull()
  })
})
