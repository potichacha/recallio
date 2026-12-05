import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setAccessTokenProvider } from '../api/client'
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

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })
const BASE = { ...SIGNED_IN_API, '/api/v1/subjects': { body: TEST_SUBJECTS } }

const alice = (overrides = {}) => livePlayer('u1', 'Alice', { host: true, ...overrides })
const ines = (overrides = {}) => livePlayer('u2', 'Inès', { color: 'BLUE', ...overrides })
const lina = (overrides = {}) => livePlayer('u3', 'Lina', { color: 'GREEN', ...overrides })

/** Alice joue, et Inès est l'hôte : l'écran d'un joueur ordinaire. */
const asPlayer = (overrides: Record<string, unknown> = {}) =>
  codeGame({
    hostId: 'u2',
    code: null,
    players: [alice({ host: false }), ines({ host: true }), lina()],
    ...overrides,
  })

/** Alice présente la partie : elle n'est ni dans les joueurs, ni au classement. */
const asPresenter = (overrides: Record<string, unknown> = {}) =>
  codeGame({
    code: null,
    settings: { questionCount: 10, questionSeconds: 20, hostPlays: false, guestsAllowed: true },
    players: [ines(), lina()],
    ...overrides,
  })

const REVEAL = { correctChoices: [1], explanation: '', correctCount: 2, choiceCounts: [1, 2, 0, 0] }

const rows = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((row) => row.textContent?.replace(/\s/g, ' '))

