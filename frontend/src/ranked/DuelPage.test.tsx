import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Duel, DuelLeagueChange, DuelResult } from '../api/ranked'
import { fakeSession, renderAt, sentRequests, SIGNED_IN_API, stubApi } from '../test/render'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

function duel(overrides: Partial<Duel> = {}): Duel {
  return {
    id: 'd1',
    subject: 'go',
    mode: 'ASYNC',
    status: 'FULL',
    questionCount: 5,
    expiresAt: '2026-11-07T10:00:00Z',
    me: { answered: 4, correct: 3, finished: false },
    opponent: { displayName: 'Bob', answered: 5, finished: true },
    result: null,
    ...overrides,
  } as Duel
}

/** Le résultat d'une victoire sans mouvement : de 43 à 64 points, en Or III, contre un joueur mieux classé. */
function result(overrides: Partial<DuelResult> = {}): DuelResult {
  return {
    outcome: 'WIN',
    myCorrect: 4,
    opponentCorrect: 3,
    myTimeMs: 41_200,
    opponentTimeMs: 52_000,
    placing: false,
    rankBefore: { tier: 'GOLD', division: 3 },
    rankAfter: { tier: 'GOLD', division: 3 },
    promoted: false,
    league: league(),
    opponentRank: { tier: 'GOLD', division: 2 },
    ...overrides,
  }
}

function league(overrides: Partial<DuelLeagueChange> = {}): DuelLeagueChange {
  return {
    movement: 'NONE',
    pointsBefore: 43,
    pointsAfter: 64,
    pointsDelta: 21,
    pointsToPromotion: 36,
    nextRank: { tier: 'GOLD', division: 2 },
    shieldDuels: 0,
    seasonBest: false,
    ...overrides,
  }
}

/** Un duel réglé, et ce que l'écran du résultat relit : la place du joueur dans le sujet. */
function stubResult(settled: unknown, standing: Record<string, unknown> = {}) {
  return stubApi({
    ...SIGNED_IN_API,
    '/api/v1/ranked/duels/d1': {
      body: duel({
        status: 'FINISHED',
        me: { answered: 5, correct: 4, finished: true },
        result: settled as DuelResult,
      }),
    },
    '/api/v1/me/ranked': {
      body: {
        season: '2026-T4',
        seasonEndsOn: '2027-01-01',
        badges: [],
        subjects: [
          {
            subject: 'go',
            title: 'Go',
            placing: false,
            seasonDuels: 9,
            placementDuels: 5,
            ...standing,
          },
        ],
      },
    },
  })
}

