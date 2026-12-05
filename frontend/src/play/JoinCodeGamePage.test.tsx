import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { guestSeatOf, reloadGuestSeats, rememberGuestSeat } from '../api/guestSeat'
import { codeGame, FakeWebSocket, lastSocket, livePlayer } from '../test/liveGame'
import {
  fakeSession,
  renderAt,
  sentRequests,
  SIGNED_IN_API,
  stubApi,
  TEST_SUBJECTS,
} from '../test/render'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

const BASE = { ...SIGNED_IN_API, '/api/v1/subjects': { body: TEST_SUBJECTS } }
const LOOKUP = 'POST /api/v1/code-games/lookups'
const JOIN = 'POST /api/v1/code-games/joins'
const FOUND = { body: { hostName: 'Lina', subjects: ['java', 'go'], playerCount: 3 } }
const problem = (status: number, code: string) => ({
  status,
  body: { code, detail: 'Le message du serveur.' },
})

const codeField = () => screen.findByLabelText('Le code à six chiffres')

describe('JoinCodeGamePage', () => {
  beforeEach(() => {
    sessionStorage.clear()
    reloadGuestSeats()
    FakeWebSocket.instances = []
    vi.stubGlobal('WebSocket', FakeWebSocket)
  })

  afterEach(() => vi.restoreAllMocks())

  it('has a real label, a numeric keyboard, and no automatic filling', async () => {
    stubApi(BASE)
    renderAt('/play/join', signedIn())

    const field = await codeField()
    expect(field).toHaveAttribute('inputmode', 'numeric')
    expect(field).toHaveAttribute('autocomplete', 'off')
    expect(screen.getByRole('button', { name: 'Rejoindre' })).toBeDisabled()
    // Le pseudo est celui du profil, tant qu'on ne l'a pas changé.
    expect(await screen.findByLabelText('Ton pseudo')).toHaveValue('Alice')
  })

  it('tolerates a pasted code with spaces and dashes, and says what it opens before joining', async () => {
    const fetchMock = stubApi({ ...BASE, [LOOKUP]: FOUND })
    renderAt('/play/join', signedIn())

    const field = await codeField()
    await userEvent.click(field)
    await userEvent.paste(' 483-921 ')

    expect(field).toHaveValue('483 921')
    expect(await screen.findByText(/Partie de Lina · Java et Go · 3 joueurs/)).toBeInTheDocument()
    const lookups = sentRequests(fetchMock).filter((sent) => sent.url.endsWith('/lookups'))
    expect(lookups).toHaveLength(1)
    expect(await lookups[0].json()).toEqual({ code: '483921' })
    // Rien n'est parti vers la partie : rejoindre reste un geste.
    expect(sentRequests(fetchMock).some((sent) => sent.url.endsWith('/joins'))).toBe(false)
  })

  it('joins with a nickname and a colour, then opens the game', async () => {
    const fetchMock = stubApi({ ...BASE, [LOOKUP]: FOUND, [JOIN]: { body: codeGame() } })
    const router = renderAt('/play/join?code=483921', signedIn())

    // Le lien préremplit la saisie.
    expect(await codeField()).toHaveValue('483 921')
    const name = await screen.findByLabelText('Ton pseudo')
    await waitFor(() => expect(name).toHaveValue('Alice'))
    await userEvent.clear(name)
    await userEvent.type(name, 'Sam')
    await userEvent.click(screen.getByRole('button', { name: 'Vert' }))
    expect(screen.getByRole('button', { name: 'Vert' })).toHaveAttribute('aria-pressed', 'true')
    await screen.findByText(/Partie de Lina/)
    await userEvent.click(screen.getByRole('button', { name: 'Rejoindre' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/live/game-1'))
    const join = sentRequests(fetchMock).find((sent) => sent.url.endsWith('/joins'))
    expect(await join?.json()).toEqual({ code: '483921', displayName: 'Sam', color: 'GREEN' })
    // Un compte n'a pas de jeton d'invité : rien n'est gardé.
    expect(guestSeatOf('game-1')).toBeUndefined()
    expect(sessionStorage.getItem('recallio.guest-seats')).toBeNull()
    expect(screen.queryByText(/Pas besoin de compte/)).not.toBeInTheDocument()
  })

  it('gives one message for an unknown code and a game already started, without telling them apart', async () => {
    const fetchMock = stubApi({ ...BASE, [LOOKUP]: problem(404, 'live.game-code-unknown') })
    renderAt('/play/join', signedIn())

    await userEvent.type(await codeField(), '111111')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Aucune partie n’attend avec ce code. Vérifie les six chiffres : elle a peut-être déjà commencé.',
    )
    // Redemander ce code gaspillerait un essai : il faut le corriger d'abord.
    expect(screen.getByRole('button', { name: 'Rejoindre' })).toBeDisabled()
    expect(await codeField()).toHaveAttribute('aria-invalid', 'true')

    await userEvent.type(await codeField(), '{Backspace}')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(sentRequests(fetchMock).filter((sent) => sent.url.endsWith('/lookups'))).toHaveLength(1)
  })

  it('says to wait after too many wrong codes', async () => {
    stubApi({ ...BASE, [LOOKUP]: problem(429, 'live.too-many-code-attempts') })
    renderAt('/play/join?code=222222', signedIn())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Trop de codes ratés. Attends quelques minutes, dix au plus, puis réessaie.',
    )
    expect(screen.getByRole('button', { name: 'Rejoindre' })).toBeDisabled()
  })

  it('says when the game is full', async () => {
    stubApi({ ...BASE, [LOOKUP]: FOUND, [JOIN]: problem(409, 'live.game-full') })
    renderAt('/play/join?code=483921', signedIn())

    await screen.findByText(/Partie de Lina/)
    await userEvent.click(screen.getByRole('button', { name: 'Rejoindre' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cette partie est complète : il n’y reste plus de place.',
    )
  })

  it('says when the phone is offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const fetchMock = stubApi(BASE)
    // Sans réseau, la requête n'aboutit pas : fetch échoue, sans réponse du serveur.
    fetchMock.mockImplementation(async (request: Request) => {
      if (request.method === 'POST') throw new TypeError('Failed to fetch')
      const { pathname } = new URL(request.url)
      return Response.json(BASE[pathname].body)
    })
    renderAt('/play/join?code=483921', signedIn())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Tu es hors ligne : il faut le réseau pour rejoindre une partie.',
    )
  })
})

/** Sans compte (ADR 0082) : ni profil, ni progression. Un appel à `/api/v1/me` ferait échouer le test. */
const PUBLIC = { '/api/v1/subjects': { body: TEST_SUBJECTS } }
const GUEST_TOKEN = 'jeton-d-invite_43-caracteres-en-base64url'

/** Ce que le serveur rend à un invité : la partie, sa ligne, son pseudo rendu unique, et son jeton, une seule fois. */
const JOINED = {
  body: {
    ...codeGame({
      hostId: 'u2',
      players: [
        livePlayer('u2', 'Sam', { host: true }),
        livePlayer('seat-1', 'Sam 2', { color: 'GREEN', guest: true }),
      ],
    }),
    playerId: 'seat-1',
    guestToken: GUEST_TOKEN,
  },
}

const joins = (fetchMock: ReturnType<typeof stubApi>) =>
  sentRequests(fetchMock).filter((sent) => sent.url.endsWith('/joins'))

describe('JoinCodeGamePage, without an account (ADR 0082)', () => {
  beforeEach(() => {
    sessionStorage.clear()
    reloadGuestSeats()
    FakeWebSocket.instances = []
    vi.stubGlobal('WebSocket', FakeWebSocket)
  })

  afterEach(() => vi.restoreAllMocks())

  it('opens to a visitor: no account needed, a nickname to choose, and a way to sign in', async () => {
    stubApi({ ...PUBLIC, [LOOKUP]: FOUND })
    const session = fakeSession()
    renderAt('/play/join?code=483921', session)

    expect(await screen.findByRole('heading', { name: 'Rejoins la partie' })).toBeInTheDocument()
    expect(screen.getByText(/Pas besoin de compte pour jouer/)).toBeInTheDocument()
    const name = screen.getByLabelText('Ton pseudo')
    expect(name).toHaveValue('')
    expect(name).toHaveAttribute('aria-required', 'true')
    expect(name).toHaveAttribute('maxlength', '30')
    expect(await screen.findByText(/Partie de Lina/)).toBeInTheDocument()

    // Qui a un compte se connecte, et revient au même code.
    await userEvent.click(screen.getByRole('button', { name: 'J’ai un compte' }))
    expect(session.login).toHaveBeenCalledWith('/play/join?code=483921')
  })

  it('joins once, keeps the token for this game only, and shows the nickname the server gave', async () => {
    const fetchMock = stubApi({ ...PUBLIC, [LOOKUP]: FOUND, [JOIN]: JOINED })
    const router = renderAt('/play/join?code=483921', fakeSession())

    await userEvent.type(await screen.findByLabelText('Ton pseudo'), '  Sam ')
    await userEvent.click(screen.getByRole('button', { name: 'Vert' }))
    await screen.findByText(/Partie de Lina/)
    // Un double clic, ou Entrée puis un clic : chaque appel donnerait une place de plus.
    const form = screen.getByRole('button', { name: 'Rejoindre' }).closest('form')!
    fireEvent.submit(form)
    fireEvent.submit(form)

    await waitFor(() => expect(router.state.location.pathname).toBe('/live/game-1'))
    expect(joins(fetchMock)).toHaveLength(1)
    const [join] = joins(fetchMock)
    expect(await join.json()).toEqual({ code: '483921', displayName: 'Sam', color: 'GREEN' })
    expect(join.headers.get('Authorization')).toBeNull()

    // Le jeton : en mémoire et dans le stockage de session, par partie ; jamais ailleurs.
    expect(guestSeatOf('game-1')).toEqual({
      playerId: 'seat-1',
      token: GUEST_TOKEN,
      code: '483921',
    })
    expect(sessionStorage.getItem('recallio.guest-seats')).toContain(GUEST_TOKEN)
    expect(localStorage).toHaveLength(0)
    expect(router.state.location.search).toBe('')
    expect(router.state.location.hash).toBe('')

    // La partie s'ouvre avec ce jeton, et la ligne de l'invité se reconnaît à son identifiant, pas au pseudo tapé.
    const connection = await lastSocket()
    expect(connection.url).not.toContain(GUEST_TOKEN)
    expect(connection.protocols).toEqual([
      'bearer-token-carrier',
      encodeURIComponent(`quarkus-http-upgrade#X-Guest-Token#${GUEST_TOKEN}`),
    ])
    connection.receive(JOINED.body)
    const players = await screen.findByRole('list', { name: 'Les joueurs présents' })
    expect(players).toHaveTextContent('Sam 2(toi)invité')
    expect(players).not.toHaveTextContent('Sam(toi)')
  })

  it('asks for a nickname before anything leaves', async () => {
    const fetchMock = stubApi({ ...PUBLIC, [LOOKUP]: FOUND })
    renderAt('/play/join?code=483921', fakeSession())

    await screen.findByText(/Partie de Lina/)
    await userEvent.click(screen.getByRole('button', { name: 'Rejoindre' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Choisis un pseudo')
    const name = screen.getByLabelText('Ton pseudo')
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(name).toHaveFocus()
    expect(joins(fetchMock)).toHaveLength(0)

    await userEvent.type(name, 'S')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says when the server refuses the nickname, and lets it be corrected', async () => {
    const fetchMock = stubApi({
      ...PUBLIC,
      [LOOKUP]: FOUND,
      [JOIN]: problem(422, 'live.guest-name-invalid'),
    })
    renderAt('/play/join?code=483921', fakeSession())

    const name = await screen.findByLabelText('Ton pseudo')
    await userEvent.type(name, '-Sam')
    await screen.findByText(/Partie de Lina/)
    await userEvent.click(screen.getByRole('button', { name: 'Rejoindre' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ce pseudo ne passe pas. Commence par une lettre ou un chiffre',
    )
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Le code à six chiffres')).not.toHaveAttribute('aria-invalid')
    // Un refus n'a donné aucune place : rien n'est gardé, et la demande peut repartir, corrigée.
    expect(sessionStorage.getItem('recallio.guest-seats')).toBeNull()
    await userEvent.type(name, 'x')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rejoindre' })).toBeEnabled()
    expect(joins(fetchMock)).toHaveLength(1)
  })

  it('gives one message for an unknown code and a game kept to accounts, and offers to sign in', async () => {
    stubApi({ ...PUBLIC, [LOOKUP]: problem(404, 'live.game-code-unknown') })
    const session = fakeSession()
    renderAt('/play/join', session)

    await userEvent.type(await codeField(), '111111')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Aucune partie n’attend avec ce code. Vérifie les six chiffres : elle a peut-être déjà commencé, ou elle est réservée aux comptes.',
    )
    expect(screen.getByRole('button', { name: 'Rejoindre' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Me connecter' }))
    expect(session.login).toHaveBeenCalledWith('/play/join?code=111111')
  })

  it('says when visitors have tried too many codes, and offers to sign in', async () => {
    stubApi({ ...PUBLIC, [LOOKUP]: problem(429, 'live.too-many-guest-attempts') })
    renderAt('/play/join?code=222222', fakeSession())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Trop d’essais sans compte en ce moment. Connecte-toi pour rejoindre, ou réessaie dans quelques minutes, dix au plus.',
    )
    expect(screen.getByRole('button', { name: 'Me connecter' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rejoindre' })).toBeDisabled()
  })

  it('says when the proxy slows a visitor down, without blaming the code', async () => {
    // La limite de débit de nginx (ADR 0054) : un 429 sans le code d'erreur du backend.
    stubApi({ ...PUBLIC, [LOOKUP]: { status: 429, body: null } })
    renderAt('/play/join?code=222222', fakeSession())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Trop de demandes d’un coup. Attends quelques secondes, puis réessaie.',
    )
  })

  it('says when the game is full', async () => {
    stubApi({ ...PUBLIC, [LOOKUP]: FOUND, [JOIN]: problem(409, 'live.game-full') })
    renderAt('/play/join?code=483921', fakeSession())

    await userEvent.type(await screen.findByLabelText('Ton pseudo'), 'Sam')
    await screen.findByText(/Partie de Lina/)
    await userEvent.click(screen.getByRole('button', { name: 'Rejoindre' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cette partie est complète : il n’y reste plus de place.',
    )
    expect(sessionStorage.getItem('recallio.guest-seats')).toBeNull()
  })

  it('says when the phone is offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const fetchMock = stubApi(PUBLIC)
    fetchMock.mockImplementation(async (request: Request) => {
      if (request.method === 'POST') throw new TypeError('Failed to fetch')
      return Response.json(TEST_SUBJECTS)
    })
    renderAt('/play/join?code=483921', fakeSession())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Tu es hors ligne : il faut le réseau pour rejoindre une partie.',
    )
  })

  it('takes a guest back to the game this code already gave a seat in, rather than taking a second seat', async () => {
    rememberGuestSeat('game-1', { playerId: 'seat-1', token: GUEST_TOKEN, code: '483921' })
    const fetchMock = stubApi({ ...PUBLIC, [LOOKUP]: FOUND, [JOIN]: JOINED })
    renderAt('/play/join?code=483921', fakeSession())

    expect(await screen.findByText(/Tu as déjà ta place dans cette partie/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Retourner à la partie' })).toHaveAttribute(
      'href',
      '/live/game-1',
    )
    expect(screen.queryByRole('button', { name: 'Rejoindre' })).not.toBeInTheDocument()
    // Même par Entrée dans un champ, rien ne part.
    await userEvent.type(screen.getByLabelText('Ton pseudo'), 'Sam{Enter}')
    expect(joins(fetchMock)).toHaveLength(0)
  })
})
