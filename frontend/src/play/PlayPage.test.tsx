import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeSession, renderAt, SIGNED_IN_API, stubApi, TEST_SUBJECTS } from '../test/render'

const summary = (subjectSlug: string, subjectTitle: string, overrides = {}) => ({
  subjectSlug,
  subjectTitle,
  day: '2026-11-20',
  state: 'NOT_STARTED',
  questionCount: 5,
  ...overrides,
})

describe('PlayPage', () => {
  it('lists the daily challenge of each subject, with where the user stands (ADR 0067)', async () => {
    stubApi({
      ...SIGNED_IN_API,
      '/api/v1/subjects': { body: TEST_SUBJECTS },
      '/api/v1/me/daily-challenges': {
        body: [
          summary('java', 'Java', { state: 'DONE', score: 4 }),
          summary('go', 'Go', { state: 'IN_PROGRESS' }),
          summary('python', 'Python'),
        ],
      },
    })
    renderAt('/play', fakeSession({ status: 'authenticated', userName: 'Alice' }))

    const section = await screen.findByRole('region', { name: 'Défi du jour' })
    expect(await within(section).findByRole('link', { name: 'Java Fait : 4/5' })).toHaveAttribute(
      'href',
      '/daily/java',
    )
    expect(within(section).getByRole('link', { name: 'Go En cours' })).toHaveAttribute(
      'href',
      '/daily/go',
    )
    expect(within(section).getByRole('link', { name: 'Python À jouer' })).toHaveAttribute(
      'href',
      '/daily/python',
    )
  })

  it('opens on the code games: create one, or join one with its code (ADR 0080)', async () => {
    stubApi({ '/api/v1/subjects': { body: TEST_SUBJECTS } })
    renderAt('/play')

    const games = await screen.findByRole('region', { name: 'Une partie à plusieurs' })
    expect(within(games).getByRole('link', { name: 'Créer une partie' })).toHaveAttribute(
      'href',
      '/play/new',
    )
    expect(within(games).getByRole('link', { name: 'Rejoindre avec un code' })).toHaveAttribute(
      'href',
      '/play/join',
    )
  })

  it('lets a visitor join without an account (ADR 0082), or sign in and come back with their code', async () => {
    stubApi({
      '/api/v1/subjects': { body: TEST_SUBJECTS },
      'POST /api/v1/code-games/lookups': {
        body: { hostName: 'Lina', subjects: ['java'], playerCount: 1 },
      },
    })
    const session = fakeSession()
    renderAt('/play/join?code=483921', session)

    const main = await screen.findByRole('main')
    expect(await within(main).findByLabelText('Le code à six chiffres')).toHaveValue('483 921')
    expect(within(main).queryByText('Connexion requise')).not.toBeInTheDocument()
    await userEvent.click(within(main).getByRole('button', { name: 'J’ai un compte' }))
    expect(session.login).toHaveBeenCalledWith('/play/join?code=483921')
  })

  it('invites a visitor to sign in to play the daily challenge', async () => {
    stubApi({ '/api/v1/subjects': { body: TEST_SUBJECTS } })
    const session = fakeSession()
    renderAt('/play', session)

    const section = await screen.findByRole('region', { name: 'Défi du jour' })
    await userEvent.click(within(section).getByRole('button', { name: 'Connecte-toi pour jouer' }))
    expect(session.login).toHaveBeenCalledWith('/play')
  })
})
