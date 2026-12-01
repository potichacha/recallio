import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeSession, renderAt, sentRequests, SIGNED_IN_API, stubApi } from '../test/render'
import { checkpoint, HELLO_CODE, TEST_TOUR, tourNotion } from './tourFixtures'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

const TOUR_API = {
  '/api/v1/subjects/go/tour': { body: TEST_TOUR },
  '/api/v1/subjects/go/tour/hello-world': {
    body: tourNotion('hello-world', 'Le premier programme', 'Le premier programme'),
  },
  '/api/v1/subjects/go/tour/packages-imports': {
    body: tourNotion('packages-imports', 'Packages et imports', 'Packages et imports', 'Les alias'),
  },
  '/api/v1/subjects/go/tour/valeur-zero': {
    body: tourNotion('valeur-zero', 'La valeur zéro', 'La valeur zéro'),
  },
  '/api/v1/me/tour/go/hello-world': { body: checkpoint() },
  '/api/v1/me/tour/go/packages-imports': { body: checkpoint() },
  '/api/v1/me/tour/go/valeur-zero': { body: checkpoint() },
  'PUT /api/v1/me/tour/go/last-page': { status: 204, body: null },
}

/** Un « À toi » sur la page de « hello-world » ; le serveur garde la sortie attendue. */
const TASK = {
  instructions: 'Fais afficher **Salut**.',
  starter: [{ path: 'main.go', content: HELLO_CODE }],
}
const HELLO_PAGES = tourNotion('hello-world', 'Le premier programme', 'Le premier programme')
const HELLO_WITH_TASK = { ...HELLO_PAGES, pages: [{ ...HELLO_PAGES.pages[0], task: TASK }] }

/** Les pages notées pour « Reprendre le Tour ». */
const lastPages = (fetchMock: ReturnType<typeof stubApi>) =>
  sentRequests(fetchMock).filter((request) => request.method === 'PUT')

const COMPLETED = {
  status: 'COMPLETED',
  exitCode: 0,
  stdout: 'Bonjour, Go !\n',
  stderr: '',
  truncated: false,
  message: '',
}

