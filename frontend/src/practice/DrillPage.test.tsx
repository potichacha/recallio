import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DrillAnswer } from '../api/drill'
import { fakeSession, renderAt, TEST_PROFILE, TEST_PROGRESS, TEST_SUBJECTS } from '../test/render'
import { saveDrillSettings } from './drillSettings'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

const DRILL = '/practice/drill'
const QUESTIONS = '/api/v1/me/drill/questions'
const CHECKS = '/api/v1/me/drill/checks'
const PAGE_SIZE = 4
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

type Stub = { status?: number; body: unknown }

/** La question numéro `n` du tirage : son premier choix est le bon. */
function question(n: number) {
  return {
    cardId: `card-${n}`,
    type: 'MULTIPLE_CHOICE',
    prompt: `Question numéro ${n} ?`,
    choices: [`Choix juste ${n}`, `Choix faux ${n}`, `Autre choix ${n}`],
    multipleAnswers: false,
    blankCount: 0,
    exercise: null,
    subjectSlug: 'go',
    subjectTitle: 'Go',
    notionSlug: `notion-${n}`,
    notionTitle: `Notion ${n}`,
  }
}

/** La correction que rend le serveur : juste si le premier choix est coché, et lui seul. */
function correction(answer: DrillAnswer, remainingToday?: number): Stub {
  const n = Number(answer.cardId.replace('card-', ''))
  const asked = question(n)
  return {
    body: {
      cardId: answer.cardId,
      correct: answer.selectedChoices?.join() === '0',
      correctChoices: [0],
      blanks: [],
      explanation: `Explication ${n}.`,
      subjectSlug: asked.subjectSlug,
      subjectTitle: asked.subjectTitle,
      notionSlug: asked.notionSlug,
      notionTitle: asked.notionTitle,
      answersToday: n,
      remainingToday,
    },
  }
}

/** Une page du tirage sans fin : quatre questions à partir de `offset`. */
function page(offset: number): Stub {
  return {
    body: {
      questions: Array.from({ length: PAGE_SIZE }, (_, index) => question(offset + index + 1)),
      total: 100,
      nextOffset: offset + PAGE_SIZE,
    },
  }
}

const FREE_USAGE = { day: '2026-12-02', answers: 6, correct: 4, dailyLimit: 20, remaining: 14 }

/**
 * Le faux serveur de la révision intensive : les pages dépendent de l'offset demandé, et chaque réponse envoyée est
 * gardée, pour vérifier ce que l'écran a fait partir.
 */
function stubDrill({
  profile = TEST_PROFILE,
  subjects = TEST_SUBJECTS,
  usage = FREE_USAGE,
  questions = page,
  check = (answer) => correction(answer),
}: {
  profile?: unknown
  subjects?: unknown
  usage?: unknown
  questions?: (offset: number) => Stub
  check?: (answer: DrillAnswer, attempt: number) => Stub
} = {}) {
  const answers: DrillAnswer[] = []
  const fetchMock = vi.fn(async (request: Request) => {
    const { pathname, searchParams } = new URL(request.url)
    const respond = ({ status = 200, body }: Stub) => Response.json(body, { status })
    if (request.method === 'POST' && pathname === CHECKS) {
      const answer = (await request.json()) as DrillAnswer
      answers.push(answer)
      return respond(check(answer, answers.length))
    }
    if (request.method !== 'GET') throw new Error(`Appel non prévu : ${request.method} ${pathname}`)
    if (pathname === QUESTIONS) return respond(questions(Number(searchParams.get('offset'))))
    const stubs: Record<string, unknown> = {
      '/api/v1/me': profile,
      '/api/v1/me/progress': TEST_PROGRESS,
      '/api/v1/subjects': subjects,
      '/api/v1/me/drill/usage': usage,
    }
    if (!(pathname in stubs)) throw new Error(`Appel non prévu : GET ${pathname}`)
    return respond({ body: stubs[pathname] })
  })
  vi.stubGlobal('fetch', fetchMock)
  /** Les pages de questions demandées, par leurs paramètres. */
  const draws = () =>
    fetchMock.mock.calls
      .map(([request]) => new URL(request.url))
      .filter((url) => url.pathname === QUESTIONS)
      .map((url) => url.searchParams)
  return { answers, draws, fetchMock }
}

