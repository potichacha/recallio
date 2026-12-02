import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import {
  fakeSession,
  renderAt,
  sentRequests,
  SIGNED_IN_API,
  stubApi,
  TEST_SUBJECTS,
} from '../test/render'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

const CODE = 'K7QW2-M9XDF-4TLPA-8RBNC-H3VYE'
const CHECKS = 'POST /api/v1/me/plus/access-code-checks'
const REDEMPTIONS = 'POST /api/v1/me/plus/redemptions'
const PLUS = '/api/v1/me/plus'
const USAGE = '/api/v1/me/drill/usage'

const ACTIVE_PLUS = { active: true, endsAt: '2027-03-03T12:00:00Z', daysLeft: 90 }
const OFFER = { body: { plusDays: 90 } }
const REDEMPTION = { status: 201, body: { plusDays: 90, plus: ACTIVE_PLUS } }

const problem = (status: number, code: string) => ({
  status,
  body: { status, code, title: 'Refus', detail: 'Le détail du serveur.' },
})
const INVALID = problem(422, 'entitlement.access-code-invalid')
const ALREADY_REDEEMED = problem(409, 'entitlement.access-code-already-redeemed')
const TOO_MANY_ATTEMPTS = problem(429, 'entitlement.too-many-code-attempts')

type Responses = Parameters<typeof stubApi>[0]

/** Le faux serveur : un compte sans Plus, et ce que les deux routes des codes répondent. */
function stubCodes(responses: Responses = {}) {
  const all: Responses = {
    ...SIGNED_IN_API,
    [CHECKS]: OFFER,
    [REDEMPTIONS]: REDEMPTION,
    ...responses,
  }
  return { fetchMock: stubApi(all), responses: all }
}

const field = () => screen.findByRole('textbox', { name: 'Ton code' })

/** Les requêtes parties vers une route des codes, avec le code que chacune portait. */
async function sentCodes(fetchMock: ReturnType<typeof stubApi>, path: string) {
  const requests = sentRequests(fetchMock).filter(
    (request) => request.method === 'POST' && new URL(request.url).pathname === path,
  )
  return Promise.all(
    requests.map(async (request) => ((await request.json()) as { code: string }).code),
  )
}

const posts = (fetchMock: ReturnType<typeof stubApi>) =>
  sentRequests(fetchMock).filter((request) => request.method === 'POST')

