import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setAccessTokenProvider } from '../api/client'
import { guestSeatOf, reloadGuestSeats, rememberGuestSeat } from '../api/guestSeat'
import {
  codeGame,
  FakeWebSocket,
  lastSocket,
  livePlayer,
  liveRound,
  liveStanding,
} from '../test/liveGame'
import {
  fakeSession,
  renderAt,
  sentRequests,
  SIGNED_IN_API,
  stubApi,
  TEST_SUBJECTS,
} from '../test/render'

/** Sans compte : ni profil, ni progression. Un appel à `/api/v1/me` ferait échouer le test. */
const PUBLIC = { '/api/v1/subjects': { body: TEST_SUBJECTS } }
const SIGNED_IN = { ...SIGNED_IN_API, ...PUBLIC }
const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

const TOKEN = 'jeton-d-invite_43-caracteres-en-base64url'
const SEAT = { playerId: 'seat-1', token: TOKEN, code: '483921' }
const GUEST_PROTOCOLS = [
  'bearer-token-carrier',
  encodeURIComponent(`quarkus-http-upgrade#X-Guest-Token#${TOKEN}`),
]
const STATE = '/api/v1/live-games/game-1'
const ANSWERS = 'POST /api/v1/live-games/game-1/answers'

const ines = (overrides = {}) =>
  livePlayer('u2', 'Inès', { host: true, color: 'BLUE', ...overrides })
/** L'invité de ces tests : le serveur a rendu son pseudo unique. */
const sam = (overrides = {}) =>
  livePlayer('seat-1', 'Sam 2', { color: 'GREEN', guest: true, ...overrides })
const noa = (overrides = {}) => livePlayer('seat-2', 'Noa', { guest: true, ...overrides })

/** Une partie d'Inès, où Sam et Noa jouent sans compte. */
const game = (overrides: Record<string, unknown> = {}) =>
  codeGame({ hostId: 'u2', players: [ines(), sam(), noa()], ...overrides })

const REVEAL = { correctChoices: [1], explanation: '', correctCount: 2, choiceCounts: [1, 2, 0, 0] }

const finished = (overrides: Record<string, unknown> = {}) =>
  game({
    status: 'FINISHED',
    code: null,
    round: liveRound({ index: 9, reveal: REVEAL }),
    standings: [
      liveStanding(1, 'u2', 'Inès', 7180, { color: 'BLUE', correctCount: 8 }),
      liveStanding(2, 'seat-1', 'Sam 2', 6420, {
        color: 'GREEN',
        correctCount: 7,
        averageAnswerMs: 6200,
        guest: true,
      }),
      liveStanding(3, 'seat-2', 'Noa', 5010, { guest: true }),
      liveStanding(4, 'seat-3', 'Lou', 4260, { color: 'ORANGE', guest: true }),
    ],
    ...overrides,
  })

const rows = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((row) => row.textContent?.replace(/\s/g, ' '))

/** Un invité qui a rejoint la partie dans cet onglet, puis ouvre (ou recharge) son adresse. */
function openAsGuest() {
  rememberGuestSeat('game-1', SEAT)
  // Comme après un rechargement : la place revient du stockage de session.
  reloadGuestSeats()
  return renderAt('/live/game-1', fakeSession())
}

