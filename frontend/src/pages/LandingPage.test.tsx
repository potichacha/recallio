import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSession, renderAt, sentRequests, stubApi, TEST_SUBJECTS } from '../test/render'

const card = (overrides: Record<string, unknown>) => ({
  choices: [],
  multipleAnswers: false,
  blankCount: 0,
  exercise: null,
  ...overrides,
})

/** L'essai de Java, le premier sujet publié qui a un Tour : deux questions. */
const TRIAL = {
  questions: [
    {
      notion: 'egalite',
      card: card({
        cardId: 'c1',
        type: 'TRUE_FALSE',
        prompt: '`"a" == new String("a")` vaut `true`.',
        choices: ['Vrai', 'Faux'],
      }),
    },
    {
      notion: 'types',
      card: card({
        cardId: 'c2',
        type: 'TRUE_FALSE',
        prompt: '`int` est un type primitif.',
        choices: ['Vrai', 'Faux'],
      }),
    },
  ],
}

const VISIT = 'POST /api/v1/funnel/visits'

const API = {
  '/api/v1/subjects': { body: TEST_SUBJECTS },
  '/api/v1/subjects/java/trial': { body: TRIAL },
  [VISIT]: { status: 204, body: null },
}

const visits = (fetchMock: ReturnType<typeof stubApi>) =>
  sentRequests(fetchMock).filter(
    (request) => request.method === 'POST' && request.url.endsWith('/api/v1/funnel/visits'),
  )

// Une session de navigateur par test : la visite y est comptée une fois.
beforeEach(() => sessionStorage.clear())

