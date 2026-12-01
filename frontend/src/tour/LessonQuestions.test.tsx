import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeSession, renderAt, sentRequests, SIGNED_IN_API, stubApi } from '../test/render'
import { checkpoint, checkResult, TEST_TOUR, tourNotion } from './tourFixtures'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

const QUESTIONS = '/subjects/go/tour/hello-world?step=questions'
const PRACTICE_CHECK = 'POST /api/v1/me/practice/go/hello-world/checks'
const TOUR_CHECK = 'POST /api/v1/me/tour/go/hello-world/checks'

/** La correction d'une question par le serveur, comme la rend l'entraînement (ADR 0038). */
const [TRUE_FALSE, FILL_IN] = checkResult(true).results
const graded = (result: typeof TRUE_FALSE, correct: boolean) => ({
  body: {
    ...result,
    correct,
    blanks: result.blanks.map((blank) => ({ ...blank, correct })),
  },
})

type Responses = Parameters<typeof stubApi>[0]

function lessonApi(extra: Responses = {}): Responses {
  return {
    ...SIGNED_IN_API,
    '/api/v1/subjects/go/tour': { body: TEST_TOUR },
    '/api/v1/subjects/go/tour/hello-world': {
      body: tourNotion('hello-world', 'Le premier programme', 'Le premier programme'),
    },
    '/api/v1/me/tour/go/hello-world': { body: checkpoint() },
    'PUT /api/v1/me/tour/go/last-page': { status: 204, body: null },
    [PRACTICE_CHECK]: graded(TRUE_FALSE, true),
    [TOUR_CHECK]: { body: checkResult(true) },
    ...extra,
  }
}

/** Répond à la première question, le vrai ou faux, puis attend son verdict. */
async function answerTrueFalse(choice: 'Vrai' | 'Faux') {
  await userEvent.click(await screen.findByRole('radio', { name: choice }))
  await userEvent.click(screen.getByRole('button', { name: 'Valider' }))
}

/** Répond à la seconde question, le code à trous. */
async function fillTheBlank(responses: Responses, text: string, correct: boolean) {
  responses[PRACTICE_CHECK] = graded(FILL_IN, correct)
  await userEvent.type(await screen.findByRole('textbox', { name: 'Trou 1' }), text)
  await userEvent.click(screen.getByRole('button', { name: 'Valider' }))
}

