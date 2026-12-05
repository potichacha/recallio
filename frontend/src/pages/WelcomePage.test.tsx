import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { dayFromToday } from '../components/interviewDate'
import {
  fakeSession,
  renderAt,
  sentRequests,
  SIGNED_IN_API,
  stubApi,
  TEST_PROFILE,
  TEST_SUBJECTS,
} from '../test/render'

const NEW_USER = { ...TEST_PROFILE, followedSubjects: [], tracks: {} }
const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

/** « Programmer de zéro », une fois publié : il ouvre le premier but. */
const BEGINNER = {
  ...TEST_SUBJECTS[0],
  id: 'programmer-de-zero',
  slug: 'programmer-de-zero',
  title: 'Programmer de zéro',
  category: 'FUNDAMENTALS',
}

const INTERVIEW = /Je prépare un entretien/
const LANGUAGE = /J’apprends un autre langage/
const BEGINNER_GOAL = /Je débute/

/** Choisit un but, puis passe à l'écran suivant. */
async function chooseGoal(goal: RegExp) {
  await userEvent.click(await screen.findByRole('radio', { name: goal }))
  await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
}

/** Choisit un sujet, puis passe à l'écran suivant. */
async function chooseSubject(subject: RegExp) {
  await userEvent.click(screen.getByRole('radio', { name: subject }))
  await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
}