describe('playing a code game as a guest (ADR 0082)', () => {
  beforeEach(() => {
    sessionStorage.clear()
    reloadGuestSeats()
    FakeWebSocket.instances = []
    vi.stubGlobal('WebSocket', FakeWebSocket)
    stubApi(PUBLIC)
  })

  afterEach(() => {
    setAccessTokenProvider(async () => undefined)
    vi.restoreAllMocks()
  })

  describe('the address of a game', () => {
    it('asks a visitor without a seat to join with a code or to sign in, and asks the server nothing', async () => {
      const fetchMock = stubApi(PUBLIC)
      const session = fakeSession()
      renderAt('/live/game-1', session)

      expect(
        await screen.findByRole('heading', { name: 'Une partie se joue ici' }),
      ).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Rejoindre avec un code' })).toHaveAttribute(
        'href',
        '/play/join',
      )
      await userEvent.click(screen.getByRole('button', { name: 'Me connecter' }))
      expect(session.login).toHaveBeenCalledWith('/live/game-1')
      expect(FakeWebSocket.instances).toHaveLength(0)
      expect(sentRequests(fetchMock).some((sent) => sent.url.includes('/live-games/'))).toBe(false)
    })

    it('opens for a guest, after a reload too: the token goes in the subprotocol, never in the address', async () => {
      openAsGuest()

      const connection = await lastSocket()
      expect(connection.protocols).toEqual(GUEST_PROTOCOLS)
      expect(connection.url).toMatch(/\/api\/v1\/live\/game-1$/)
      expect(localStorage).toHaveLength(0)
    })

    it('never uses the token of another game', async () => {
      rememberGuestSeat('game-2', SEAT)
      renderAt('/live/game-1', fakeSession())

      expect(
        await screen.findByRole('heading', { name: 'Une partie se joue ici' }),
      ).toBeInTheDocument()
      expect(FakeWebSocket.instances).toHaveLength(0)
    })
  })

  describe('the waiting room', () => {
    it('shows a guest the players, his own line by its identifier, and nothing a guest cannot do', async () => {
      openAsGuest()
      ;(await lastSocket()).receive(game())

      expect(await screen.findByRole('heading', { name: 'Salle d’attente' })).toBeInTheDocument()
      expect(rows(screen.getByRole('list', { name: 'Les joueurs présents' }))).toEqual([
        'IInès· hôte',
        'SSam 2(toi)invité',
        'NNoainvité',
      ])
      expect(
        screen.getByText('Pas besoin de compte pour rejoindre : le code et un pseudo suffisent.'),
      ).toBeInTheDocument()
      expect(screen.getByText('En attente du lancement par l’hôte.')).toBeInTheDocument()
      // Ni réglages, ni lancement : un invité n'est jamais l'hôte.
      expect(screen.queryByRole('button', { name: 'Lancer la partie' })).not.toBeInTheDocument()
      expect(screen.queryByRole('switch')).not.toBeInTheDocument()
      expect(screen.queryByRole('group', { name: 'Les sujets' })).not.toBeInTheDocument()
    })
  })

  describe('a question', () => {
    it('sends the answer of a guest with his token in a header, and no skip button', async () => {
      const fetchMock = stubApi({ ...PUBLIC, [ANSWERS]: { body: game() } })
      openAsGuest()
      ;(await lastSocket()).receive(game({ status: 'QUESTION', code: null, round: liveRound() }))

      await userEvent.click(await screen.findByRole('button', { name: /LinkedHashSet/ }))

      expect(await screen.findByText(/Réponse envoyée\./)).toBeInTheDocument()
      const answer = sentRequests(fetchMock).find((sent) => sent.url.endsWith('/answers'))
      expect(await answer?.json()).toEqual({ question: 3, selectedChoices: [1] })
      expect(answer?.headers.get('X-Guest-Token')).toBe(TOKEN)
      expect(answer?.headers.get('Authorization')).toBeNull()
      expect(answer?.url).not.toContain(TOKEN)
      expect(screen.queryByRole('button', { name: 'Passer à la réponse' })).not.toBeInTheDocument()
    })

    it('tells the verdict and the standings, with the guests marked', async () => {
      openAsGuest()
      ;(await lastSocket()).receive(
        game({
          status: 'REVEAL',
          code: null,
          round: liveRound({ reveal: REVEAL }),
          standings: [
            liveStanding(1, 'seat-1', 'Sam 2', 2530, {
              color: 'GREEN',
              guest: true,
              lastPoints: 870,
              lastSpeedPoints: 370,
              lastAnswerMs: 4200,
            }),
            liveStanding(2, 'u2', 'Inès', 2350, { color: 'BLUE' }),
            liveStanding(3, 'seat-2', 'Noa', 1200, { guest: true }),
          ],
        }),
      )

      expect(await screen.findByText('Bonne réponse')).toBeInTheDocument()
      const standings = screen.getByRole('region', { name: 'Classement' })
      expect(rows(standings)).toEqual([
        '1SToi=garde sa place2 530',
        '2IInès=garde sa place2 350',
        '3NNoainvité=garde sa place1 200',
      ])
    })

    it('says that the seat is gone when the server no longer knows the token, and forgets it', async () => {
      stubApi({ ...PUBLIC, [ANSWERS]: { status: 401, body: null } })
      openAsGuest()
      ;(await lastSocket()).receive(game({ status: 'QUESTION', code: null, round: liveRound() }))

      await userEvent.click(await screen.findByRole('button', { name: /LinkedHashSet/ }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Ta place dans cette partie n’existe plus : ta réponse n’a pas été comptée.',
      )
      expect(guestSeatOf('game-1')).toBeUndefined()
      expect(sessionStorage.getItem('recallio.guest-seats')).toBeNull()
    })
  })

  describe('the end', () => {
    it('shows a guest his place, the image to share, and a sober invitation to create an account', async () => {
      const session = fakeSession()
      rememberGuestSeat('game-1', SEAT)
      renderAt('/live/game-1', session)
      const connection = await lastSocket()
      connection.receive(
        game({ status: 'REVEAL', code: null, round: liveRound({ reveal: REVEAL }) }),
      )
      await screen.findByRole('timer')
      connection.receive(finished())

      expect(await screen.findByRole('heading', { name: 'Tu finis 2e !' })).toBeInTheDocument()
      expect(screen.getByText('7 justes sur 10 · 6 s par réponse')).toBeInTheDocument()
      expect(rows(screen.getByRole('list', { name: 'Podium' }))).toEqual([
        'IInèsPlace 17 180',
        'SToiPlace 26 420',
        'NNoainvitéPlace 35 010',
      ])
      expect(rows(screen.getByRole('list', { name: 'Suite du classement' }))).toEqual([
        '4LLouinvité4 260',
      ])
      expect(screen.getByRole('button', { name: 'Partager le classement' })).toBeInTheDocument()

      // L'invitation ne promet rien de cette partie : son score n'est pas rattaché.
      expect(
        screen.getByText(/ton score de cette partie n’est rattaché à aucun compte/),
      ).toBeInTheDocument()
      expect(screen.getByText(/pour garder tes scores la prochaine fois/)).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Créer un compte' }))
      expect(session.login).toHaveBeenCalledWith('/play')

      // Ce qu'un invité ne peut pas faire n'est pas montré.
      expect(
        screen.queryByRole('button', { name: 'Rejouer avec les mêmes joueurs' }),
      ).not.toBeInTheDocument()
      expect(screen.queryByText(/ta place y est gardée/)).not.toBeInTheDocument()
    })

    it('forgets the token once the game is over, and keeps the standings on screen', async () => {
      openAsGuest()
      const connection = await lastSocket()
      connection.receive(finished())

      expect(await screen.findByRole('heading', { name: 'Tu finis 2e !' })).toBeInTheDocument()
      await waitFor(() => expect(guestSeatOf('game-1')).toBeUndefined())
      expect(sessionStorage.getItem('recallio.guest-seats')).toBeNull()

      // Le serveur ferme la partie finie : le classement reste, sans rien redemander.
      connection.serverClose(1000)
      expect(screen.getByRole('heading', { name: 'Tu finis 2e !' })).toBeInTheDocument()
    })

    it('tells a guest that the host plays again, without a button that would fail', async () => {
      const router = openAsGuest()
      const connection = await lastSocket()
      connection.receive(finished())
      expect(
        await screen.findByText(
          'Si l’hôte relance une partie, demande-lui son nouveau code pour la rejoindre.',
        ),
      ).toBeInTheDocument()

      connection.receive(finished({ rematchGameId: 'game-2' }))

      expect(
        await screen.findByText(
          'L’hôte a relancé une partie. Demande-lui son nouveau code pour la rejoindre.',
        ),
      ).toBeInTheDocument()
      // Le serveur ne reprend pas les invités : son jeton ne vaut rien dans la nouvelle partie.
      expect(router.state.location.pathname).toBe('/live/game-1')
      expect(FakeWebSocket.instances).toHaveLength(1)
      expect(screen.getByRole('link', { name: 'Rejoindre avec un code' })).toHaveAttribute(
        'href',
        '/play/join',
      )
      expect(
        screen.queryByRole('link', { name: 'Rejoindre la nouvelle partie' }),
      ).not.toBeInTheDocument()
    })
  })

  describe('a connection that closes', () => {
    it('reconnects with the same token when the seat still exists', async () => {
      const fetchMock = stubApi({ ...PUBLIC, [STATE]: { body: game() } })
      openAsGuest()
      const lost = await lastSocket()
      lost.receive(game({ status: 'QUESTION', code: null, round: liveRound() }))
      await screen.findByRole('heading', { name: 'Question 4 sur 10' })
      lost.serverClose(1006)

      await userEvent.click(await screen.findByRole('button', { name: 'Se reconnecter' }))

      const check = sentRequests(fetchMock).find((sent) => sent.url.endsWith(STATE))
      expect(check?.headers.get('X-Guest-Token')).toBe(TOKEN)
      const connection = await lastSocket(2)
      expect(connection.protocols).toEqual(GUEST_PROTOCOLS)
      // Rejoindre par le code prendrait une autre place : l'écran ne le propose pas ici.
      expect(screen.queryByRole('link', { name: 'Rejoindre avec un code' })).not.toBeInTheDocument()
    })

    it('says that the game is gone when the server refuses the token (401), and forgets it', async () => {
      stubApi({ ...PUBLIC, [STATE]: { status: 401, body: null } })
      openAsGuest()
      ;(await lastSocket()).serverClose(1006)

      expect(
        await screen.findByRole('heading', { name: 'Cette partie n’existe plus' }),
      ).toBeInTheDocument()
      expect(guestSeatOf('game-1')).toBeUndefined()
      expect(sessionStorage.getItem('recallio.guest-seats')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Se reconnecter' })).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Rejoindre avec un code' })).toBeInTheDocument()
      // Un invité n'a ni groupe, ni partie à créer.
      expect(screen.queryByRole('link', { name: 'Mes groupes' })).not.toBeInTheDocument()
    })

    it.each([
      [4404, 'Partie introuvable'],
      [4410, 'La salle d’attente a fermé'],
    ])('forgets the token when the server closes with %i', async (code, title) => {
      openAsGuest()
      ;(await lastSocket()).serverClose(code)

      expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
      await waitFor(() => expect(guestSeatOf('game-1')).toBeUndefined())
      expect(sessionStorage.getItem('recallio.guest-seats')).toBeNull()
      expect(screen.getByRole('link', { name: 'Rejoindre avec un code' })).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Créer une partie' })).not.toBeInTheDocument()
    })
  })

  describe('an account', () => {
    it('wins over a guest seat left in the tab: its JWT only, in the socket and in the answers', async () => {
      setAccessTokenProvider(async () => 'jeton')
      rememberGuestSeat('game-1', SEAT)
      const alice = livePlayer('u1', 'Alice')
      const fetchMock = stubApi({ ...SIGNED_IN, [ANSWERS]: { body: game() } })
      renderAt('/live/game-1', signedIn())

      const connection = await lastSocket()
      expect(connection.protocols).toEqual([
        'bearer-token-carrier',
        encodeURIComponent('quarkus-http-upgrade#Authorization#Bearer jeton'),
      ])
      connection.receive(
        game({ status: 'QUESTION', code: null, players: [ines(), alice], round: liveRound() }),
      )
      await userEvent.click(await screen.findByRole('button', { name: /LinkedHashSet/ }))

      await screen.findByText(/Réponse envoyée\./)
      const answer = sentRequests(fetchMock).find((sent) => sent.url.endsWith('/answers'))
      expect(answer?.headers.get('Authorization')).toBe('Bearer jeton')
      expect(answer?.headers.get('X-Guest-Token')).toBeNull()
    })

    it('follows the host to the new game, where a guest does not', async () => {
      stubApi(SIGNED_IN)
      const router = renderAt('/live/game-1', signedIn())
      const connection = await lastSocket()
      const standings = [liveStanding(1, 'u2', 'Inès', 900), liveStanding(2, 'u1', 'Alice', 700)]
      connection.receive(finished({ standings }))
      await screen.findByRole('heading', { name: 'Tu finis 2e !' })
      expect(screen.queryByRole('button', { name: 'Créer un compte' })).not.toBeInTheDocument()

      connection.receive(finished({ standings, rematchGameId: 'game-2' }))

      await waitFor(() => expect(router.state.location.pathname).toBe('/live/game-2'))
    })
  })

  describe('the host', () => {
    const hosted = (overrides: Record<string, unknown> = {}) =>
      codeGame({ players: [livePlayer('u1', 'Alice', { host: true }), sam()], ...overrides })

    it('sees who plays without an account, and that the game is open to guests', async () => {
      stubApi(SIGNED_IN)
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(hosted())

      expect(await screen.findByRole('heading', { name: 'Ta partie' })).toBeInTheDocument()
      expect(rows(screen.getByRole('list', { name: 'Les joueurs présents' }))).toEqual([
        'AAlice(toi)· hôte',
        'SSam 2invité',
      ])
      expect(screen.getByRole('switch', { name: 'Ouverte aux invités' })).toBeChecked()
      expect(
        screen.getByText('Pas besoin de compte pour rejoindre : le code et un pseudo suffisent.'),
      ).toBeInTheDocument()
    })

    it('keeps the game to accounts, and always says so to the server with the other settings', async () => {
      const fetchMock = stubApi({
        ...SIGNED_IN,
        'PUT /api/v1/live-games/game-1/settings': { body: hosted() },
      })
      renderAt('/live/game-1', signedIn())
      const connection = await lastSocket()
      connection.receive(hosted())

      await userEvent.click(await screen.findByRole('switch', { name: 'Ouverte aux invités' }))

      const updates = () => sentRequests(fetchMock).filter((sent) => sent.url.endsWith('/settings'))
      expect(await updates()[0].json()).toEqual({
        subjects: ['java', 'go'],
        questionCount: 10,
        questionSeconds: 20,
        hostPlays: true,
        guestsAllowed: false,
      })
      // Le serveur confirme à tous : la salle le dit, et un autre réglage ne rouvre pas la partie.
      connection.receive(
        hosted({
          settings: {
            questionCount: 10,
            questionSeconds: 20,
            hostPlays: true,
            guestsAllowed: false,
          },
        }),
      )
      expect(
        await screen.findByText('Il faut un compte pour rejoindre cette partie.'),
      ).toBeInTheDocument()
      expect(screen.getByRole('switch', { name: 'Ouverte aux invités' })).not.toBeChecked()
      await userEvent.click(screen.getByRole('button', { name: '30 s' }))
      await waitFor(() => expect(updates()).toHaveLength(2))
      expect(await updates()[1].json()).toMatchObject({
        questionSeconds: 30,
        guestsAllowed: false,
      })
    })

    it('sees the guests marked on the screen he presents', async () => {
      stubApi(SIGNED_IN)
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(
        codeGame({
          status: 'QUESTION',
          code: null,
          settings: {
            questionCount: 10,
            questionSeconds: 20,
            hostPlays: false,
            guestsAllowed: true,
          },
          players: [sam({ answered: true }), noa()],
          round: liveRound({ answeredCount: 1 }),
        }),
      )

      const players = await screen.findByRole('region', { name: 'Les joueurs' })
      expect(rows(players)).toEqual(['SSam 2invitéa répondu', 'NNoainvitéréfléchit…'])
    })
  })
})