describe('entering an access code (ADR 0079)', () => {
  it('forms the groups while the code is typed, and sends nothing on a keystroke', async () => {
    const { fetchMock } = stubCodes()
    renderAt('/plus/code', signedIn())

    const input = await field()
    await userEvent.type(input, 'k7qw2 m9xdf-4t')

    expect(input).toHaveValue('K7QW2-M9XDF-4T')
    expect(input).toHaveAccessibleDescription(
      /^Tu peux le coller : les tirets et les minuscules ne comptent pas\.\s*$/,
    )
    expect(posts(fetchMock)).toEqual([])
  })

  it('keeps a code that has not the shape of one away from the server, where a miss counts', async () => {
    const { fetchMock } = stubCodes()
    renderAt('/plus/code', signedIn())

    await userEvent.type(await field(), 'k7qw2')
    await userEvent.click(screen.getByRole('button', { name: 'Vérifier le code' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Il manque 20 caractères : un code en a 25.',
    )
    expect(await field()).toBeInvalid()
    expect(posts(fetchMock)).toEqual([])
  })

  it('checks a complete code on demand, then says what it gives before using it', async () => {
    const { fetchMock } = stubCodes()
    renderAt('/plus/code', signedIn())

    await userEvent.type(await field(), 'k7qw2m9xdf4tlpa8rbnch3vye')
    expect(posts(fetchMock)).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Vérifier le code' }))

    const offer = await screen.findByRole('status')
    await waitFor(() => expect(offer).toHaveTextContent('Code valide'))
    expect(within(offer).getByRole('heading', { level: 2 })).toHaveTextContent(
      '90 jours de Plus offerts',
    )
    expect(screen.getByRole('button', { name: 'Activer mes 90 jours' })).toBeInTheDocument()
    expect(await sentCodes(fetchMock, '/api/v1/me/plus/access-code-checks')).toEqual([CODE])
    // Vérifier n'utilise pas le code.
    expect(await sentCodes(fetchMock, '/api/v1/me/plus/redemptions')).toEqual([])
  })

  it('checks a complete code as soon as it is pasted, whatever its dashes and its case', async () => {
    const { fetchMock } = stubCodes()
    renderAt('/plus/code', signedIn())

    const input = await field()
    await userEvent.click(input)
    await userEvent.paste('  k7qw2 m9xdf–4tlpa 8rbnc h3vye\n')

    expect(input).toHaveValue(CODE)
    expect(await screen.findByRole('button', { name: 'Activer mes 90 jours' })).toBeInTheDocument()
    expect(await sentCodes(fetchMock, '/api/v1/me/plus/access-code-checks')).toEqual([CODE])
  })

  it('does not check a pasted piece of a code', async () => {
    const { fetchMock } = stubCodes()
    renderAt('/plus/code', signedIn())

    const input = await field()
    await userEvent.click(input)
    await userEvent.paste('k7qw2-m9xdf')

    expect(input).toHaveValue('K7QW2-M9XDF')
    expect(posts(fetchMock)).toEqual([])
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
  })

  it.each([
    [
      'a code that does not work, without saying why',
      INVALID,
      'Ce code ne marche pas. Relis-le, ou demande-en un autre à la personne qui te l’a donné.',
    ],
    [
      'a code this account has already used',
      ALREADY_REDEEMED,
      'Tu as déjà utilisé ce code : ses jours sont déjà dans ton Plus.',
    ],
    [
      'too many failed attempts',
      TOO_MANY_ATTEMPTS,
      'Trop d’essais ratés. Attends un peu avant de réessayer : les essais se rouvrent dans l’heure.',
    ],
    [
      'a failure of the server',
      problem(500, 'unknown'),
      'Le code n’a pas pu être vérifié. Réessaie dans un instant.',
    ],
  ])('announces %s', async (_, response, message) => {
    stubCodes({ [CHECKS]: response })
    renderAt('/plus/code', signedIn())

    const input = await field()
    await userEvent.type(input, CODE)
    await userEvent.click(screen.getByRole('button', { name: 'Vérifier le code' }))

    const alert = screen.getByRole('alert')
    await waitFor(() => expect(alert).toHaveTextContent(message))
    // Le message du serveur n'est pas recopié : celui de l'écran tutoie, et ne dit pas pourquoi un code est refusé.
    expect(alert).not.toHaveTextContent('Le détail du serveur.')
    expect(input).toBeInvalid()
    expect(input).toHaveAccessibleDescription(new RegExp(message))
    expect(screen.getByRole('button', { name: 'Vérifier le code' })).toBeInTheDocument()
    expect(screen.queryByText('Code valide')).not.toBeInTheDocument()
  })

  it('says that the network is missing when the server cannot be reached', async () => {
    const { fetchMock } = stubCodes()
    renderAt('/plus/code', signedIn())

    await userEvent.type(await field(), CODE)
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError('Failed to fetch')))
    await userEvent.click(screen.getByRole('button', { name: 'Vérifier le code' }))

    const alert = screen.getByRole('alert')
    await waitFor(() =>
      expect(alert).toHaveTextContent(
        'Le serveur ne répond pas : tu es peut-être hors ligne. Vérifie ta connexion, puis réessaie.',
      ),
    )
    // Le code reste dans le champ : il se revérifie sans le retaper.
    await userEvent.click(screen.getByRole('button', { name: 'Vérifier le code' }))
    expect(await screen.findByRole('button', { name: 'Activer mes 90 jours' })).toBeInTheDocument()
    expect(alert).toBeEmptyDOMElement()
  })

  it('forgets the offer and the error as soon as the code changes', async () => {
    stubCodes()
    renderAt('/plus/code', signedIn())

    const input = await field()
    await userEvent.type(input, CODE)
    await userEvent.click(screen.getByRole('button', { name: 'Vérifier le code' }))
    await screen.findByRole('button', { name: 'Activer mes 90 jours' })

    await userEvent.type(input, '{Backspace}')

    expect(screen.getByRole('button', { name: 'Vérifier le code' })).toBeInTheDocument()
    expect(screen.queryByText('Code valide')).not.toBeInTheDocument()
  })

  it('never puts the code in an address nor in the storage of the browser', async () => {
    const { fetchMock } = stubCodes()
    const router = renderAt('/plus/code', signedIn())

    await userEvent.type(await field(), CODE)
    await userEvent.click(screen.getByRole('button', { name: 'Vérifier le code' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Activer mes 90 jours' }))
    await screen.findByRole('heading', { level: 1, name: 'Plus est activé' })

    const compact = CODE.replaceAll('-', '')
    const kept = [
      ...sentRequests(fetchMock).map((request) => request.url),
      router.state.location.pathname + router.state.location.search,
      JSON.stringify(router.state.location.state),
      JSON.stringify({ ...localStorage }),
      JSON.stringify({ ...sessionStorage }),
    ].join('\n')
    expect(kept).not.toContain(CODE)
    expect(kept).not.toContain(compact)
  })
})

describe('activating an access code (ADR 0079)', () => {
  async function activate() {
    await userEvent.type(await field(), CODE)
    await userEvent.click(screen.getByRole('button', { name: 'Vérifier le code' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Activer mes 90 jours' }))
  }

  it('uses the code, celebrates with the new end date, and shows Plus active without asking again', async () => {
    const { fetchMock, responses } = stubCodes()
    renderAt('/plus/code', signedIn())

    await activate()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Plus est activé' }),
    ).toBeInTheDocument()
    expect(screen.getByText('90 jours de Plus ajoutés')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Ton Plus est actif jusqu’au 3 mars 2027 : la révision intensive n’a plus de limite.',
      ),
    ).toBeInTheDocument()
    expect(await sentCodes(fetchMock, '/api/v1/me/plus/redemptions')).toEqual([CODE])

    // Le retour : faute d'être venu d'ailleurs, l'écran « Plus », qui montre le droit rendu par le serveur.
    const next = screen.getByRole('link', { name: 'Voir mon Plus' })
    expect(next).toHaveFocus()
    responses[PLUS] = { body: ACTIVE_PLUS }
    await userEvent.click(next)
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Plus est actif' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Jusqu’au 3 mars 2027')).toBeInTheDocument()
  })

  it('says that the days add up when Plus is already running', async () => {
    stubCodes({ [PLUS]: { body: ACTIVE_PLUS } })
    renderAt('/plus/code', signedIn())

    await userEvent.type(await field(), CODE)
    await userEvent.click(screen.getByRole('button', { name: 'Vérifier le code' }))

    expect(
      await screen.findByText('Sans carte bancaire. Ils s’ajoutent à la fin de ton Plus en cours.'),
    ).toBeInTheDocument()
  })

  it('reads the right again when a replayed request finds the code already used', async () => {
    const { fetchMock } = stubCodes({ [REDEMPTIONS]: ALREADY_REDEEMED })
    renderAt('/plus/code', signedIn())
    await field()
    const readsOfPlus = () =>
      sentRequests(fetchMock).filter((request) => new URL(request.url).pathname === PLUS).length
    const before = readsOfPlus()

    await activate()

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Tu as déjà utilisé ce code : ses jours sont déjà dans ton Plus.',
      ),
    )
    await waitFor(() => expect(readsOfPlus()).toBeGreaterThan(before))
    expect(screen.getByRole('button', { name: 'Vérifier le code' })).toBeInTheDocument()
  })

  it('keeps the offer when the network fails, so that « Activer » can be tried again', async () => {
    const { fetchMock } = stubCodes()
    renderAt('/plus/code', signedIn())

    await userEvent.type(await field(), CODE)
    await userEvent.click(screen.getByRole('button', { name: 'Vérifier le code' }))
    const activateButton = await screen.findByRole('button', { name: 'Activer mes 90 jours' })
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError('Failed to fetch')))
    await userEvent.click(activateButton)

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Le serveur ne répond pas'),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Activer mes 90 jours' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Plus est activé' }),
    ).toBeInTheDocument()
    // Le code n'a été vérifié qu'une fois : un essai de plus aurait pu compter.
    expect(await sentCodes(fetchMock, '/api/v1/me/plus/access-code-checks')).toEqual([CODE])
  })
})