describe('WelcomePage', () => {
  it('leads a user who follows no subject to the question of their goal', async () => {
    stubApi({
      ...SIGNED_IN_API,
      '/api/v1/me': { body: NEW_USER },
      '/api/v1/subjects': { body: TEST_SUBJECTS },
    })

    const router = renderAt('/', signedIn())

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Qu’est-ce qui t’amène ?' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/welcome')
  })

  it('asks one thing per screen, says where one is, and goes back without losing a choice', async () => {
    stubApi({
      ...SIGNED_IN_API,
      '/api/v1/me': { body: NEW_USER },
      '/api/v1/subjects': { body: TEST_SUBJECTS },
    })
    renderAt('/welcome', signedIn())

    // Le premier écran : le but, et rien d'autre. Pas de retour : il n'y a rien avant.
    const goOn = await screen.findByRole('button', { name: 'Continuer' })
    expect(goOn).toBeDisabled()
    expect(screen.getByRole('img', { name: 'Étape 1 sur 3' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Retour' })).not.toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /Go/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: INTERVIEW }))
    expect(
      screen.getByText(
        'Après le sujet, tu pourras donner la date de ton entretien : on en fera un plan.',
      ),
    ).toBeInTheDocument()
    await userEvent.click(goOn)

    // Le deuxième : le sujet. Le titre du nouvel écran reçoit le focus.
    expect(screen.getByRole('heading', { level: 1, name: 'Sur quel sujet ?' })).toHaveFocus()
    expect(screen.getByRole('img', { name: 'Étape 2 sur 3' })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: INTERVIEW })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeDisabled()
    await chooseSubject(/Go/)
    expect(screen.getByRole('img', { name: 'Étape 3 sur 3' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Ton entretien, c’est pour quand ?' }),
    ).toBeInTheDocument()

    // Retour : le sujet choisi est toujours coché, puis le but.
    await userEvent.click(screen.getByRole('button', { name: 'Retour' }))
    expect(screen.getByRole('radio', { name: /Go/ })).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Retour' }))
    expect(screen.getByRole('radio', { name: INTERVIEW })).toBeChecked()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it('sends who prepares an interview to the length of their first session', async () => {
    const following = { ...NEW_USER, followedSubjects: ['go'] }
    const fetchMock = stubApi({
      ...SIGNED_IN_API,
      '/api/v1/me': { body: NEW_USER },
      '/api/v1/subjects': { body: TEST_SUBJECTS },
      'PUT /api/v1/me/followed-subjects': { body: following },
    })
    const router = renderAt('/welcome', signedIn())

    await chooseGoal(INTERVIEW)
    // Rust est en brouillon : il n'est pas proposé.
    expect(screen.queryByRole('radio', { name: /Rust/ })).not.toBeInTheDocument()
    await chooseSubject(/Go/)
    // Rien n'est enregistré avant le dernier écran.
    expect(sentRequests(fetchMock).some((request) => request.method === 'PUT')).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'C’est parti' }))

    expect(await screen.findByRole('heading', { name: 'Réviser Go' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?subject=go')
    const put = sentRequests(fetchMock).find((request) => request.method === 'PUT')
    expect(await put?.json()).toEqual({ subjects: ['go'] })
  })

  it('sends the date of the interview once the subject is followed, if given (ADR 0066)', async () => {
    const date = dayFromToday(30)
    const following = { ...NEW_USER, followedSubjects: ['go'] }
    const fetchMock = stubApi({
      ...SIGNED_IN_API,
      '/api/v1/me': { body: NEW_USER },
      '/api/v1/subjects': { body: TEST_SUBJECTS },
      'PUT /api/v1/me/followed-subjects': { body: following },
      'PUT /api/v1/me/interviews/go': { body: {} },
    })
    renderAt('/welcome', signedIn())

    await chooseGoal(INTERVIEW)
    await chooseSubject(/Go/)
    const field = screen.getByLabelText(/Ton entretien est prévu le…/)
    expect(field).toHaveAttribute('min', dayFromToday(1))
    expect(field).toHaveAccessibleDescription(/Tu pourras la donner plus tard\./)
    await userEvent.type(field, date)
    await userEvent.click(screen.getByRole('button', { name: 'C’est parti' }))

    expect(await screen.findByRole('heading', { name: 'Réviser Go' })).toBeInTheDocument()
    const puts = sentRequests(fetchMock).filter((request) => request.method === 'PUT')
    expect(puts.map((request) => new URL(request.url).pathname)).toEqual([
      '/api/v1/me/followed-subjects',
      '/api/v1/me/interviews/go',
    ])
    expect(await puts[1].json()).toEqual({ date })
  })

  it('asks the date of the interview only to who prepares one, and sends none when left empty', async () => {
    const following = { ...NEW_USER, followedSubjects: ['go'] }
    const fetchMock = stubApi({
      ...SIGNED_IN_API,
      '/api/v1/me': { body: NEW_USER },
      '/api/v1/subjects': { body: TEST_SUBJECTS },
      'PUT /api/v1/me/followed-subjects': { body: following },
    })
    renderAt('/welcome', signedIn())

    await chooseGoal(LANGUAGE)
    await chooseSubject(/Go/)
    expect(screen.queryByLabelText(/Ton entretien est prévu le…/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retour' }))
    await userEvent.click(screen.getByRole('button', { name: 'Retour' }))
    await chooseGoal(INTERVIEW)
    await chooseSubject(/Go/)
    await userEvent.click(screen.getByRole('button', { name: 'C’est parti' }))

    expect(await screen.findByRole('heading', { name: 'Réviser Go' })).toBeInTheDocument()
    expect(sentRequests(fetchMock).some((request) => request.url.includes('/interviews/'))).toBe(
      false,
    )
  })

  it('arrives anyway when the date of the interview is refused', async () => {
    const following = { ...NEW_USER, followedSubjects: ['go'] }
    stubApi({
      ...SIGNED_IN_API,
      '/api/v1/me': { body: NEW_USER },
      '/api/v1/subjects': { body: TEST_SUBJECTS },
      'PUT /api/v1/me/followed-subjects': { body: following },
      'PUT /api/v1/me/interviews/go': {
        status: 422,
        body: { status: 422, code: 'interview.no-essential-notions', detail: 'Pas de plan.' },
      },
    })
    const router = renderAt('/welcome', signedIn())

    await chooseGoal(INTERVIEW)
    await chooseSubject(/Go/)
    await userEvent.type(screen.getByLabelText(/Ton entretien est prévu le…/), dayFromToday(30))
    await userEvent.click(screen.getByRole('button', { name: 'C’est parti' }))

    expect(await screen.findByRole('heading', { name: 'Réviser Go' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?subject=go')
  })

  it('stays on the screen and says so when the choice cannot be saved', async () => {
    stubApi({
      ...SIGNED_IN_API,
      '/api/v1/me': { body: NEW_USER },
      '/api/v1/subjects': { body: TEST_SUBJECTS },
      'PUT /api/v1/me/followed-subjects': { status: 503, body: { status: 503 } },
    })
    const router = renderAt('/welcome', signedIn())

    await chooseGoal(INTERVIEW)
    await chooseSubject(/Go/)
    await userEvent.click(screen.getByRole('button', { name: 'C’est parti' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ton choix n’a pas pu être enregistré. Réessaie.',
    )
    expect(router.state.location.pathname).toBe('/welcome')
  })

  it('sends who knows another language to the Tour of the new one, on the learning track', async () => {
    const following = { ...NEW_USER, followedSubjects: ['java'] }
    const fetchMock = stubApi({
      ...SIGNED_IN_API,
      '/api/v1/me': { body: NEW_USER },
      '/api/v1/subjects': { body: TEST_SUBJECTS },
      'PUT /api/v1/me/followed-subjects': { body: following },
      'PUT /api/v1/me/followed-subjects/java/track': {
        body: { ...following, tracks: { java: 'LEARN' } },
      },
      '/api/v1/subjects/java/tour': { status: 404, body: { status: 404 } },
    })
    const router = renderAt('/welcome', signedIn())

    await chooseGoal(LANGUAGE)
    expect(
      screen.getByRole('heading', { level: 1, name: 'Quel langage veux-tu apprendre ?' }),
    ).toBeInTheDocument()
    await chooseSubject(/Java/)
    await userEvent.click(screen.getByRole('button', { name: 'Commencer le Tour' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/subjects/java/tour'))
    const track = sentRequests(fetchMock).find((request) => request.url.endsWith('/track'))
    expect(await track?.json()).toEqual({ track: 'LEARN' })
  })

  it('lets who knows another language take the level check first (ADR 0068)', async () => {
    const following = { ...NEW_USER, followedSubjects: ['go'] }
    const fetchMock = stubApi({
      ...SIGNED_IN_API,
      '/api/v1/me': { body: NEW_USER },
      '/api/v1/subjects': { body: TEST_SUBJECTS },
      'PUT /api/v1/me/followed-subjects': { body: following },
      'PUT /api/v1/me/followed-subjects/go/track': {
        body: { ...following, tracks: { go: 'LEARN' } },
      },
      '/api/v1/me/level-checks/go': { status: 404, body: { status: 404 } },
    })
    const router = renderAt('/welcome', signedIn())

    await chooseGoal(LANGUAGE)
    // Le choix vient une fois le langage choisi.
    expect(
      screen.queryByRole('button', { name: 'Passer le test de niveau' }),
    ).not.toBeInTheDocument()
    await chooseSubject(/Go/)
    expect(
      screen.getByRole('heading', { level: 1, name: 'Tu as déjà des bases ?' }),
    ).toBeInTheDocument()
    const levelCheck = screen.getByRole('button', { name: 'Passer le test de niveau' })
    expect(levelCheck).toHaveAccessibleDescription('si tu as déjà des bases')
    expect(screen.queryByRole('button', { name: 'C’est parti' })).not.toBeInTheDocument()
    await userEvent.click(levelCheck)

    await waitFor(() => expect(router.state.location.pathname).toBe('/subjects/go/level-check'))
    const track = sentRequests(fetchMock).find((request) => request.url.endsWith('/track'))
    expect(await track?.json()).toEqual({ track: 'LEARN' })
  })

  it('offers the level check to who knows another language only', async () => {
    stubApi({
      ...SIGNED_IN_API,
      '/api/v1/me': { body: NEW_USER },
      '/api/v1/subjects': { body: [...TEST_SUBJECTS, BEGINNER] },
    })
    renderAt('/welcome', signedIn())

    await chooseGoal(INTERVIEW)
    await chooseSubject(/Go/)
    expect(screen.getByRole('button', { name: 'C’est parti' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /test de niveau/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retour' }))
    await userEvent.click(screen.getByRole('button', { name: 'Retour' }))
    await chooseGoal(BEGINNER_GOAL)
    expect(screen.getByRole('button', { name: 'C’est parti' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /test de niveau/ })).not.toBeInTheDocument()
  })

  it('offers to start from scratch only once « Programmer de zéro » is open', async () => {
    stubApi({
      ...SIGNED_IN_API,
      '/api/v1/me': { body: NEW_USER },
      '/api/v1/subjects': { body: TEST_SUBJECTS },
    })
    renderAt('/welcome', signedIn())

    expect(await screen.findByRole('radio', { name: LANGUAGE })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: BEGINNER_GOAL })).not.toBeInTheDocument()
  })

  it('starts from scratch in the Tour of « Programmer de zéro », without asking a subject', async () => {
    const following = { ...NEW_USER, followedSubjects: ['programmer-de-zero'] }
    const fetchMock = stubApi({
      ...SIGNED_IN_API,
      '/api/v1/me': { body: NEW_USER },
      '/api/v1/subjects': { body: [...TEST_SUBJECTS, BEGINNER] },
      'PUT /api/v1/me/followed-subjects': { body: following },
      'PUT /api/v1/me/followed-subjects/programmer-de-zero/track': { body: following },
      '/api/v1/subjects/programmer-de-zero/tour': { status: 404, body: { status: 404 } },
    })
    const router = renderAt('/welcome', signedIn())

    await chooseGoal(BEGINNER_GOAL)
    // Deux écrans seulement : le sujet de qui débute est tout trouvé.
    expect(screen.getByRole('img', { name: 'Étape 2 sur 2' })).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'C’est parti' }))

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/subjects/programmer-de-zero/tour'),
    )
    const put = sentRequests(fetchMock).find((request) => request.method === 'PUT')
    expect(await put?.json()).toEqual({ subjects: ['programmer-de-zero'] })
  })
})
