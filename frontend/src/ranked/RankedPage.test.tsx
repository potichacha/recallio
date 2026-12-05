import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Duel, DuelSummary, RankedOverview, SubjectRank } from '../api/ranked'
import { fakeSession, renderAt, sentRequests, SIGNED_IN_API, stubApi } from '../test/render'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

/** Un sujet classé : Or III, 64 points, comme sur la planche. */
function standing(overrides: Partial<SubjectRank> = {}): SubjectRank {
  return {
    subject: 'java',
    title: 'Java',
    placing: false,
    seasonDuels: 9,
    placementDuels: 5,
    rank: { tier: 'GOLD', division: 3 },
    points: 64,
    pointsToPromotion: 36,
    nextRank: { tier: 'GOLD', division: 2 },
    shieldDuels: 0,
    peakRank: { tier: 'GOLD', division: 2 },
    liveWaiting: 2,
    wins: 6,
    losses: 3,
    draws: 0,
    ...overrides,
  }
}

/** Un sujet en placement : le rang et les points sont absents de la réponse. */
const PLACING = {
  ...standing({ subject: 'go', title: 'Go', placing: true, seasonDuels: 2, liveWaiting: 0 }),
  rank: null,
  points: null,
  pointsToPromotion: null,
  nextRank: null,
  peakRank: null,
  wins: 1,
  losses: 1,
} as unknown as SubjectRank

function overview(subjects: SubjectRank[], badges: RankedOverview['badges'] = []): RankedOverview {
  return { season: '2026-T4', seasonEndsOn: '2027-01-01', subjects, badges }
}

function settled(overrides: Partial<DuelSummary>): DuelSummary {
  return {
    id: 'd0',
    subject: 'java',
    mode: 'ASYNC',
    status: 'FINISHED',
    expiresAt: '2026-11-04T10:05:00Z',
    opponentName: 'Inès',
    outcome: 'WIN',
    myTurnDone: true,
    opponentRank: { tier: 'GOLD', division: 2 },
    myCorrect: 4,
    opponentCorrect: 3,
    pointsDelta: 21,
    movement: 'NONE',
    ...overrides,
  }
}

export function openDuel(overrides: Partial<Duel> = {}): Duel {
  return {
    id: 'd1',
    subject: 'java',
    mode: 'ASYNC',
    status: 'OPEN',
    questionCount: 5,
    expiresAt: '2026-11-07T10:00:00Z',
    me: { answered: 0, correct: 0, finished: false },
    opponent: null,
    result: null,
    ...overrides,
  } as Duel
}

function stubRanked(data: RankedOverview, duels: unknown[] = []) {
  return stubApi({
    ...SIGNED_IN_API,
    '/api/v1/me/ranked': { body: data },
    '/api/v1/me/ranked/duels': { body: duels },
  })
}

