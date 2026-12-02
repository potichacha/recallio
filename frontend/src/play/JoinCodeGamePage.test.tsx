import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { codeGame, FakeWebSocket } from '../test/liveGame'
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