describe('a code game (ADR 0080)', () => {
  beforeEach(() => {
    localStorage.clear()
    FakeWebSocket.instances = []
    vi.stubGlobal('WebSocket', FakeWebSocket)
    stubApi(BASE)
  })

  afterEach(() => {
    setAccessTokenProvider(async () => undefined)
    vi.restoreAllMocks()
    // Le partage du téléphone, qu'un test a ajouté : jsdom n'en a pas.
    Reflect.deleteProperty(navigator, 'share')
  })

  describe('the waiting room', () => {
    it('shows the code and the players as they arrive', async () => {
      renderAt('/live/game-1', signedIn())
      const connection = await lastSocket()
      connection.receive(codeGame())

      expect(await screen.findByRole('heading', { name: 'Ta partie' })).toBeInTheDocument()
      expect(screen.getByText(/^483\s921$/)).toBeInTheDocument()
      expect(screen.getByText('1 joueur est là')).toBeInTheDocument()

      connection.receive(codeGame({ players: [alice(), ines(), lina()] }))
      expect(await screen.findByText('3 joueurs sont là')).toBeInTheDocument()
      const players = screen.getByRole('list', { name: 'Les joueurs présents' })
      expect(rows(players)).toEqual(['AAlice(toi)· hôte', 'IInès', 'LLina'])
    })

    it('copies the code, and offers the share sheet of the phone only when there is one', async () => {
      const user = userEvent.setup()
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(codeGame())

      await user.click(await screen.findByRole('button', { name: 'Copier' }))

      expect(await navigator.clipboard.readText()).toBe('483921')
      expect(screen.getByText('Code copié.')).toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Partager le lien de la partie' }),
      ).not.toBeInTheDocument()
    })

    it('shares a link that carries the code, on a phone that can share', async () => {
      const share = vi.fn(async () => {})
      Object.defineProperty(navigator, 'share', { value: share, configurable: true })
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(codeGame())

      await userEvent.click(
        await screen.findByRole('button', { name: 'Partager le lien de la partie' }),
      )

      expect(share).toHaveBeenCalledWith(
        expect.objectContaining({ url: `${window.location.origin}/play/join?code=483921` }),
      )
    })

    it('lets the host change the settings until the start, then start', async () => {
      const fetchMock = stubApi({
        ...BASE,
        'PUT /api/v1/live-games/game-1/settings': { body: codeGame() },
        'POST /api/v1/live-games/game-1/start': { body: codeGame() },
      })
      renderAt('/live/game-1', signedIn())
      const connection = await lastSocket()
      connection.receive(codeGame({ subjects: ['java'] }))

      // Une partie a toujours un sujet : le dernier ne se décoche pas.
      expect(await screen.findByRole('button', { name: 'Java' })).toBeDisabled()
      await userEvent.click(screen.getByRole('button', { name: '30 s' }))
      await userEvent.click(screen.getByRole('button', { name: 'Go' }))

      const updates = sentRequests(fetchMock).filter((sent) => sent.url.endsWith('/settings'))
      expect(await updates[0].json()).toEqual({
        subjects: ['java'],
        questionCount: 10,
        questionSeconds: 30,
        hostPlays: true,
        guestsAllowed: true,
      })
      expect(await updates[1].json()).toMatchObject({ subjects: ['java', 'go'] })

      await userEvent.click(screen.getByRole('button', { name: 'Lancer la partie' }))
      expect(sentRequests(fetchMock).some((sent) => sent.url.endsWith('/start'))).toBe(true)

      // La partie partie, le code ne vaut plus : il n'est plus à l'écran.
      connection.receive(asPresenter({ status: 'QUESTION', round: liveRound() }))
      expect(await screen.findByRole('timer')).toBeInTheDocument()
      expect(screen.queryByText(/483\s921/)).not.toBeInTheDocument()
    })

    it('says why the game cannot start', async () => {
      stubApi({
        ...BASE,
        'POST /api/v1/live-games/game-1/start': {
          status: 409,
          body: { code: 'live.no-players', detail: 'Personne n’a encore rejoint ta partie.' },
        },
      })
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(asPresenter({ status: 'LOBBY', code: '483921', players: [] }))

      expect(await screen.findByText('En attente des joueurs…')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Lancer la partie' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Personne n’a encore rejoint ta partie.',
      )
    })

    it('makes a player wait for the host, with the settings in sight', async () => {
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(asPlayer({ code: '483921' }))

      expect(await screen.findByText('En attente du lancement par l’hôte.')).toBeInTheDocument()
      expect(
        await screen.findByText('Java et Go · 10 questions · 20 s par question'),
      ).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Lancer la partie' })).not.toBeInTheDocument()
      expect(screen.queryByRole('group', { name: 'Les sujets' })).not.toBeInTheDocument()
    })
  })

  describe('a question, for a player', () => {
    it('shows the question, the clock of the server, and tiles that never rely on colour alone', async () => {
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(
        asPlayer({
          status: 'QUESTION',
          round: liveRound({ answeredCount: 1 }),
          players: [alice({ host: false }), ines({ host: true, answered: true }), lina()],
          standings: [
            liveStanding(1, 'u2', 'Inès', 2530),
            liveStanding(2, 'u1', 'Alice', 2350),
            liveStanding(3, 'u3', 'Lina', 1200),
          ],
        }),
      )

      expect(await screen.findByRole('heading', { name: 'Question 4 sur 10' })).toBeInTheDocument()
      expect(screen.getByRole('timer', { name: '12 secondes restantes' })).toBeInTheDocument()
      expect(await screen.findByText('Java · Collections')).toBeInTheDocument()
      expect(screen.getByText(/^2\s350$/)).toBeInTheDocument()
      expect(screen.getByText('2e · à 180 points d’Inès')).toBeInTheDocument()
      expect(screen.getByText(/1 joueur sur 3 a répondu\. Plus tu es rapide/)).toBeInTheDocument()
      const tiles = within(screen.getByRole('group', { name: 'Choisis une réponse' })).getAllByRole(
        'button',
      )
      // Chaque tuile porte sa lettre, dans l'ordre : A, B, C, D.
      expect(tiles.map((tile) => tile.textContent?.slice(0, 1))).toEqual(['A', 'B', 'C', 'D'])
      expect(tiles.map((tile) => tile.getAttribute('aria-pressed'))).toEqual(Array(4).fill('false'))
    })

    it('answers on a touch, with the position the server knows', async () => {
      const fetchMock = stubApi({
        ...BASE,
        'POST /api/v1/live-games/game-1/answers': { body: asPlayer() },
      })
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(asPlayer({ status: 'QUESTION', round: liveRound() }))

      await userEvent.click(await screen.findByRole('button', { name: /LinkedHashSet/ }))

      expect(await screen.findByText(/Réponse envoyée\./)).toBeInTheDocument()
      const answer = sentRequests(fetchMock).find((sent) => sent.url.endsWith('/answers'))
      expect(await answer?.json()).toEqual({ question: 3, selectedChoices: [1] })
      expect(screen.getByRole('button', { name: /LinkedHashSet/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect(screen.getByRole('button', { name: /TreeSet/ })).toBeDisabled()
    })

    it('waits for « Valider » when several answers are possible', async () => {
      const fetchMock = stubApi({
        ...BASE,
        'POST /api/v1/live-games/game-1/answers': { body: asPlayer() },
      })
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(
        asPlayer({ status: 'QUESTION', round: liveRound({ multipleAnswers: true }) }),
      )

      const tiles = await screen.findByRole('group', { name: 'Plusieurs réponses possibles' })
      await userEvent.click(within(tiles).getByRole('button', { name: /TreeSet/ }))
      await userEvent.click(within(tiles).getByRole('button', { name: /:\s*HashSet$/ }))
      expect(sentRequests(fetchMock).some((sent) => sent.url.endsWith('/answers'))).toBe(false)
      await userEvent.click(screen.getByRole('button', { name: 'Valider' }))

      const answer = sentRequests(fetchMock).find((sent) => sent.url.endsWith('/answers'))
      expect(await answer?.json()).toEqual({ question: 3, selectedChoices: [0, 2] })
    })

    it('tells a right answer: the points, their detail, the answer, and who moved', async () => {
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(
        asPlayer({
          status: 'REVEAL',
          round: liveRound({ remainingMs: 3000, answeredCount: 3, reveal: REVEAL }),
          standings: [
            liveStanding(1, 'u1', 'Alice', 3270, {
              lastPoints: 920,
              lastSpeedPoints: 420,
              lastAnswerMs: 3200,
              previousRank: 2,
            }),
            liveStanding(2, 'u2', 'Inès', 3100, { color: 'BLUE', previousRank: 1 }),
            liveStanding(3, 'u3', 'Lina', 2480, { color: 'GREEN', previousRank: 3 }),
          ],
        }),
      )

      const verdict = await screen.findByText('Bonne réponse')
      expect(verdict.closest('[role="status"]')).toHaveTextContent(/\+ 920/)
      expect(screen.getByText('500 pour la réponse · 420 pour tes 3 secondes')).toBeInTheDocument()
      expect(screen.getByRole('list', { name: 'La bonne réponse' })).toHaveTextContent(
        'LinkedHashSet',
      )
      expect(screen.getByText('2 joueurs sur 3 ont trouvé.')).toBeInTheDocument()
      const standings = screen.getByRole('region', { name: 'Classement' })
      expect(rows(standings)).toEqual([
        '1AToi+ 1monte de 1 place3 270',
        '2IInès− 1descend de 1 place3 100',
        '3LLina=garde sa place2 480',
      ])
      expect(screen.getByRole('timer')).toHaveTextContent('Question suivante dans 3 s')
    })

    it('tells a wrong answer, and a question left unanswered', async () => {
      renderAt('/live/game-1', signedIn())
      const connection = await lastSocket()
      const reveal = (mine: Record<string, unknown>, last = false) =>
        asPlayer({
          status: 'REVEAL',
          round: liveRound({ index: last ? 9 : 3, remainingMs: 5000, reveal: REVEAL }),
          standings: [liveStanding(1, 'u2', 'Inès', 920), liveStanding(2, 'u1', 'Alice', 0, mine)],
        })

      connection.receive(reveal({ lastAnswerMs: 4000 }))
      expect(await screen.findByText('Mauvaise réponse')).toBeInTheDocument()
      expect(screen.getByText('+ 0')).toBeInTheDocument()
      expect(screen.getByText('Aucun point sur cette question.')).toBeInTheDocument()

      connection.receive(reveal({ lastAnswerMs: null }, true))
      expect(await screen.findByText('Pas de réponse')).toBeInTheDocument()
      expect(screen.getByRole('timer')).toHaveTextContent('Classement final dans 5 s')
    })

    it('asks before leaving the game', async () => {
      const router = renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(asPlayer({ status: 'QUESTION', round: liveRound() }))

      await userEvent.click(await screen.findByRole('button', { name: 'Quitter la partie' }))
      const dialog = screen.getByRole('alertdialog', { name: 'Quitter la partie ?' })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Rester' }))
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/live/game-1')

      await userEvent.click(screen.getByRole('button', { name: 'Quitter la partie' }))
      await userEvent.click(screen.getByRole('link', { name: 'Quitter' }))
      await waitFor(() => expect(router.state.location.pathname).toBe('/play'))
    })
  })

  describe('the screen of a host who presents', () => {
    it('shows the question without anything to tick, who answered, and skips to the answer', async () => {
      const fetchMock = stubApi({
        ...BASE,
        'POST /api/v1/live-games/game-1/reveal': { body: asPresenter() },
      })
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(
        asPresenter({
          status: 'QUESTION',
          round: liveRound({ answeredCount: 1 }),
          players: [ines({ answered: true }), lina()],
        }),
      )

      expect(await screen.findByRole('heading', { name: 'Question 4 sur 10' })).toBeInTheDocument()
      const answers = screen.getByRole('list', { name: 'Les réponses' })
      expect(within(answers).getAllByRole('listitem')).toHaveLength(4)
      expect(within(answers).queryByRole('button')).not.toBeInTheDocument()
      expect(screen.getByText('1 sur 2 a répondu')).toBeInTheDocument()
      const players = screen.getByRole('region', { name: 'Les joueurs' })
      expect(rows(players)).toEqual(['IInèsa répondu', 'LLinaréfléchit…'])

      await userEvent.click(screen.getByRole('button', { name: 'Passer à la réponse' }))
      expect(sentRequests(fetchMock).some((sent) => sent.url.endsWith('/reveal'))).toBe(true)
    })

    it('then shows how the answers were spread, and the standings', async () => {
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(
        asPresenter({
          status: 'REVEAL',
          round: liveRound({ remainingMs: 5000, answeredCount: 2, reveal: REVEAL }),
          standings: [
            liveStanding(1, 'u2', 'Inès', 920, { color: 'BLUE' }),
            liveStanding(2, 'u3', 'Lina', 0, { color: 'GREEN' }),
          ],
        }),
      )

      const answers = await screen.findByRole('list', { name: 'Les réponses' })
      // Combien de joueurs ont choisi chaque réponse : le seul nombre écrit sur sa tuile.
      const countOf = (choice: string) =>
        within(answers)
          .getAllByRole('listitem')
          .find((tile) => new RegExp(`:\\s*${choice}`).test(tile.textContent ?? ''))
          ?.textContent?.replace(/\D/g, '')
      expect(['HashSet', 'LinkedHashSet', 'TreeSet', 'ArrayList'].map(countOf)).toEqual([
        '1',
        '2',
        '0',
        '0',
      ])
      const right = within(answers).getByText('Bonne réponse').closest('li')
      expect(right).toHaveTextContent('LinkedHashSet')
      expect(screen.getByText('2 joueurs sur 2 ont trouvé.')).toBeInTheDocument()
      expect(screen.getByRole('region', { name: 'Classement' })).toHaveTextContent('Inès')
      // La question suivante vient seule : il n'y a rien à cliquer.
      expect(screen.queryByRole('button', { name: 'Passer à la réponse' })).not.toBeInTheDocument()
    })
  })

  describe('a connection that closes', () => {
    it('offers to reconnect to a game in progress, and takes it up where it is', async () => {
      renderAt('/live/game-1', signedIn())
      const lost = await lastSocket()
      lost.receive(asPlayer({ status: 'QUESTION', round: liveRound() }))
      await screen.findByRole('timer')
      lost.serverClose(1006)

      expect(await screen.findByRole('heading', { name: 'Connexion perdue' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Retour à Jouer' })).toHaveAttribute('href', '/play')
      await userEvent.click(screen.getByRole('button', { name: 'Se reconnecter' }))

      const back = await lastSocket(2)
      back.receive(
        asPlayer({
          status: 'QUESTION',
          round: liveRound({ index: 4, remainingMs: 8000 }),
          players: [alice({ host: false, answered: true }), ines({ host: true }), lina()],
        }),
      )
      expect(await screen.findByRole('heading', { name: 'Question 5 sur 10' })).toBeInTheDocument()
      // Le serveur sait que l'on a déjà répondu : les tuiles restent fermées.
      expect(screen.getByRole('button', { name: /TreeSet/ })).toBeDisabled()
    })

    it('says that the waiting room expired (4410), with a way to start again', async () => {
      renderAt('/live/game-1', signedIn())
      const connection = await lastSocket()
      connection.receive(codeGame())
      await screen.findByText(/^483\s921$/)
      connection.serverClose(4410, 'La salle d’attente a expiré')

      expect(
        await screen.findByRole('heading', { name: 'La salle d’attente a fermé' }),
      ).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Créer une partie' })).toHaveAttribute(
        'href',
        '/play/new',
      )
      expect(screen.queryByRole('button', { name: 'Se reconnecter' })).not.toBeInTheDocument()
    })

    it('never sends back to a group that does not exist', async () => {
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).serverClose(4404)

      expect(await screen.findByRole('heading', { name: 'Partie introuvable' })).toBeInTheDocument()
      const links = screen.getAllByRole('link').map((link) => link.getAttribute('href'))
      expect(links).toContain('/play')
      expect(links).toContain('/groups')
      expect(links).not.toContain('/groups/null')
    })

    it('keeps the final standings on screen when the finished game closes', async () => {
      renderAt('/live/game-1', signedIn())
      const connection = await lastSocket()
      connection.receive(
        asPlayer({
          status: 'FINISHED',
          round: liveRound({ index: 9, reveal: REVEAL }),
          standings: [liveStanding(1, 'u1', 'Alice', 900)],
        }),
      )
      await screen.findByRole('heading', { name: 'Tu finis 1er !' })
      connection.serverClose(1000)

      expect(screen.getByRole('heading', { name: 'Tu finis 1er !' })).toBeInTheDocument()
    })
  })

  describe('the end', () => {
    const finished = (overrides: Record<string, unknown> = {}) =>
      asPlayer({
        status: 'FINISHED',
        round: liveRound({ index: 9, reveal: REVEAL }),
        standings: [
          liveStanding(1, 'u2', 'Inès', 7180, { color: 'BLUE', correctCount: 8 }),
          liveStanding(2, 'u1', 'Alice', 6420, { correctCount: 7, averageAnswerMs: 6200 }),
          liveStanding(3, 'u3', 'Lina', 5010, { color: 'GREEN' }),
          liveStanding(4, 'u4', 'Hugo', 4260, { color: 'ORANGE' }),
        ],
        ...overrides,
      })

    it('shows the place of the player, the podium and the whole standings', async () => {
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(finished())

      expect(await screen.findByRole('heading', { name: 'Tu finis 2e !' })).toBeInTheDocument()
      expect(screen.getByText('7 justes sur 10 · 6 s par réponse')).toBeInTheDocument()
      expect(rows(screen.getByRole('list', { name: 'Podium' }))).toEqual([
        'IInèsPlace 17 180',
        'AToiPlace 26 420',
        'LLinaPlace 35 010',
      ])
      expect(rows(screen.getByRole('list', { name: 'Suite du classement' }))).toEqual([
        '4HHugo4 260',
      ])
      expect(screen.getByRole('button', { name: 'Partager le classement' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Retour à Jouer' })).toHaveAttribute('href', '/play')
      // Rejouer est à l'hôte.
      expect(
        screen.queryByRole('button', { name: 'Rejouer avec les mêmes joueurs' }),
      ).not.toBeInTheDocument()
    })

    it('throws confetti once, when the standings arrive under the eyes of the player', async () => {
      renderAt('/live/game-1', signedIn())
      const connection = await lastSocket()
      connection.receive(asPlayer({ status: 'REVEAL', round: liveRound({ reveal: REVEAL }) }))
      await screen.findByRole('timer')
      connection.receive(finished())

      const heading = await screen.findByRole('heading', { name: 'Tu finis 2e !' })
      const confetti = heading
        .closest('section')
        ?.querySelectorAll('.motion-safe\\:animate-confetti')
      expect(confetti?.length).toBeGreaterThan(0)
    })

    it('throws none for a finished game opened again', async () => {
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(finished())

      const heading = await screen.findByRole('heading', { name: 'Tu finis 2e !' })
      expect(
        heading.closest('section')?.querySelectorAll('.motion-safe\\:animate-confetti'),
      ).toHaveLength(0)
    })

    it('lets the host play again: the new waiting room opens', async () => {
      const again = codeGame({ id: 'game-2', code: '112233' })
      const fetchMock = stubApi({
        ...BASE,
        'POST /api/v1/live-games/game-1/rematch': { status: 201, body: again },
      })
      const router = renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(finished({ hostId: 'u1' }))

      await userEvent.click(
        await screen.findByRole('button', { name: 'Rejouer avec les mêmes joueurs' }),
      )

      expect(sentRequests(fetchMock).some((sent) => sent.url.endsWith('/rematch'))).toBe(true)
      await waitFor(() => expect(router.state.location.pathname).toBe('/live/game-2'))
      const connection = await lastSocket(2)
      expect(connection.url).toMatch(/\/api\/v1\/live\/game-2$/)
      connection.receive(again)
      expect(await screen.findByText(/^112\s233$/)).toBeInTheDocument()
    })

    it('takes the players who are still there to the new game', async () => {
      const router = renderAt('/live/game-1', signedIn())
      const connection = await lastSocket()
      connection.receive(finished())
      await screen.findByRole('heading', { name: 'Tu finis 2e !' })

      connection.receive(finished({ rematchGameId: 'game-2' }))

      await waitFor(() => expect(router.state.location.pathname).toBe('/live/game-2'))
    })

    it('names the winner on the screen of a host who presented', async () => {
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(
        finished({
          hostId: 'u1',
          settings: {
            questionCount: 10,
            questionSeconds: 20,
            hostPlays: false,
            guestsAllowed: true,
          },
          standings: [liveStanding(1, 'u2', 'Inès', 7180), liveStanding(2, 'u3', 'Lina', 5010)],
        }),
      )

      expect(await screen.findByRole('heading', { name: 'Inès l’emporte !' })).toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Partager le classement' }),
      ).not.toBeInTheDocument()
    })
  })

  describe('a group game', () => {
    it('keeps its own screen, and its way back to the group', async () => {
      renderAt('/live/game-1', signedIn())
      ;(await lastSocket()).receive(
        codeGame({ groupId: 'g1', code: null, settings: null, subjects: ['java'] }),
      )

      expect(await screen.findByRole('heading', { name: 'Partie live : Java' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: '← Le groupe' })).toHaveAttribute(
        'href',
        '/groups/g1',
      )
      expect(screen.getByRole('button', { name: 'Démarrer la partie' })).toBeInTheDocument()
    })
  })
})