describe('LandingPage (ADR 0058, 0077)', () => {
  it('counts the visit once per browser session (ADR 0064)', async () => {
    const fetchMock = stubApi(API)
    renderAt('/')

    await waitFor(() => expect(visits(fetchMock)).toHaveLength(1))
    // Revenir sur la page publique dans la même session ne compte pas une seconde visite.
    cleanup()
    renderAt('/')
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(visits(fetchMock)).toHaveLength(1)
  })

  it('still counts the visit, and shows the page, when the browser refuses sessionStorage', async () => {
    const refuse = () => {
      throw new DOMException('Le stockage est bloqué.', 'SecurityError')
    }
    vi.stubGlobal('sessionStorage', {
      getItem: refuse,
      setItem: refuse,
      removeItem: refuse,
      clear: () => {},
    })
    const fetchMock = stubApi(API)
    renderAt('/')

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Prêt pour ton entretien technique.',
      }),
    ).toBeInTheDocument()
    await waitFor(() => expect(visits(fetchMock)).toHaveLength(1))
  })

  it('shows the page even when the visit cannot be counted', async () => {
    stubApi({ ...API, [VISIT]: { status: 503, body: { status: 503, title: 'Unavailable' } } })
    renderAt('/')

    expect(await screen.findByRole('link', { name: 'Essayer Java' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('asks a real question at once, corrected by the server, then goes on with the trial', async () => {
    const fetchMock = stubApi({
      ...API,
      'POST /api/v1/subjects/java/trial/egalite/checks': {
        body: { cardId: 'c1', correct: true, correctChoices: [1], blanks: [], explanation: 'Non.' },
      },
    })
    renderAt('/')

    const trial = within(await screen.findByRole('region', { name: 'Essaie tout de suite' }))
    await userEvent.click(await trial.findByRole('radio', { name: /Faux/ }))
    // Où l'on en est dans l'essai, d'après le serveur ; et ce que l'essai garde : rien.
    expect(trial.getByText('1 sur 2')).toBeInTheDocument()
    expect(trial.getByText('Sans compte. Rien n’est enregistré.')).toBeInTheDocument()
    await userEvent.click(trial.getByRole('button', { name: 'Vérifier' }))

    expect(await trial.findByText('Juste !')).toBeInTheDocument()
    const check = sentRequests(fetchMock).find((request) => request.url.endsWith('/checks'))
    expect(await check?.json()).toEqual({ cardId: 'c1', selectedChoices: [1] })

    // L'essai reprend à la deuxième question, la première comptée juste.
    await userEvent.click(trial.getByRole('link', { name: 'Continuer : encore 1 question' }))
    expect(await screen.findByRole('heading', { name: 'Essai : Java' })).toBeInTheDocument()
    expect(screen.getByText('Question 2 sur 2')).toBeInTheDocument()
    expect(screen.getByText('int')).toBeInTheDocument()
  })

  it('still offers the trial of every published subject with a Tour', async () => {
    stubApi(API)
    renderAt('/')

    const trial = within(await screen.findByRole('region', { name: 'Essaie tout de suite' }))
    expect(await trial.findByRole('link', { name: 'Essayer Java' })).toHaveAttribute(
      'href',
      '/try/java',
    )
    expect(trial.getByRole('link', { name: 'Essayer Go' })).toHaveAttribute('href', '/try/go')
    expect(trial.queryByRole('link', { name: 'Essayer Rust' })).not.toBeInTheDocument()
  })

  it('does without the question when the trial is not available', async () => {
    stubApi({
      ...API,
      '/api/v1/subjects/java/trial': {
        status: 429,
        body: { status: 429, code: 'too-many-requests' },
      },
    })
    renderAt('/')

    const trial = within(await screen.findByRole('region', { name: 'Essaie tout de suite' }))
    expect(await trial.findByRole('link', { name: 'Essayer Java' })).toBeInTheDocument()
    expect(trial.queryByRole('button', { name: 'Vérifier' })).not.toBeInTheDocument()
  })

  it('gives the figures of the published catalogue, from the server', async () => {
    stubApi(API)
    renderAt('/')

    // Java et Go, publiés : 20 cartes, 5 notions et 1 exercice chacun ; Rust, en brouillon, ne compte pas.
    const figures = within(await screen.findByRole('list', { name: 'Le catalogue en chiffres' }))
    expect(figures.getByText('40')).toBeInTheDocument()
    expect(figures.getByText('10')).toBeInTheDocument()
    expect(figures.getByText('2')).toBeInTheDocument()
    expect(figures.getByText('exercices de code')).toBeInTheDocument()
  })

  it('tells the three doors, how it works and what there is to learn, under a single main title', async () => {
    stubApi(API)
    renderAt('/')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Prêt pour ton entretien technique.' }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(
      within(screen.getByRole('list', { name: 'Les trois portes' }))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Apprendre', 'S’entraîner', 'Jouer'])
    const doors = within(screen.getByRole('region', { name: 'Trois façons de te préparer' }))
    expect(doors.getAllByRole('heading', { level: 3 }).map((title) => title.textContent)).toEqual([
      'Apprendre',
      'S’entraîner',
      'Jouer',
    ])
    expect(doors.getByRole('link', { name: 'Voir les sujets' })).toHaveAttribute('href', '/learn')
    expect(doors.getByRole('link', { name: 'Voir les jeux' })).toHaveAttribute('href', '/play')
    const steps = within(screen.getByRole('region', { name: 'Comment ça marche' }))
    expect(
      steps.getByRole('heading', { name: '3. La carte revient au bon moment' }),
    ).toBeInTheDocument()
    const subjects = within(await screen.findByRole('region', { name: 'Ce qu’on y apprend' }))
    expect(subjects.getByRole('link', { name: /^Java/ })).toHaveAttribute('href', '/subjects/java')
    // Un sujet en préparation est annoncé, sans lien.
    expect(subjects.getByRole('button', { name: /Rust/ })).toBeInTheDocument()
  })

  it('announces only what exists: no price, and no game without an account', async () => {
    stubApi(API)
    renderAt('/')

    await screen.findByRole('heading', { level: 1 })
    const page = screen.getByRole('main')
    expect(page).not.toHaveTextContent(/€|par mois|abonnement|amis/i)
    // « Sans compte » ne se dit que de l'essai, qui l'est vraiment (ADR 0050).
    const doors = screen.getByRole('region', { name: 'Trois façons de te préparer' })
    expect(doors).not.toHaveTextContent(/sans compte/i)
  })

  it('creates an account from the hero, back to the home page that leads to the first sign-in', async () => {
    stubApi(API)
    const session = fakeSession()
    renderAt('/', session)

    await userEvent.click(await screen.findByRole('button', { name: 'Créer mon compte gratuit' }))
    expect(session.login).toHaveBeenCalledWith('/')
  })
})