describe('from the intensive review to Plus, and back (ADR 0079)', () => {
  const DRILL_API: Responses = {
    '/api/v1/subjects': { body: TEST_SUBJECTS },
    [USAGE]: {
      body: { day: '2026-12-02', answers: 20, correct: 12, dailyLimit: 20, remaining: 0 },
    },
  }

  it('leads from the wall of the daily limit to Plus, then back to a review with no limit', async () => {
    const { responses } = stubCodes(DRILL_API)
    renderAt('/practice/drill', signedIn())

    // Le mur : plus de « Lancer », et le lien vers « Plus ».
    const wall = await screen.findByRole('status')
    expect(wall).toHaveTextContent('Tu as fait tes 20 questions gratuites d’aujourd’hui.')
    await userEvent.click(within(wall).getByRole('link', { name: 'Illimité avec Plus' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Prépare ton entretien à fond' }),
    ).toBeInTheDocument()
    // Le retour du bandeau ramène d'où l'on vient.
    expect(screen.getByRole('link', { name: 'Retour' })).toHaveAttribute('href', '/practice/drill')
    await userEvent.click(await screen.findByRole('link', { name: 'J’ai un code' }))

    const input = await field()
    await userEvent.click(input)
    await userEvent.paste(CODE)
    // Le serveur a ouvert le droit : la limite du jour est levée.
    responses[PLUS] = { body: ACTIVE_PLUS }
    responses[USAGE] = { body: { day: '2026-12-02', answers: 20, correct: 12 } }
    await userEvent.click(await screen.findByRole('button', { name: 'Activer mes 90 jours' }))

    await userEvent.click(
      await screen.findByRole('link', { name: 'Retour à la révision intensive' }),
    )

    // Le compteur du jour a été relu : « Lancer » est revenu, et plus rien ne parle de questions gratuites.
    expect(await screen.findByRole('button', { name: 'Lancer' })).toBeInTheDocument()
    expect(screen.getByRole('main')).not.toHaveTextContent(/gratuite/)
    expect(screen.queryByRole('link', { name: 'Illimité avec Plus' })).not.toBeInTheDocument()
  })

  it('offers Plus under « Lancer » to an account that still has free questions', async () => {
    stubCodes({
      ...DRILL_API,
      [USAGE]: {
        body: { day: '2026-12-02', answers: 6, correct: 4, dailyLimit: 20, remaining: 14 },
      },
    })
    renderAt('/practice/drill', signedIn())

    expect(
      await screen.findByText('14 questions gratuites restantes aujourd’hui.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Illimité avec Plus' })).toHaveAttribute(
      'href',
      '/plus',
    )
  })
})