describe('TourNotionPage', () => {
  it('shows the text and the program of the page, then runs it in the sandbox', async () => {
    const fetchMock = stubApi({
      ...SIGNED_IN_API,
      ...TOUR_API,
      'POST /api/v1/playground-runs': { body: COMPLETED },
    })
    renderAt('/subjects/go/tour/hello-world', signedIn())

    expect(await screen.findByRole('heading', { name: 'Le premier programme' })).toBeInTheDocument()
    expect(screen.getByText('Le premier programme', { selector: 'strong' })).toBeInTheDocument()
    expect(await screen.findByText('Go · Premiers pas')).toBeInTheDocument()
    // La progression est celle de la leçon : cette notion n'a qu'une page.
    expect(screen.getByRole('img', { name: 'Page 1 sur 1' })).toBeInTheDocument()
    expect(await screen.findByRole('textbox', { name: 'main.go' })).toHaveTextContent(
      'fmt.Println("Bonjour, Go !")',
    )
    expect(screen.getByRole('link', { name: 'S’entraîner sur cette notion' })).toHaveAttribute(
      'href',
      '/subjects/go/practice/hello-world?from=tour',
    )

    await userEvent.click(screen.getByRole('button', { name: 'Exécuter' }))

    const output = await screen.findByRole('region', { name: 'Sortie du programme' })
    expect(within(output).getByLabelText('Sortie standard')).toHaveTextContent('Bonjour, Go !')
    const run = sentRequests(fetchMock).find((request) =>
      request.url.endsWith('/api/v1/playground-runs'),
    )
    expect(await run?.json()).toEqual({ files: [{ path: 'main.go', content: HELLO_CODE }] })
  })

  it('goes on through the pages of the lesson, then offers the next lesson', async () => {
    stubApi({ ...SIGNED_IN_API, ...TOUR_API })
    renderAt('/subjects/go/tour/packages-imports', signedIn())

    expect(await screen.findByRole('img', { name: 'Page 1 sur 2' })).toBeInTheDocument()
    // Avant la première page d'une leçon, la dernière de la leçon d'avant.
    expect(await screen.findByRole('link', { name: 'Précédent' })).toHaveAttribute(
      'href',
      '/subjects/go/tour/hello-world',
    )
    expect(screen.queryByRole('link', { name: 'Leçon suivante' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Continuer' }))

    expect(await screen.findByRole('heading', { name: 'Les alias' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Page 2 sur 2' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Précédent' })).toHaveAttribute(
      'href',
      '/subjects/go/tour/packages-imports',
    )
    expect(screen.queryByRole('link', { name: 'Continuer' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Leçon suivante' })).toHaveAttribute(
      'href',
      '/subjects/go/tour/valeur-zero',
    )
  })

  it('quits the lesson for the path', async () => {
    stubApi({ ...SIGNED_IN_API, ...TOUR_API })
    renderAt('/subjects/go/tour/hello-world', signedIn())

    expect(await screen.findByRole('link', { name: 'Quitter la leçon' })).toHaveAttribute(
      'href',
      '/learn?subject=go',
    )
    expect(screen.getByRole('link', { name: 'Sommaire du Tour' })).toHaveAttribute(
      'href',
      '/subjects/go/tour',
    )
  })

  it('quits the lesson for the outline of the Tour without an account', async () => {
    stubApi(TOUR_API)
    renderAt('/subjects/go/tour/hello-world')

    expect(await screen.findByRole('link', { name: 'Quitter la leçon' })).toHaveAttribute(
      'href',
      '/subjects/go/tour',
    )
  })

  it('hides the navigation on a phone while the lesson is read', async () => {
    stubApi({ ...SIGNED_IN_API, ...TOUR_API })
    renderAt('/subjects/go/tour/hello-world', signedIn())

    await screen.findByRole('heading', { name: 'Le premier programme' })
    await waitFor(() =>
      expect(
        screen.getByRole('navigation', { name: 'Navigation principale', hidden: true }),
      ).toHaveClass('hidden'),
    )
  })

  it('puts the program back as the page gave it', async () => {
    stubApi({ ...SIGNED_IN_API, ...TOUR_API, 'POST /api/v1/playground-runs': { body: COMPLETED } })
    renderAt('/subjects/go/tour/hello-world', signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Exécuter' }))
    expect(await screen.findByRole('region', { name: 'Sortie du programme' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Réinitialiser' }))

    expect(screen.queryByRole('region', { name: 'Sortie du programme' })).not.toBeInTheDocument()
    expect(await screen.findByRole('textbox', { name: 'main.go' })).toHaveTextContent(
      'fmt.Println("Bonjour, Go !")',
    )
  })

  it('leads back to the outline from the last page', async () => {
    stubApi({ ...SIGNED_IN_API, ...TOUR_API })
    renderAt('/subjects/go/tour/valeur-zero', signedIn())

    expect(await screen.findByRole('link', { name: 'Retour au sommaire' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Leçon suivante' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Retour au sommaire' })).toHaveAttribute(
      'href',
      '/subjects/go/tour',
    )
    const exercises = screen.getByRole('region', {
      name: 'Exercices du chapitre Variables, types et constantes',
    })
    expect(
      within(exercises).getByRole('link', { name: 'Écris Zero, qui renvoie la valeur zéro' }),
    ).toHaveAttribute('href', '/subjects/go/practice/valeur-zero?from=tour&card=ex1')
  })

  it('checks the program of an « À toi » on the server, which keeps the expected output', async () => {
    const fetchMock = stubApi({
      ...SIGNED_IN_API,
      ...TOUR_API,
      '/api/v1/subjects/go/tour/hello-world': { body: HELLO_WITH_TASK },
      'POST /api/v1/me/tour/go/hello-world/tasks': { body: { passed: true, run: COMPLETED } },
    })
    renderAt('/subjects/go/tour/hello-world', signedIn())

    const task = await screen.findByRole('region', { name: 'À toi' })
    expect(within(task).getByText('Salut', { selector: 'strong' })).toBeInTheDocument()
    await userEvent.click(within(task).getByRole('button', { name: 'Vérifier mon programme' }))

    expect(await within(task).findByText('Bravo : c’est la sortie attendue !')).toBeInTheDocument()
    const sent = sentRequests(fetchMock).find((request) => request.url.endsWith('/tasks'))
    expect(await sent?.json()).toEqual({
      page: 1,
      files: [{ path: 'main.go', content: HELLO_CODE }],
    })
  })

  it('says when the output of an « À toi » is not the expected one yet', async () => {
    stubApi({
      ...SIGNED_IN_API,
      ...TOUR_API,
      '/api/v1/subjects/go/tour/hello-world': { body: HELLO_WITH_TASK },
      'POST /api/v1/me/tour/go/hello-world/tasks': {
        body: { passed: false, run: { ...COMPLETED, stdout: 'Bonjour\n' } },
      },
    })
    renderAt('/subjects/go/tour/hello-world', signedIn())

    const task = await screen.findByRole('region', { name: 'À toi' })
    await userEvent.click(within(task).getByRole('button', { name: 'Vérifier mon programme' }))

    expect(
      await within(task).findByText('Pas encore : la sortie ne correspond pas à celle attendue.'),
    ).toBeInTheDocument()
    expect(within(task).getByLabelText('Sortie standard')).toHaveTextContent('Bonjour')
  })

  it('asks a visitor to sign in before checking an « À toi »', async () => {
    stubApi({ ...TOUR_API, '/api/v1/subjects/go/tour/hello-world': { body: HELLO_WITH_TASK } })
    const session = fakeSession()
    renderAt('/subjects/go/tour/hello-world', session)

    const task = await screen.findByRole('region', { name: 'À toi' })
    await userEvent.click(within(task).getByRole('button', { name: 'Se connecter pour vérifier' }))

    expect(session.login).toHaveBeenCalledWith('/subjects/go/tour/hello-world')
  })

  it('remembers each page that a signed-in user opens, to resume there from the outline', async () => {
    const fetchMock = stubApi({ ...SIGNED_IN_API, ...TOUR_API })
    renderAt('/subjects/go/tour/packages-imports', signedIn())

    await userEvent.click(await screen.findByRole('link', { name: 'Continuer' }))
    expect(await screen.findByRole('heading', { name: 'Les alias' })).toBeInTheDocument()

    await waitFor(() => expect(lastPages(fetchMock)).toHaveLength(2))
    expect(await Promise.all(lastPages(fetchMock).map((request) => request.json()))).toEqual([
      { notion: 'packages-imports', page: 1 },
      { notion: 'packages-imports', page: 2 },
    ])
  })

  it('remembers no page for a visitor', async () => {
    const fetchMock = stubApi(TOUR_API)
    renderAt('/subjects/go/tour/packages-imports')

    // Une fois sur la page suivante, la première a fini de s'afficher : elle aurait déjà noté sa place.
    await userEvent.click(await screen.findByRole('link', { name: 'Continuer' }))
    expect(await screen.findByRole('heading', { name: 'Les alias' })).toBeInTheDocument()

    expect(lastPages(fetchMock)).toHaveLength(0)
  })

  it('asks a visitor to sign in before running the program', async () => {
    stubApi(TOUR_API)
    const session = fakeSession()
    renderAt('/subjects/go/tour/hello-world', session)

    await userEvent.click(await screen.findByRole('button', { name: 'Se connecter pour exécuter' }))

    expect(session.login).toHaveBeenCalledWith('/subjects/go/tour/hello-world')
    expect(screen.queryByRole('button', { name: 'Exécuter' })).not.toBeInTheDocument()
  })

  it('shows the compilation errors, and why a run could not happen', async () => {
    const responses: Parameters<typeof stubApi>[0] = {
      ...SIGNED_IN_API,
      ...TOUR_API,
      'POST /api/v1/playground-runs': {
        body: {
          ...COMPLETED,
          status: 'COMPILATION_ERROR',
          stdout: '',
          message: 'main.go:4:2: declared and not used: x',
        },
      },
    }
    stubApi(responses)
    renderAt('/subjects/go/tour/hello-world', signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Exécuter' }))
    expect(await screen.findByText('Le code ne compile pas.')).toBeInTheDocument()
    expect(screen.getByText('main.go:4:2: declared and not used: x')).toBeInTheDocument()

    responses['POST /api/v1/playground-runs'] = {
      status: 503,
      body: {
        status: 503,
        code: 'review.runner-unavailable',
        detail: 'L’exécution du code est indisponible pour l’instant.',
      },
    }
    await userEvent.click(screen.getByRole('button', { name: 'Exécuter' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'L’exécution du code est indisponible pour l’instant.',
    )
  })

  // Les questions elles-mêmes, une à la fois, sont dans LessonQuestions.test.tsx.
  it('leads to the questions of the lesson from its last page', async () => {
    stubApi({ ...SIGNED_IN_API, ...TOUR_API })
    renderAt('/subjects/go/tour/hello-world', signedIn())

    const gate = await screen.findByRole('region', { name: 'Valider la leçon' })
    expect(await within(gate).findByText(/^2 questions, une à la fois\./)).toBeInTheDocument()
    expect(within(gate).getByRole('link', { name: 'Passer aux questions' })).toHaveAttribute(
      'href',
      '/subjects/go/tour/hello-world?step=questions',
    )
  })

  it('keeps the questions for the last page of a lesson', async () => {
    stubApi({ ...SIGNED_IN_API, ...TOUR_API })
    renderAt('/subjects/go/tour/packages-imports', signedIn())

    expect(await screen.findByRole('heading', { name: 'Packages et imports' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Valider la leçon' })).not.toBeInTheDocument()
  })

  it('says when the lesson is already validated, and lets its questions be done again', async () => {
    stubApi({
      ...SIGNED_IN_API,
      ...TOUR_API,
      '/api/v1/me/tour/go/hello-world': { body: checkpoint(true) },
    })
    renderAt('/subjects/go/tour/hello-world', signedIn())

    const gate = await screen.findByRole('region', { name: 'Valider la leçon' })
    expect(await within(gate).findByRole('status')).toHaveTextContent('Leçon validée !')
    expect(within(gate).getByRole('link', { name: 'Refaire les questions' })).toHaveAttribute(
      'href',
      '/subjects/go/tour/hello-world?step=questions',
    )
  })

  it('asks a visitor to sign in to validate the lesson', async () => {
    stubApi(TOUR_API)
    const session = fakeSession()
    renderAt('/subjects/go/tour/hello-world', session)

    await userEvent.click(await screen.findByRole('button', { name: 'Se connecter pour valider' }))

    expect(session.login).toHaveBeenCalledWith('/subjects/go/tour/hello-world')
  })

  it('shows a not-found page for a notion outside the Tour', async () => {
    stubApi({
      '/api/v1/subjects/go/tour': { body: TEST_TOUR },
      '/api/v1/subjects/go/tour/inconnue': {
        status: 404,
        body: { status: 404, code: 'content.tour-notion-not-found' },
      },
    })
    renderAt('/subjects/go/tour/inconnue')

    expect(await screen.findByRole('heading', { name: 'Page introuvable' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Retour au sommaire du Tour' })).toHaveAttribute(
      'href',
      '/subjects/go/tour',
    )
  })

  it('lets the reader test themselves on the last page, each answer graded by the server', async () => {
    const fetchMock = stubApi({
      ...SIGNED_IN_API,
      ...TOUR_API,
      '/api/v1/me/practice/go/valeur-zero': {
        body: {
          notionTitle: 'La valeur zéro',
          cards: [
            {
              cardId: 'c1',
              type: 'FLASHCARD',
              prompt: 'Que vaut un `int` jamais affecté ?',
              choices: ['`0`', '`nil`', 'Rien : le code ne compile pas'],
              multipleAnswers: false,
              blankCount: 0,
              exercise: null,
            },
          ],
        },
      },
      'POST /api/v1/me/practice/go/valeur-zero/checks': {
        body: {
          cardId: 'c1',
          correct: true,
          correctChoices: [0],
          blanks: [],
          explanation: 'Sa valeur zéro.',
        },
      },
    })
    renderAt('/subjects/go/tour/valeur-zero', signedIn())

    const test = await screen.findByRole('region', { name: 'Teste-toi' })
    expect(test).toHaveTextContent('Que vaut un int jamais affecté ?')
    // Sur un téléphone, le programme que le cours annonce vient avant les questions : c'est l'ordre du document.
    const program = screen.getByRole('region', { name: 'Programme' })
    expect(program.compareDocumentPosition(test) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Plus de carte à retourner : chaque question a ses choix (ADR 0063).
    expect(within(test).queryByRole('button', { name: 'Voir la réponse' })).not.toBeInTheDocument()
    await userEvent.click(within(test).getByRole('radio', { name: '0' }))
    await userEvent.click(within(test).getByRole('button', { name: 'Vérifier' }))

    expect(await within(test).findByText('Juste !')).toBeInTheDocument()
    const post = sentRequests(fetchMock).find((request) => request.method === 'POST')
    const body = await post?.json()
    expect(body.selectedChoices).toEqual([0])
  })
})