describe('RankedPage', () => {
  it('shows the rank, the league points and what is left before the promotion', async () => {
    stubRanked(overview([standing()]))
    renderAt('/ranked', signedIn())

    expect(await screen.findByRole('heading', { name: 'Ton rang' })).toBeInTheDocument()
    expect(await screen.findByText(/^Saison 2026-T4 · /)).toBeInTheDocument()
    const league = await screen.findByRole('region', { name: 'Ton rang en Java' })
    expect(within(league).getByText('Or III')).toBeInTheDocument()
    expect(within(league).getByRole('img', { name: 'Emblème Or III' })).toBeInTheDocument()
    expect(league).toHaveTextContent('64 points de ligue')
    expect(
      within(league).getByRole('img', { name: '64 points de ligue sur 100' }),
    ).toBeInTheDocument()
    expect(within(league).getByText('Encore 36 PL avant Or II')).toBeInTheDocument()
    expect(
      within(league).getByRole('img', { name: 'Six rangs, de Bronze à Maître : tu es en Or' }),
    ).toBeInTheDocument()
    expect(league).toHaveTextContent(
      'Cette saison : 6 victoires, 3 défaites, 0 égalité. Meilleur rang : Or II.',
    )
    expect(league).not.toHaveTextContent('protégé')
    expect(
      screen.getByRole('button', { name: 'Jouer en direct : 2 joueurs dans la file' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voir l’échelle Java' })).toHaveAttribute(
      'href',
      '/ranked/java/ladder',
    )
    expect(screen.getByRole('link', { name: 'Retour à Jouer' })).toHaveAttribute('href', '/play')
  })

  it('hides the rank and the points during the placement, and says what is left to play', async () => {
    stubRanked(overview([PLACING]))
    renderAt('/ranked', signedIn())

    const league = await screen.findByRole('region', { name: 'Ton rang en Go' })
    expect(within(league).getByText('Placement')).toBeInTheDocument()
    expect(within(league).getByText('Encore 3 duels avant ton rang')).toBeInTheDocument()
    expect(
      within(league).getByRole('img', { name: '2 duels de placement joués sur 5' }),
    ).toBeInTheDocument()
    expect(
      within(league).getByRole('img', { name: 'Emblème du placement : rang caché' }),
    ).toBeInTheDocument()
    expect(league).toHaveTextContent('Pas de points de ligue pendant le placement.')
    expect(within(league).queryByText(/PL avant/)).not.toBeInTheDocument()
    expect(league).not.toHaveTextContent('Meilleur rang')
    expect(screen.getByRole('button', { name: 'Jouer en direct' })).toBeInTheDocument()
  })

  it('says how many duels the rank stays protected after a promotion', async () => {
    stubRanked(overview([standing({ shieldDuels: 2 })]))
    renderAt('/ranked', signedIn())

    const league = await screen.findByRole('region', { name: 'Ton rang en Java' })
    expect(league).toHaveTextContent(
      'Rang protégé encore 2 duels : une défaite ne te fait pas redescendre.',
    )
  })

  it('shows points without a ceiling in Master, and no bar towards a promotion', async () => {
    const master = {
      ...standing({ rank: { tier: 'MASTER', division: 0 }, points: 1284 }),
      pointsToPromotion: null,
      nextRank: null,
    } as unknown as SubjectRank
    stubRanked(overview([master]))
    renderAt('/ranked', signedIn())

    const league = await screen.findByRole('region', { name: 'Ton rang en Java' })
    expect(within(league).getByText('Maître', { selector: 'p' })).toBeInTheDocument()
    expect(league).toHaveTextContent(/1\s284 points de ligue/)
    expect(league).toHaveTextContent('les points n’ont plus de plafond')
    expect(within(league).queryByRole('img', { name: /sur 100/ })).not.toBeInTheDocument()
    expect(within(league).queryByText(/PL avant/)).not.toBeInTheDocument()
  })

  it('lists the last duels of the subject with their variation, in words as well as in sign', async () => {
    const fetchMock = stubRanked(overview([standing()]), [
      settled({ id: 'd3' }),
      settled({ id: 'd2', opponentName: 'Lina', pointsDelta: 20, movement: 'PROMOTION' }),
      settled({
        id: 'd1',
        opponentName: 'Hugo',
        outcome: 'LOSS',
        myCorrect: 2,
        opponentCorrect: 4,
        opponentRank: { tier: 'GOLD', division: 4 },
        pointsDelta: -25,
        movement: 'DEMOTION',
      }),
      // Un duel d'avant les points de ligue : ni variation, ni mouvement.
      {
        ...settled({ id: 'd0', opponentName: 'Awa' }),
        pointsDelta: null,
        movement: null,
        opponentRank: null,
        myCorrect: null,
        opponentCorrect: null,
      },
    ])
    renderAt('/ranked', signedIn())

    const recent = await screen.findByRole('region', { name: 'Derniers duels' })
    expect(within(recent).getByText('2 victoires de suite')).toBeInTheDocument()
    const [first, second, third, old] = within(recent).getAllByRole('listitem')
    expect(within(first).getByRole('link')).toHaveAttribute('href', '/ranked/duels/d3')
    expect(within(first).getByRole('img', { name: 'Victoire' })).toBeInTheDocument()
    expect(first).toHaveTextContent('Inès')
    expect(first).toHaveTextContent('Or II · 4 à 3')
    expect(first).toHaveTextContent('+21 PL')
    expect(within(first).getByText('21 points de ligue gagnés')).toBeInTheDocument()
    expect(second).toHaveTextContent('Promotion')
    expect(within(third).getByRole('img', { name: 'Défaite' })).toBeInTheDocument()
    expect(third).toHaveTextContent('Or IV · 2 à 4')
    expect(third).toHaveTextContent('−25 PL')
    expect(third).toHaveTextContent('Rétrogradation')
    expect(within(third).getByText('25 points de ligue perdus')).toBeInTheDocument()
    expect(old).toHaveTextContent('Awa')
    expect(old).not.toHaveTextContent('PL')

    const asked = sentRequests(fetchMock).find((request) => request.url.includes('/ranked/duels'))
    expect(new URL(asked!.url).searchParams.get('subject')).toBe('java')
  })

  it('does not announce a streak after a single win', async () => {
    stubRanked(overview([standing()]), [settled({}), settled({ id: 'd-1', outcome: 'LOSS' })])
    renderAt('/ranked', signedIn())

    expect(await screen.findByRole('region', { name: 'Derniers duels' })).toBeInTheDocument()
    expect(screen.queryByText(/de suite/)).not.toBeInTheDocument()
  })

  it('switches from a subject to another, and keeps the choice in the address', async () => {
    stubRanked(
      overview(
        [standing(), PLACING],
        [{ subject: 'go', title: 'Go', season: '2026-T3', tier: 'SILVER' }],
      ),
    )
    const router = renderAt('/ranked', signedIn())

    const subjects = await screen.findByRole('group', { name: 'Sujet' })
    expect(within(subjects).getByRole('button', { name: 'Java' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await userEvent.click(within(subjects).getByRole('button', { name: 'Go' }))

    expect(await screen.findByRole('region', { name: 'Ton rang en Go' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?subject=go')
    expect(screen.getByRole('link', { name: 'Voir l’échelle Go' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Mes insignes de saison' })).toHaveTextContent(
      'Go · 2026-T3 · Argent',
    )
  })

  it('finds a duel and opens it', async () => {
    stubApi({
      ...SIGNED_IN_API,
      '/api/v1/me/ranked': { body: overview([standing()]) },
      '/api/v1/me/ranked/duels': { body: [] },
      'POST /api/v1/ranked/duels': { body: openDuel() },
      '/api/v1/ranked/duels/d1': { body: openDuel() },
      'POST /api/v1/ranked/duels/d1/next': {
        body: { finished: false, position: 0, total: 5, question: null, remainingMs: 30_000 },
      },
    })
    const router = renderAt('/ranked', signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Chercher un duel' }))

    expect(await screen.findByRole('heading', { name: 'Duel classé' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/ranked/duels/d1')
  })

  it('waits for an opponent in the live queue, until the player cancels', async () => {
    const fetchMock = stubApi({
      ...SIGNED_IN_API,
      '/api/v1/me/ranked': { body: overview([standing()]) },
      '/api/v1/me/ranked/duels': { body: [] },
      'POST /api/v1/ranked/live-queue': { body: { duelId: null } },
      'DELETE /api/v1/ranked/live-queue': { status: 204, body: null },
    })
    renderAt('/ranked', signedIn())

    await userEvent.click(
      await screen.findByRole('button', { name: 'Jouer en direct : 2 joueurs dans la file' }),
    )
    expect(await screen.findByText('Recherche d’un adversaire en direct…')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))

    expect(await screen.findByRole('button', { name: 'Chercher un duel' })).toBeInTheDocument()
    expect(sentRequests(fetchMock).some((request) => request.method === 'DELETE')).toBe(true)
  })

  it('sends to the followed subjects when there is none to play on', async () => {
    stubRanked(overview([]))
    renderAt('/ranked', signedIn())

    expect(await screen.findByText('Aucun sujet suivi pour jouer en classé.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Choisir mes sujets' })).toHaveAttribute(
      'href',
      '/profile/subjects',
    )
  })

  it('offers to try again when the ranks cannot be loaded', async () => {
    stubApi({ ...SIGNED_IN_API, '/api/v1/me/ranked': { status: 500, body: {} } })
    renderAt('/ranked', signedIn())

    expect(await screen.findByText('Impossible de charger le classé.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })
})
