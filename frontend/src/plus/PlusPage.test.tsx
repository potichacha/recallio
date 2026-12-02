import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import {
  fakeSession,
  renderAt,
  SIGNED_IN_API,
  stubApi,
  TEST_PROFILE,
  TEST_SUBJECTS,
} from '../test/render'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

const PLUS = '/api/v1/me/plus'
const ACTIVE = { active: true, endsAt: '2027-03-03T12:00:00Z', daysLeft: 91 }
const LAST_DAY = { active: true, endsAt: '2026-12-02T20:00:00Z', daysLeft: 1 }
const ENDED = { active: false, endsAt: '2026-11-12T12:00:00Z', daysLeft: 0 }

const title = () => screen.findByRole('heading', { level: 1, name: 'Prépare ton entretien à fond' })

describe('the Plus screen (ADR 0077, 0079)', () => {
  it('asks a visitor to sign in', async () => {
    const session = fakeSession()
    renderAt('/plus', session)

    expect(await screen.findByRole('heading', { name: 'Connexion requise' })).toBeInTheDocument()
  })

  it('says what Plus brings today and nothing else, with a code as the only way in', async () => {
    stubApi(SIGNED_IN_API)
    renderAt('/plus', signedIn())

    await title()
    const main = screen.getByRole('main')
    const benefits = await screen.findByRole('region', { name: 'Ce que Plus apporte' })
    expect(benefits).toHaveTextContent('Révision intensive illimitée')
    expect(benefits).toHaveTextContent(
      'Sans Plus, elle s’arrête chaque jour après tes questions gratuites.',
    )
    expect(main).toHaveTextContent(
      'Pendant la bêta, Plus ne s’achète pas : il s’ouvre avec un code d’accès.',
    )

    // Ni prix, ni achat, ni avantage que le code n'a pas (ADR 0077) : ce que la planche montrait en exemple.
    expect(main).not.toHaveTextContent(/prix|€|par mois|par an|Annuel|Mensuel|Passer à Plus/i)
    expect(main).not.toHaveTextContent(/examen|plan jusqu|points faibles|amis|pour toujours/i)
    expect(within(main).queryByRole('radio')).not.toBeInTheDocument()
    expect(within(main).queryByRole('button')).not.toBeInTheDocument()

    const links = within(main).getAllByRole('link')
    expect(links.map((link) => link.textContent || link.getAttribute('aria-label'))).toEqual([
      'Retour',
      'J’ai un code',
    ])
    await userEvent.click(screen.getByRole('link', { name: 'J’ai un code' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'J’ai un code' }),
    ).toBeInTheDocument()
  })

  it('shows an active right: until when, how many days are left, and how to extend it', async () => {
    stubApi({ ...SIGNED_IN_API, [PLUS]: { body: ACTIVE } })
    renderAt('/plus', signedIn())

    const status = await screen.findByRole('region', { name: 'Plus est actif' })
    expect(status).toHaveTextContent('Jusqu’au 3 mars 2027')
    expect(status).toHaveTextContent('Il te reste 91 jours.')
    expect(screen.getByRole('region', { name: 'Ce que Plus apporte' })).toHaveTextContent(
      'Autant de questions corrigées que tu veux, chaque jour.',
    )
    expect(screen.getByRole('main')).toHaveTextContent(
      'Un autre code prolonge ton Plus : ses jours s’ajoutent après la date de fin.',
    )
    expect(screen.getByRole('link', { name: 'Ajouter un code' })).toHaveAttribute(
      'href',
      '/plus/code',
    )
  })

  it('counts a single day left in the singular', async () => {
    stubApi({ ...SIGNED_IN_API, [PLUS]: { body: LAST_DAY } })
    renderAt('/plus', signedIn())

    expect(await screen.findByRole('region', { name: 'Plus est actif' })).toHaveTextContent(
      'Il te reste 1 jour.',
    )
  })

  it('says that a right has ended, since when, and that a code opens it again', async () => {
    stubApi({ ...SIGNED_IN_API, [PLUS]: { body: ENDED } })
    renderAt('/plus', signedIn())

    const status = await screen.findByRole('region', { name: 'Ton Plus est terminé' })
    expect(status).toHaveTextContent('Depuis le 12 novembre 2026')
    expect(status).toHaveTextContent('Un nouveau code rouvre Plus.')
    expect(screen.queryByRole('region', { name: 'Plus est actif' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'J’ai un code' })).toBeInTheDocument()
  })

  it('offers to retry when the right cannot be read, the banner staying in place', async () => {
    const responses: Parameters<typeof stubApi>[0] = {
      ...SIGNED_IN_API,
      [PLUS]: { status: 500, body: {} },
    }
    stubApi(responses)
    renderAt('/plus', signedIn())

    await title()
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger ton Plus.')
    responses[PLUS] = { body: ACTIVE }
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('region', { name: 'Plus est actif' })).toBeInTheDocument()
  })
})

describe('the Plus card of the side menu (ADR 0077)', () => {
  const SUBJECTS = { '/api/v1/subjects': { body: TEST_SUBJECTS } }
  const card = () => screen.queryByRole('complementary', { name: 'Recallio Plus' })

  it('leads an account without Plus to the Plus screen', async () => {
    stubApi({ ...SUBJECTS, ...SIGNED_IN_API })
    renderAt('/subjects', signedIn())

    const link = await screen.findByRole('link', { name: 'Découvrir Plus' })
    expect(link).toHaveAttribute('href', '/plus')
    expect(card()).toHaveTextContent('Prépare ton entretien à fond')
    // Sur un téléphone, la carte n'est pas affichée : la barre du bas n'a pas de place pour elle.
    expect(card()).toHaveClass('hidden', 'md:flex')
  })

  it('shows nothing to an account that has Plus: its state is on the Plus screen and in the profile', async () => {
    stubApi({ ...SUBJECTS, ...SIGNED_IN_API, [PLUS]: { body: ACTIVE } })
    renderAt('/subjects', signedIn())
    await screen.findByRole('link', { name: 'Alice' })
    await screen.findByRole('link', { name: /^Java/ })
    expect(card()).not.toBeInTheDocument()
  })

  it('shows nothing to a visitor, and does not ask the server for a right', async () => {
    const fetchMock = stubApi(SUBJECTS)
    renderAt('/subjects', fakeSession())

    await screen.findByRole('link', { name: /^Java/ })
    expect(card()).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.map(([request]) => new URL(request.url).pathname)).not.toContain(
      PLUS,
    )
  })
})

describe('the Plus line of the profile (ADR 0079)', () => {
  const profileApi = (plus: unknown) => ({
    ...SIGNED_IN_API,
    '/api/v1/me': { body: { ...TEST_PROFILE, displayName: 'Alice' } },
    '/api/v1/subjects': { body: TEST_SUBJECTS },
    [PLUS]: { body: plus },
  })

  it.each([
    ['never opened', { active: false, daysLeft: 0 }, 'Pas activé', 'Découvrir Plus'],
    ['active', ACTIVE, 'Actif jusqu’au 3 mars 2027', 'Voir mon Plus'],
    ['ended', ENDED, 'Terminé le 12 novembre 2026', 'Découvrir Plus'],
  ])('says that Plus is %s, and leads to the Plus screen', async (_, plus, state, link) => {
    stubApi(profileApi(plus))
    renderAt('/profile', signedIn())

    const line = (await screen.findByText(state)).closest('p')!
    expect(line).toHaveTextContent('Recallio Plus')
    expect(within(line).getByRole('link', { name: link })).toHaveAttribute('href', '/plus')
  })
})