describe('DuelPage', () => {
  it('serves the next question with its server timer, then shows the correction', async () => {
    const fetchMock = stubApi({
      ...SIGNED_IN_API,
      '/api/v1/ranked/duels/d1': { body: duel() },
      'POST /api/v1/ranked/duels/d1/next': {
        body: {
          finished: false,
          position: 4,
          total: 5,
          remainingMs: 30_000,
          question: {
            cardId: 'c5',
            type: 'TRUE_FALSE',
            prompt: 'Une goroutine coûte un thread système.',
            choices: ['Vrai', 'Faux'],
            multipleAnswers: false,
            blankCount: 0,
          },
        },
      },
      'POST /api/v1/ranked/duels/d1/answers': {
        body: {
          correct: true,
          late: false,
          correctChoices: [1],
          blanks: [],
          explanation: 'Quelques Ko de pile.',
          finished: true,
        },
      },
    })
    renderAt('/ranked/duels/d1', signedIn())

    expect(
      await screen.findByRole('heading', { name: 'Duel classé contre Bob' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Question 5 sur 5')).toBeInTheDocument()
    expect(screen.getByRole('timer', { name: 'Temps restant' })).toHaveTextContent('30 s')
    await userEvent.click(screen.getByRole('radio', { name: 'Faux' }))
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }))

    expect(await screen.findByText('Juste !')).toBeInTheDocument()
    expect(screen.getByText('C’était la dernière question.')).toBeInTheDocument()
    const answer = sentRequests(fetchMock).find((request) => request.url.endsWith('/answers'))
    expect(await answer?.json()).toEqual({ position: 4, selectedChoices: [1] })
  })

  it('says what a win brought: the points, the bar that moves forward, what is left', async () => {
    stubResult(result())
    renderAt('/ranked/duels/d1', signedIn())

    expect(await screen.findByRole('heading', { name: 'Victoire !' })).toBeInTheDocument()
    expect(await screen.findByText('Duel classé · Go')).toBeInTheDocument()
    const score = screen.getByRole('region', { name: 'Le score' })
    expect(within(score).getByRole('img', { name: '4 à 3' })).toBeInTheDocument()
    expect(score).toHaveTextContent('Or III · 41,2 s')
    expect(score).toHaveTextContent('Bob')
    expect(score).toHaveTextContent('Or II · 52 s')
    const league = screen.getByRole('region', { name: 'Tes points de ligue' })
    expect(league).toHaveTextContent('+21')
    expect(within(league).getByText('21 points de ligue gagnés')).toBeInTheDocument()
    expect(
      within(league).getByRole('img', { name: 'De 43 à 64 points de ligue sur 100' }),
    ).toBeInTheDocument()
    expect(within(league).getByText('64 PL · encore 36 avant Or II')).toBeInTheDocument()
    expect(league).not.toHaveTextContent('protégé')
    // L'adversaire était au-dessus : la victoire rapporte un peu plus, sans chiffre.
    expect(
      screen.getByText('Bob avait un meilleur rang que toi : cette victoire rapporte un peu plus.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Partager ma promotion' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Retour au classé' })).toHaveAttribute(
      'href',
      '/ranked?subject=go',
    )
  })

  it('says what a loss cost, and promises nothing about the opponent', async () => {
    stubResult(
      result({
        outcome: 'LOSS',
        myCorrect: 2,
        opponentCorrect: 4,
        rankAfter: { tier: 'GOLD', division: 3 },
        league: league({
          pointsBefore: 64,
          pointsAfter: 47,
          pointsDelta: -17,
          pointsToPromotion: 53,
        }),
      }),
    )
    renderAt('/ranked/duels/d1', signedIn())

    expect(await screen.findByRole('heading', { name: 'Défaite' })).toBeInTheDocument()
    const points = screen.getByRole('region', { name: 'Tes points de ligue' })
    expect(points).toHaveTextContent('−17')
    expect(within(points).getByText('17 points de ligue perdus')).toBeInTheDocument()
    expect(
      within(points).getByRole('img', { name: 'De 64 à 47 points de ligue sur 100' }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/rapporte un peu plus/)).not.toBeInTheDocument()
  })

  it('leaves the points where they are after a draw', async () => {
    stubResult(
      result({
        outcome: 'DRAW',
        opponentCorrect: 4,
        league: league({ pointsBefore: 64, pointsAfter: 64, pointsDelta: 0, shieldDuels: 1 }),
      }),
    )
    renderAt('/ranked/duels/d1', signedIn())

    expect(await screen.findByRole('heading', { name: 'Égalité' })).toBeInTheDocument()
    const points = screen.getByRole('region', { name: 'Tes points de ligue' })
    expect(within(points).getByText('Points de ligue inchangés')).toBeInTheDocument()
    expect(points).toHaveTextContent('Égalité : tes points ne bougent pas.')
    expect(points).toHaveTextContent('Rang protégé encore 1 duel.')
  })

  it('shows no points during the placement, only the duels left before the rank', async () => {
    stubResult(
      {
        ...result({ placing: true }),
        opponentRank: null,
        league: {
          ...league({ movement: 'PLACEMENT', pointsDelta: 0 }),
          pointsBefore: null,
          pointsAfter: null,
          pointsToPromotion: null,
          nextRank: null,
        },
      },
      { placing: true, seasonDuels: 3 },
    )
    renderAt('/ranked/duels/d1', signedIn())

    expect(await screen.findByRole('heading', { name: 'Victoire !' })).toBeInTheDocument()
    const placement = screen.getByRole('region', { name: 'Ton placement' })
    expect(
      await within(placement).findByText(/Encore 2 duels avant de découvrir ton rang/),
    ).toBeInTheDocument()
    expect(placement).toHaveTextContent('Pas de points de ligue')
    expect(screen.queryByRole('region', { name: 'Tes points de ligue' })).not.toBeInTheDocument()
    const score = screen.getByRole('region', { name: 'Le score' })
    expect(score).toHaveTextContent('En placement · 41,2 s')
    expect(score).toHaveTextContent('En placement · 52 s')
  })

  it('reveals the rank at the end of the placement, with its points and no variation', async () => {
    stubResult({
      ...result({ rankAfter: { tier: 'GOLD', division: 3 } }),
      league: {
        ...league({ movement: 'PLACED', pointsAfter: 43, pointsToPromotion: 57 }),
        pointsBefore: null,
      },
    })
    renderAt('/ranked/duels/d1', signedIn())

    const points = await screen.findByRole('region', { name: 'Tes points de ligue' })
    expect(within(points).getByText('Or III', { selector: 'p' })).toBeInTheDocument()
    expect(points).toHaveTextContent('Placement terminé : tu commences en Or III.')
    expect(
      within(points).getByRole('img', { name: 'De 0 à 43 points de ligue sur 100' }),
    ).toBeInTheDocument()
    expect(within(points).getByText('43 PL · encore 57 avant Or II')).toBeInTheDocument()
    expect(points).not.toHaveTextContent('+')
  })

  it('says a demotion kindly, with its variation of minus 25', async () => {
    stubResult(
      result({
        outcome: 'LOSS',
        myCorrect: 1,
        opponentCorrect: 4,
        rankBefore: { tier: 'GOLD', division: 3 },
        rankAfter: { tier: 'GOLD', division: 4 },
        league: league({
          movement: 'DEMOTION',
          pointsBefore: 0,
          pointsAfter: 75,
          pointsDelta: -25,
          pointsToPromotion: 25,
          nextRank: { tier: 'GOLD', division: 3 },
        }),
      }),
    )
    renderAt('/ranked/duels/d1', signedIn())

    const points = await screen.findByRole('region', { name: 'Tes points de ligue' })
    expect(points).toHaveTextContent('−25')
    expect(within(points).getByRole('img', { name: 'Emblème Or IV' })).toBeInTheDocument()
    expect(points).toHaveTextContent(
      'Tu redescends en Or IV, à 75 points de ligue. Ça arrive à tout le monde : quelques victoires, et tu y reviens.',
    )
    expect(
      within(points).getByRole('img', { name: '75 points de ligue sur 100' }),
    ).toBeInTheDocument()
  })

  it('shows only the ranks of a duel settled before the league points', async () => {
    stubResult({ ...result({ rankAfter: { tier: 'GOLD', division: 2 } }), league: null })
    renderAt('/ranked/duels/d1', signedIn())

    expect(await screen.findByRole('heading', { name: 'Victoire !' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Ton rang' })).toHaveTextContent('Rang : Or II')
    expect(screen.queryByText(/PL/)).not.toBeInTheDocument()
    expect(screen.queryByText(/points de ligue/)).not.toBeInTheDocument()
  })

  it('celebrates a promotion to a division once, without an image to share', async () => {
    const promotion = result({
      rankBefore: { tier: 'GOLD', division: 3 },
      rankAfter: { tier: 'GOLD', division: 2 },
      promoted: false,
      league: league({
        movement: 'PROMOTION',
        pointsBefore: 92,
        pointsAfter: 13,
        pointsDelta: 21,
        pointsToPromotion: 87,
        nextRank: { tier: 'GOLD', division: 1 },
        shieldDuels: 3,
        seasonBest: false,
      }),
    })
    stubResult(promotion)
    renderAt('/ranked/duels/d1', signedIn())

    expect(await screen.findByRole('heading', { name: 'Tu montes en Or II !' })).toBeInTheDocument()
    expect(await screen.findByText('Promotion · Go')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'De Or III à Or II' })).toBeInTheDocument()
    expect(screen.getByText('Rang protégé pendant 3 duels.')).toBeInTheDocument()
    expect(
      screen.getByText(/Une défaite ne te fait pas redescendre en Or III\./),
    ).toBeInTheDocument()
    expect(screen.queryByText(/meilleur rang de la saison/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Partager ma promotion' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))

    expect(await screen.findByRole('heading', { name: 'Victoire !' })).toBeInTheDocument()
    const points = screen.getByRole('region', { name: 'Tes points de ligue' })
    expect(points).toHaveTextContent('Promotion : tu montes en Or II.')
    expect(points).toHaveTextContent('Rang protégé encore 3 duels.')
    expect(
      within(points).getByRole('img', { name: 'De 0 à 13 points de ligue sur 100' }),
    ).toBeInTheDocument()

    // Rouvert plus tard, le duel mène droit à son résultat : la promotion ne se fête qu'une fois.
    cleanup()
    stubResult(promotion)
    renderAt('/ranked/duels/d1', signedIn())
    expect(await screen.findByRole('heading', { name: 'Victoire !' })).toBeInTheDocument()
  })

  it('offers the image to share when the promotion reaches a new rank', async () => {
    stubResult(
      result({
        rankBefore: { tier: 'GOLD', division: 1 },
        rankAfter: { tier: 'PLATINUM', division: 4 },
        promoted: true,
        league: league({
          movement: 'PROMOTION',
          pointsBefore: 92,
          pointsAfter: 12,
          pointsDelta: 20,
          pointsToPromotion: 88,
          nextRank: { tier: 'PLATINUM', division: 3 },
          shieldDuels: 3,
          seasonBest: true,
        }),
      }),
    )
    renderAt('/ranked/duels/d1', signedIn())

    expect(await screen.findByRole('heading', { name: 'Tu passes Platine !' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'De Or I à Platine IV' })).toBeInTheDocument()
    expect(screen.getByText(/Une défaite ne te fait pas redescendre en Or\./)).toBeInTheDocument()
    expect(screen.getByText(/C’est ton meilleur rang de la saison/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Partager ma promotion' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))

    // Le résultat garde de quoi partager : l'écran de la promotion ne revient pas.
    expect(await screen.findByRole('heading', { name: 'Victoire !' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Partager ma promotion' })).toBeInTheDocument()
  })

  it('waits for the opponent once the player is done', async () => {
    stubApi({
      ...SIGNED_IN_API,
      '/api/v1/ranked/duels/d1': {
        body: duel({
          status: 'OPEN',
          me: { answered: 5, correct: 2, finished: true },
          opponent: null,
        }),
      },
    })
    renderAt('/ranked/duels/d1', signedIn())

    expect(await screen.findByText('Tu as fini : 2 / 5 bonnes réponses.')).toBeInTheDocument()
    expect(screen.getByText(/Un adversaire va rejoindre ce duel/)).toBeInTheDocument()
  })
})
