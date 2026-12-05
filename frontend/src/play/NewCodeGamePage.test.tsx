import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { codeGame, FakeWebSocket, lastSocket } from '../test/liveGame'
import {
  fakeSession,
  renderAt,
  sentRequests,
  SIGNED_IN_API,
  stubApi,
  TEST_SUBJECTS,
} from '../test/render'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

/** Six sujets publiés, pour buter sur la limite de cinq, et le brouillon du catalogue des tests. */
const SUBJECTS = [
  ...TEST_SUBJECTS,
  ...['Python', 'Kotlin', 'Docker', 'SQL'].map((title, index) => ({
    ...TEST_SUBJECTS[0],
    id: title.toLowerCase(),
    slug: title.toLowerCase(),
    title,
    position: 40 + index,
  })),
]

const pressed = (name: string) =>
  screen.getByRole('button', { name }).getAttribute('aria-pressed') === 'true'

describe('NewCodeGamePage', () => {
  beforeEach(() => {
    localStorage.clear()
    FakeWebSocket.instances = []
    vi.stubGlobal('WebSocket', FakeWebSocket)
  })

  it('offers the published subjects and the defaults of the server (ADR 0080)', async () => {
    stubApi({ ...SIGNED_IN_API, '/api/v1/subjects': { body: SUBJECTS } })
    renderAt('/play/new', signedIn())

    expect(await screen.findByRole('heading', { name: 'Nouvelle partie' })).toBeInTheDocument()
    const subjects = await screen.findByRole('group', { name: 'Les sujets' })
    // Le sujet suivi est coché d'emblée ; un brouillon n'est pas proposé, même à qui peut le voir.
    expect(pressed('Java')).toBe(true)
    expect(pressed('Go')).toBe(false)
    expect(within(subjects).queryByRole('button', { name: 'Rust' })).not.toBeInTheDocument()
    expect(pressed('10')).toBe(true)
    expect(pressed('20 s')).toBe(true)
    expect(pressed('Je joue')).toBe(true)
    expect(
      within(screen.getByRole('group', { name: 'Questions' }))
        .getAllByRole('button')
        .map((option) => option.textContent),
    ).toEqual(['10', '15', '20'])
    expect(
      within(screen.getByRole('group', { name: 'Temps par question' }))
        .getAllByRole('button')
        .map((option) => option.textContent),
    ).toEqual(['15 s', '20 s', '30 s'])
    expect(screen.getByRole('link', { name: 'J’ai un code, je rejoins' })).toHaveAttribute(
      'href',
      '/play/join',
    )
  })

  it('takes five subjects at most, and one at least', async () => {
    stubApi({ ...SIGNED_IN_API, '/api/v1/subjects': { body: SUBJECTS } })
    renderAt('/play/new', signedIn())
    await screen.findByRole('group', { name: 'Les sujets' })

    for (const title of ['Go', 'Python', 'Kotlin', 'Docker']) {
      await userEvent.click(screen.getByRole('button', { name: title }))
    }
    expect(screen.getByRole('button', { name: 'SQL' })).toBeDisabled()

    for (const title of ['Java', 'Go', 'Python', 'Kotlin', 'Docker']) {
      await userEvent.click(screen.getByRole('button', { name: title }))
    }
    expect(screen.getByText('Choisis au moins un sujet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Créer la partie' })).toBeDisabled()
  })

  it('opens the game with the chosen settings, then shows its waiting room', async () => {
    const opened = codeGame({ id: 'game-9', subjects: ['java', 'go'] })
    const fetchMock = stubApi({
      ...SIGNED_IN_API,
      '/api/v1/subjects': { body: SUBJECTS },
      'POST /api/v1/code-games': { status: 201, body: opened },
    })
    const router = renderAt('/play/new', signedIn())
    await screen.findByRole('group', { name: 'Les sujets' })

    await userEvent.click(screen.getByRole('button', { name: 'Go' }))
    await userEvent.click(screen.getByRole('button', { name: '15' }))
    await userEvent.click(screen.getByRole('button', { name: '30 s' }))
    await userEvent.click(screen.getByRole('button', { name: 'Je présente' }))
    await userEvent.click(screen.getByRole('button', { name: 'Créer la partie' }))

    const request = sentRequests(fetchMock).find((sent) => sent.url.endsWith('/code-games'))
    expect(await request?.json()).toEqual({
      settings: {
        subjects: ['java', 'go'],
        questionCount: 15,
        questionSeconds: 30,
        hostPlays: false,
        // Envoyé même sans y avoir touché : une partie est ouverte aux invités par défaut (ADR 0082).
        guestsAllowed: true,
      },
    })
    ;(await lastSocket()).receive(opened)
    expect(router.state.location.pathname).toBe('/live/game-9')
    expect(await screen.findByText(/^483\s921$/)).toBeInTheDocument()
  })

  it('says why the server refused to open the game', async () => {
    stubApi({
      ...SIGNED_IN_API,
      '/api/v1/subjects': { body: SUBJECTS },
      'POST /api/v1/code-games': {
        status: 409,
        body: {
          code: 'live.too-many-hosted-games',
          detail: 'Tu as déjà trois parties ouvertes : finis-en une avant d’en créer une autre.',
        },
      },
    })
    renderAt('/play/new', signedIn())
    await screen.findByRole('group', { name: 'Les sujets' })

    await userEvent.click(screen.getByRole('button', { name: 'Créer la partie' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Tu as déjà trois parties ouvertes')
  })

  it('opens the game to guests unless the host keeps it to accounts (ADR 0082)', async () => {
    const fetchMock = stubApi({
      ...SIGNED_IN_API,
      '/api/v1/subjects': { body: SUBJECTS },
      'POST /api/v1/code-games': { status: 201, body: codeGame({ id: 'game-9' }) },
    })
    renderAt('/play/new', signedIn())

    const guests = await screen.findByRole('switch', { name: 'Ouverte aux invités' })
    expect(guests).toBeChecked()
    expect(screen.getByText('On rejoint sans compte, avec un pseudo.')).toBeInTheDocument()
    await userEvent.click(guests)
    expect(guests).not.toBeChecked()
    expect(screen.getByText('Il faut un compte pour rejoindre.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Créer la partie' }))

    const request = sentRequests(fetchMock).find((sent) => sent.url.endsWith('/code-games'))
    expect(await request?.json()).toMatchObject({ settings: { guestsAllowed: false } })
  })
})