/** Les réglages d'une séance sur Go, sans « formuler d'abord » : les choix sont là d'emblée. */
const plainSettings = () =>
  saveDrillSettings({ subjects: ['go'], level: 'CONFIRMED', formulateFirst: false })

async function launch() {
  await userEvent.click(await screen.findByRole('button', { name: 'Lancer' }))
}

async function answer(n: number, { right = true } = {}) {
  await userEvent.click(
    await screen.findByRole('radio', { name: right ? `Choix juste ${n}` : `Choix faux ${n}` }),
  )
  await userEvent.click(screen.getByRole('button', { name: 'Valider' }))
}

async function nextQuestion() {
  await userEvent.click(await screen.findByRole('button', { name: 'Question suivante' }))
}

const subject = (name: string) => screen.getByRole('button', { name })

describe('the settings of the intensive review (ADR 0077, 0078)', () => {
  it('offers the subjects, the followed ones first and already chosen, the level and « formuler d’abord »', async () => {
    stubDrill({ profile: { ...TEST_PROFILE, followedSubjects: ['go'] } })
    renderAt(DRILL, signedIn())

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Révision intensive' }),
    ).toBeInTheDocument()
    const subjects = within(await screen.findByRole('group', { name: 'Tes sujets' }))
    expect(subjects.getAllByRole('button').map((chip) => chip.textContent)).toEqual([
      'Go',
      'Java',
      'Rust',
    ])
    expect(subject('Go')).toHaveAttribute('aria-pressed', 'true')
    expect(subject('Java')).toHaveAttribute('aria-pressed', 'false')
    const level = within(screen.getByRole('group', { name: 'Le poste visé' }))
    expect(level.getByRole('button', { name: 'Confirmé' })).toHaveAttribute('aria-pressed', 'true')
    expect(level.getByRole('button', { name: 'Junior' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('switch', { name: 'Formuler d’abord' })).toBeChecked()
  })

  it('takes one subject at least, five at most', async () => {
    const titles = ['Java', 'Go', 'Python', 'C++', 'SQL', 'Docker']
    stubDrill({
      subjects: titles.map((title, index) => ({
        ...TEST_SUBJECTS[0],
        id: title,
        slug: `sujet-${index}`,
        title,
      })),
      profile: { ...TEST_PROFILE, followedSubjects: ['sujet-0'] },
    })
    renderAt(DRILL, signedIn())

    await screen.findByRole('group', { name: 'Tes sujets' })
    for (const title of ['Go', 'Python', 'C++', 'SQL']) await userEvent.click(subject(title))
    // Cinq sujets sont cochés : le sixième ne peut plus l'être.
    expect(subject('Docker')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Lancer' })).toBeEnabled()

    await userEvent.click(subject('SQL'))
    expect(subject('Docker')).toBeEnabled()

    for (const title of ['Java', 'Go', 'Python', 'C++']) await userEvent.click(subject(title))
    expect(screen.getByRole('button', { name: 'Lancer' })).toBeDisabled()
    expect(screen.getByText('Choisis au moins un sujet.')).toBeInTheDocument()
  })

  it('launches with the chosen settings, and remembers them on the device', async () => {
    const { draws } = stubDrill()
    renderAt(DRILL, signedIn())

    await screen.findByRole('group', { name: 'Tes sujets' })
    await userEvent.click(subject('Go'))
    await userEvent.click(screen.getByRole('button', { name: 'Senior' }))
    await userEvent.click(screen.getByRole('switch', { name: 'Formuler d’abord' }))
    await launch()

    await screen.findByRole('heading', { level: 1, name: 'Question 1' })
    const [draw] = draws()
    expect(draw.getAll('subjects')).toEqual(['java', 'go'])
    expect(draw.get('level')).toBe('SENIOR')
    expect(draw.get('offset')).toBe('0')
    expect(Number.isInteger(Number(draw.get('seed')))).toBe(true)
    expect(JSON.parse(localStorage.getItem('recallio.drill') ?? '{}')).toEqual({
      subjects: ['java', 'go'],
      level: 'SENIOR',
      formulateFirst: false,
    })
  })

  it('opens on the last settings, without a subject that is gone', async () => {
    saveDrillSettings({ subjects: ['go', 'retiré'], level: 'JUNIOR', formulateFirst: false })
    stubDrill()
    renderAt(DRILL, signedIn())

    await screen.findByRole('group', { name: 'Tes sujets' })
    expect(subject('Go')).toHaveAttribute('aria-pressed', 'true')
    expect(subject('Java')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Junior' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('switch', { name: 'Formuler d’abord' })).not.toBeChecked()
  })

  it('says what is left today without Plus', async () => {
    stubDrill()
    renderAt(DRILL, signedIn())

    expect(
      await screen.findByText('14 questions gratuites restantes aujourd’hui.'),
    ).toBeInTheDocument()
  })

  it('says nothing of a limit to who has Plus', async () => {
    stubDrill({ usage: { day: '2026-12-02', answers: 40, correct: 31 } })
    renderAt(DRILL, signedIn())

    expect(await screen.findByRole('button', { name: 'Lancer' })).toBeEnabled()
    expect(screen.getByRole('main')).not.toHaveTextContent(/gratuite/)
  })

  it('shows the wall at the daily limit, with no way to launch', async () => {
    stubDrill({ usage: { ...FREE_USAGE, answers: 20, remaining: 0 } })
    renderAt(DRILL, signedIn())

    const wall = await screen.findByRole('status')
    expect(wall).toHaveTextContent('Tu as fait tes 20 questions gratuites d’aujourd’hui.')
    expect(wall).toHaveTextContent('Ça repart demain')
    expect(screen.queryByRole('button', { name: 'Lancer' })).not.toBeInTheDocument()
    // Le mur mène à l'écran « Plus » (ADR 0079), qui lève la limite.
    expect(within(wall).getByRole('link', { name: 'Illimité avec Plus' })).toHaveAttribute(
      'href',
      '/plus',
    )
  })

  it('still opens when the usage of the day does not load', async () => {
    const { fetchMock } = stubDrill()
    const answering = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async (request: Request) =>
      new URL(request.url).pathname === '/api/v1/me/drill/usage'
        ? Response.json({ status: 500 }, { status: 500 })
        : answering(request),
    )
    renderAt(DRILL, signedIn())

    expect(await screen.findByRole('button', { name: 'Lancer' })).toBeEnabled()
  })

  it('invites a visitor to sign in, coming back to the settings', async () => {
    const session = fakeSession()
    renderAt(DRILL, session)

    const main = within(screen.getByRole('main'))
    expect(await main.findByRole('heading', { name: 'Connexion requise' })).toBeInTheDocument()
    await userEvent.click(main.getByRole('button', { name: 'Se connecter' }))
    expect(session.login).toHaveBeenCalledWith(DRILL)
  })
})

describe('a question of the intensive review (ADR 0077, 0078)', () => {
  it('hides the choices until the answer is formulated, and never sends the formulation', async () => {
    const { answers, fetchMock } = stubDrill({
      profile: { ...TEST_PROFILE, followedSubjects: ['go'] },
    })
    renderAt(DRILL, signedIn())
    await launch()

    // La question, son sujet et sa notion, sans ses choix.
    expect(await screen.findByText('Question numéro 1 ?')).toBeInTheDocument()
    expect(screen.getByText('Go · Notion 1')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '3 choix cachés' })).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()

    await userEvent.type(
      screen.getByRole('textbox', { name: 'Ta réponse, avec tes mots' }),
      'Le programme panique.',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Montrer les choix' }))

    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(screen.getByText('Le programme panique.')).toBeInTheDocument()
    await answer(1, { right: false })

    // Après le verdict, la formulation reste à côté de la bonne réponse.
    const verdict = (await screen.findByText('Pas tout à fait')).closest('div.sticky')
    expect(verdict).not.toBeNull()
    const panel = within(verdict as HTMLElement)
    expect(panel.getByText('Ta formulation')).toBeInTheDocument()
    expect(panel.getByText('Le programme panique.')).toBeInTheDocument()
    expect(panel.getByText('La bonne réponse')).toBeInTheDocument()
    expect(panel.getByText('Choix juste 1')).toBeInTheDocument()
    expect(panel.getByText('Explication 1.')).toBeInTheDocument()

    // Seuls la carte et le choix coché sont partis : la formulation ne quitte pas l'appareil.
    expect(answers).toEqual([
      { requestId: expect.stringMatching(UUID), cardId: 'card-1', selectedChoices: [1] },
    ])
    const sent = fetchMock.mock.calls.map(([request]) => decodeURIComponent(request.url))
    expect(sent.join(' ')).not.toContain('panique')
  })

  it('shows the choices at once without « formuler d’abord », and the lesson under a wrong answer', async () => {
    plainSettings()
    stubDrill()
    renderAt(DRILL, signedIn())
    await launch()

    await screen.findByRole('heading', { level: 1, name: 'Question 1' })
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    await answer(1, { right: false })

    const lesson = await screen.findByRole('link', { name: /Revoir la leçon/ })
    expect(lesson).toHaveAttribute('href', '/subjects/go/course/notion-1')
    expect(lesson).toHaveAttribute('target', '_blank')
    expect(screen.getByText('0 juste')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Question suivante' })).toHaveFocus()

    await nextQuestion()
    await answer(2)
    expect(await screen.findByText('Bien joué !')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Revoir la leçon/ })).not.toBeInTheDocument()
    expect(screen.getByText('1 juste')).toBeInTheDocument()
  })

  it('asks for the next page before the questions run out, with the same seed', async () => {
    plainSettings()
    const { draws } = stubDrill()
    renderAt(DRILL, signedIn())
    await launch()

    await answer(1)
    // Quatre questions devant soi : rien n'est encore redemandé.
    expect(draws()).toHaveLength(1)
    await nextQuestion()

    // Il n'en reste que trois : la page suivante part, là où la première s'est arrêtée.
    await waitFor(() => expect(draws()).toHaveLength(2))
    const [first, second] = draws()
    expect(second.get('offset')).toBe('4')
    expect(second.get('seed')).toBe(first.get('seed'))
    expect(second.getAll('subjects')).toEqual(['go'])

    for (const n of [2, 3, 4]) {
      await answer(n)
      await nextQuestion()
    }
    // La cinquième question vient de la deuxième page, sans attente.
    expect(screen.getByRole('heading', { level: 1, name: 'Question 5' })).toBeInTheDocument()
    expect(screen.getByText('Question numéro 5 ?')).toBeInTheDocument()
  })

  it('sends a failed answer again with the same request id, and a new one for the next question', async () => {
    plainSettings()
    const { answers } = stubDrill({
      check: (sent, attempt) =>
        attempt === 1 ? { status: 500, body: { status: 500 } } : correction(sent),
    })
    renderAt(DRILL, signedIn())
    await launch()

    await answer(1)
    const failure = await screen.findByRole('alert')
    expect(failure).toHaveTextContent('La réponse n’a pas pu être corrigée.')
    await userEvent.click(within(failure).getByRole('button', { name: 'Réessayer' }))

    expect(await screen.findByText('Bien joué !')).toBeInTheDocument()
    expect(answers).toHaveLength(2)
    expect(answers[0].requestId).toMatch(UUID)
    expect(answers[1]).toEqual(answers[0])

    await nextQuestion()
    await answer(2)
    await screen.findByText('Bien joué !')
    expect(answers[2].requestId).toMatch(UUID)
    expect(answers[2].requestId).not.toBe(answers[0].requestId)
  })

  it('leads to the summary and its wall when the server refuses an answer at the daily limit', async () => {
    plainSettings()
    stubDrill({
      check: (sent, attempt) =>
        attempt === 1
          ? correction(sent, 5)
          : {
              status: 403,
              body: {
                status: 403,
                code: 'review.drill-daily-limit-reached',
                detail: 'Tu as atteint la limite du jour.',
              },
            },
    })
    renderAt(DRILL, signedIn())
    await launch()

    await answer(1)
    await nextQuestion()
    await answer(2)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Belle séance' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: '1 réponse juste sur 1, soit 100 %' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Tu as fait tes 20 questions gratuites d’aujourd’hui.',
    )
    expect(screen.queryByRole('button', { name: 'Rejouer' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Finir' })).toHaveAttribute('href', '/practice')
  })

  it('counts down the free answers, and ends on the summary after the last one', async () => {
    plainSettings()
    stubDrill({
      usage: { ...FREE_USAGE, answers: 18, remaining: 2 },
      check: (sent, attempt) => correction(sent, 2 - attempt),
    })
    renderAt(DRILL, signedIn())
    await launch()

    expect(
      await screen.findByText('2 questions gratuites restantes aujourd’hui'),
    ).toBeInTheDocument()
    await answer(1)
    expect(await screen.findByText('1 question gratuite restante aujourd’hui')).toBeInTheDocument()
    await nextQuestion()
    await answer(2)

    await userEvent.click(await screen.findByRole('button', { name: 'Voir le bilan' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Ça repart demain')
    expect(screen.queryByRole('button', { name: 'Rejouer' })).not.toBeInTheDocument()
  })

  it('says so when the subjects and the level have no question, and leads back to the settings', async () => {
    plainSettings()
    stubDrill({ questions: () => ({ body: { questions: [], total: 0, nextOffset: 0 } }) })
    renderAt(DRILL, signedIn())
    await launch()

    expect(
      await screen.findByText('Aucune question pour ces sujets et ce poste.'),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Changer les réglages' }))
    expect(await screen.findByRole('button', { name: 'Lancer' })).toBeInTheDocument()
  })

  it('offers to retry when the questions do not load', async () => {
    plainSettings()
    let failing = true
    stubDrill({
      questions: (offset) => (failing ? { status: 500, body: { status: 500 } } : page(offset)),
    })
    renderAt(DRILL, signedIn())
    await launch()

    expect(await screen.findByText('Impossible de charger les questions.')).toBeInTheDocument()
    failing = false
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Question numéro 1 ?')).toBeInTheDocument()
  })
})

describe('the summary of the intensive review (ADR 0078)', () => {
  it('gives the score and each notion, with the lesson of those to rework', async () => {
    plainSettings()
    stubDrill()
    renderAt(DRILL, signedIn())
    await launch()

    await answer(1)
    await nextQuestion()
    await answer(2, { right: false })
    await screen.findByText('Pas tout à fait')
    await userEvent.click(screen.getByRole('button', { name: 'Terminer et voir le bilan' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Séance terminée' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Go · 1 min')).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: '1 réponse juste sur 2, soit 50 %' }),
    ).toBeInTheDocument()

    const toRework = within(screen.getByRole('region', { name: 'À retravailler' }))
    expect(toRework.getByText('Go · Notion 2')).toBeInTheDocument()
    expect(toRework.getByText('0 sur 1')).toBeInTheDocument()
    expect(
      toRework.getByRole('link', { name: 'Revoir la leçon Notion 2 (nouvel onglet)' }),
    ).toHaveAttribute('href', '/subjects/go/course/notion-2')
    const solid = within(screen.getByRole('region', { name: 'Solide' }))
    expect(solid.getByText('Go · Notion 1')).toBeInTheDocument()
    expect(solid.getByText('1 sur 1')).toBeInTheDocument()

    expect(
      screen.getByText('Cet entraînement ne change pas tes révisions du jour.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Finir' })).toHaveAttribute('href', '/practice')
  })

  it('plays again with the same settings and a new seed', async () => {
    plainSettings()
    const { draws } = stubDrill()
    renderAt(DRILL, signedIn())
    await launch()

    await answer(1)
    await screen.findByText('Bien joué !')
    await userEvent.click(screen.getByRole('button', { name: 'Terminer et voir le bilan' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Rejouer' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Question 1' })).toBeInTheDocument()
    expect(screen.getByText('0 juste')).toBeInTheDocument()
    await waitFor(() => expect(draws()).toHaveLength(2))
    const [first, second] = draws()
    expect(second.get('seed')).not.toBe(first.get('seed'))
    expect(second.get('offset')).toBe('0')
    expect(second.getAll('subjects')).toEqual(first.getAll('subjects'))
    expect(second.get('level')).toBe(first.get('level'))
  })

  it('has an empty summary when the session is ended before any answer', async () => {
    plainSettings()
    stubDrill()
    renderAt(DRILL, signedIn())
    await launch()

    await screen.findByText('Question numéro 1 ?')
    await userEvent.click(screen.getByRole('button', { name: 'Terminer et voir le bilan' }))

    expect(await screen.findByText('Tu n’as répondu à aucune question.')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /réponse/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rejouer' })).toBeInTheDocument()
  })
})