describe('the questions of a lesson (ADR 0077)', () => {
  it('asks one question at a time, under the title of the lesson', async () => {
    stubApi(lessonApi())
    renderAt(QUESTIONS, signedIn())

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Le premier programme' }),
    ).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: 'Question 1 sur 2' })).toBeInTheDocument()
    expect(
      screen.getByRole('group', { name: 'Question 1 sur 2 · Vrai ou faux' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Trou 1' })).not.toBeInTheDocument()
    // Rien à valider tant qu'aucune réponse n'est choisie.
    expect(screen.getByRole('button', { name: 'Valider' })).toBeDisabled()
    expect(screen.getByRole('link', { name: 'Quitter la leçon' })).toHaveAttribute(
      'href',
      '/learn?subject=go',
    )
  })

  it('shows the verdict of a right answer in a panel, then moves on to the next question', async () => {
    const fetchMock = stubApi(lessonApi())
    renderAt(QUESTIONS, signedIn())

    await answerTrueFalse('Faux')

    expect(await screen.findByText('Juste !')).toBeInTheDocument()
    expect(screen.getByText(/^Non :/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Valider' })).not.toBeInTheDocument()
    const sent = sentRequests(fetchMock).find((request) =>
      request.url.endsWith('/practice/go/hello-world/checks'),
    )
    expect(await sent?.json()).toEqual({ cardId: 'q1', selectedChoices: [1] })
    // Le focus passe sur le bouton qui mène à la suite.
    const goOn = screen.getByRole('button', { name: 'Continuer' })
    await waitFor(() => expect(goOn).toHaveFocus())

    await userEvent.click(goOn)

    expect(await screen.findByRole('img', { name: 'Question 2 sur 2' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Trou 1' })).toBeInTheDocument()
    expect(screen.queryByText('Juste !')).not.toBeInTheDocument()
  })

  it('shows the verdict of a wrong answer with the right one, and still moves on', async () => {
    stubApi(lessonApi({ [PRACTICE_CHECK]: graded(TRUE_FALSE, false) }))
    renderAt(QUESTIONS, signedIn())

    await answerTrueFalse('Vrai')

    expect(await screen.findByText('Pas tout à fait.')).toBeInTheDocument()
    expect(screen.getByText('Bonne réponse, non cochée')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeInTheDocument()
  })

  it('ends the lesson once every answer is right, and leads back to the path', async () => {
    const responses = lessonApi()
    const fetchMock = stubApi(responses)
    renderAt(QUESTIONS, signedIn())

    await answerTrueFalse('Faux')
    await userEvent.click(await screen.findByRole('button', { name: 'Continuer' }))
    await fillTheBlank(responses, 'main', true)
    await userEvent.click(await screen.findByRole('button', { name: 'Terminer la leçon' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Leçon terminée !' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Le premier programme · Go')).toBeInTheDocument()
    expect(screen.getByText('2 / 2')).toBeInTheDocument()
    // La série du jour, lue dans la progression.
    expect(screen.getByText('jours de série').previousElementSibling).toHaveTextContent('3')
    expect(screen.getByRole('link', { name: 'Continuer' })).toHaveAttribute(
      'href',
      '/learn?subject=go',
    )
    // Toutes les réponses partent ensemble : c'est cette route qui valide la notion dans le Tour.
    const sent = sentRequests(fetchMock).find((request) =>
      request.url.endsWith('/tour/go/hello-world/checks'),
    )
    expect(await sent?.json()).toEqual({
      answers: [
        { cardId: 'q1', selectedChoices: [1] },
        { cardId: 'q2', filledBlanks: ['main'] },
      ],
    })
  })

  it('does not validate the lesson with a wrong answer, and offers its questions again', async () => {
    const responses = lessonApi({
      [PRACTICE_CHECK]: graded(TRUE_FALSE, false),
      [TOUR_CHECK]: {
        body: {
          validated: false,
          results: [{ ...checkResult(false).results[0] }, { ...checkResult(true).results[1] }],
        },
      },
    })
    stubApi(responses)
    renderAt(QUESTIONS, signedIn())

    await answerTrueFalse('Vrai')
    await userEvent.click(await screen.findByRole('button', { name: 'Continuer' }))
    await fillTheBlank(responses, 'main', true)
    await userEvent.click(await screen.findByRole('button', { name: 'Terminer la leçon' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Presque !' })).toBeInTheDocument()
    expect(screen.getByText(/^1 \/ 2 réponses justes\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Revoir la leçon' })).toHaveAttribute(
      'href',
      '/subjects/go/tour/hello-world',
    )

    await userEvent.click(screen.getByRole('button', { name: 'Refaire les questions' }))

    // On repart de la première question, sans réponse cochée.
    expect(await screen.findByRole('img', { name: 'Question 1 sur 2' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Vrai' })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Valider' })).toBeDisabled()
  })

  it('hides the navigation while answering, like a review session', async () => {
    stubApi(lessonApi())
    renderAt(QUESTIONS, signedIn())

    await screen.findByRole('img', { name: 'Question 1 sur 2' })
    await waitFor(() =>
      expect(
        screen.getByRole('navigation', { name: 'Navigation principale', hidden: true }),
      ).toHaveClass('hidden'),
    )
  })

  it('remembers no page while answering, so that the Tour resumes on the page last read', async () => {
    const fetchMock = stubApi(lessonApi())
    renderAt(QUESTIONS, signedIn())

    await screen.findByRole('img', { name: 'Question 1 sur 2' })
    expect(sentRequests(fetchMock).filter((request) => request.method === 'PUT')).toEqual([])
  })

  it('shows the page of the lesson to a visitor, who cannot answer without an account', async () => {
    stubApi({
      '/api/v1/subjects/go/tour': { body: TEST_TOUR },
      '/api/v1/subjects/go/tour/hello-world': {
        body: tourNotion('hello-world', 'Le premier programme', 'Le premier programme'),
      },
    })
    renderAt(QUESTIONS)

    const gate = await screen.findByRole('region', { name: 'Valider la leçon' })
    expect(
      within(gate).getByRole('button', { name: 'Se connecter pour valider' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /^Question/ })).not.toBeInTheDocument()
  })

  it('offers to retry when a verification fails', async () => {
    stubApi(lessonApi({ [PRACTICE_CHECK]: { status: 500, body: { status: 500 } } }))
    renderAt(QUESTIONS, signedIn())

    await answerTrueFalse('Faux')

    expect(await screen.findByRole('alert')).toHaveTextContent('La vérification a échoué.')
    expect(screen.getByRole('button', { name: 'Valider' })).toBeEnabled()
  })
})
