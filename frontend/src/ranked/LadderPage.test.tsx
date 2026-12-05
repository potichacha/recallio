import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { RankedLadder, RankedLadderRow } from '../api/ranked'
import { fakeSession, renderAt, sentRequests, SIGNED_IN_API, stubApi } from '../test/render'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

const MASTER = { tier: 'MASTER', division: 0 } as const
const GOLD_3 = { tier: 'GOLD', division: 3 } as const

/** Une ligne d'un profil public : son nom et son adresse. */
function named(position: number, displayName: string, points: number): RankedLadderRow {
  const handle = displayName
    .normalize('NFD')
    .replace(/[^a-zA-Z]/g, '')
    .toLowerCase()
  return { position, rank: MASTER, points, displayName, handle, me: false }
}

/** Une ligne d'un profil privé : le serveur ne rend ni nom ni adresse. */
function anonymous(position: number, points: number, me = false): RankedLadderRow {
  return { position, rank: GOLD_3, points, me } as RankedLadderRow
}

function ladder(overrides: Partial<RankedLadder> = {}): RankedLadder {
  return {
    subject: 'java',
    title: 'Java',
    season: '2026-T4',
    seasonEndsOn: '2027-01-01',
    page: 0,
    size: 20,
    players: 3,
    rows: [named(1, 'Inès', 412), anonymous(2, 377), anonymous(3, 351)],
    mine: { position: 1284, rank: GOLD_3, points: 64, topPercent: 18 },
    publicProfile: false,
    ...overrides,
  }
}

const OVERVIEW = {
  season: '2026-T4',
  seasonEndsOn: '2027-01-01',
  badges: [],
  subjects: [{ subject: 'java', title: 'Java', placing: true, seasonDuels: 2, placementDuels: 5 }],
}

function stubLadder(body: unknown, status = 200) {
  return stubApi({
    ...SIGNED_IN_API,
    '/api/v1/ranked/ladders/java': { status, body },
    '/api/v1/me/ranked': { body: OVERVIEW },
  })
}

describe('LadderPage', () => {
  it('names and links the public profiles, and leaves a private line anonymous', async () => {
    stubLadder(ladder())
    renderAt('/ranked/java/ladder', signedIn())

    expect(await screen.findByRole('heading', { name: 'L’échelle Java' })).toBeInTheDocument()
    expect(screen.getByText('Classé · Saison 2026-T4')).toBeInTheDocument()
    expect(screen.getByText('3 joueurs classés cette saison.')).toBeInTheDocument()
    const best = screen.getByRole('region', { name: 'Les meilleurs' })
    const [first, second, third] = within(best).getAllByRole('listitem')
    expect(first).toHaveTextContent('Place 1')
    expect(within(first).getByRole('link', { name: 'Inès' })).toHaveAttribute('href', '/u/ines')
    expect(first).toHaveTextContent('Maître')
    expect(first).toHaveTextContent('412 PL')
    // Une ligne privée : ni nom, ni lien, et rien qui la distingue d'une autre ligne privée.
    expect(second).toHaveTextContent('Joueur privé')
    expect(second).toHaveTextContent('Or III')
    expect(second).toHaveTextContent('377 PL')
    expect(within(second).queryByRole('link')).not.toBeInTheDocument()
    const shape = (row: HTMLElement) => row.innerHTML.replace(/\d+/g, '#')
    expect(shape(third)).toBe(shape(second))
    // L'onglet « Mes amis » de la planche n'est pas servi.
    expect(screen.queryByText('Mes amis')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Retour au classé' })).toHaveAttribute(
      'href',
      '/ranked?subject=java',
    )
  })

  it('tells the place of the reader even when it is not on the page shown', async () => {
    stubLadder(ladder({ players: 7133 }))
    renderAt('/ranked/java/ladder', signedIn())

    const mine = await screen.findByRole('region', { name: 'Ta place' })
    expect(mine).toHaveTextContent(/Place 1\s284/)
    expect(mine).toHaveTextContent('Toi')
    expect(mine).toHaveTextContent('Parmi les 18 % les mieux classés · Or III')
    expect(mine).toHaveTextContent('64 PL')
    expect(screen.getByText(/7\s133 joueurs classés cette saison\./)).toBeInTheDocument()
  })

  it('marks the line of the reader, private or public', async () => {
    stubLadder(
      ladder({
        rows: [named(1, 'Inès', 412), anonymous(2, 64, true)],
        mine: { position: 2, rank: GOLD_3, points: 64, topPercent: 67 },
      }),
    )
    renderAt('/ranked/java/ladder', signedIn())

    const best = await screen.findByRole('region', { name: 'Les meilleurs' })
    const [, mine] = within(best).getAllByRole('listitem')
    expect(mine).toHaveTextContent('Toi')
    expect(mine).not.toHaveTextContent('Joueur privé')
    expect(within(mine).queryByRole('link')).not.toBeInTheDocument()
  })

  it('writes the name on the line of a reader whose profile is public', async () => {
    stubLadder(
      ladder({
        rows: [{ ...named(1, 'Alice', 412), me: true }],
        players: 1,
        mine: { position: 1, rank: MASTER, points: 412, topPercent: 100 },
        publicProfile: true,
      }),
    )
    renderAt('/ranked/java/ladder', signedIn())

    const best = await screen.findByRole('region', { name: 'Les meilleurs' })
    const [mine] = within(best).getAllByRole('listitem')
    expect(mine).toHaveTextContent('Alice (toi)')
    expect(within(mine).getByRole('link', { name: 'Alice' })).toHaveAttribute('href', '/u/alice')
    expect(screen.getByText('1 joueur classé cette saison.')).toBeInTheDocument()
    expect(
      screen.getByText(/Le tien est public : ton nom figure sur ta ligne\./),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Régler mon profil public' })).toHaveAttribute(
      'href',
      '/profile',
    )
  })

  it('says a private profile is private, and links to the setting without changing it', async () => {
    const fetchMock = stubLadder(ladder())
    renderAt('/ranked/java/ladder', signedIn())

    expect(
      await screen.findByText(/Seuls les profils publics ont leur nom ici\. Le tien est privé/),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Rendre mon profil public' })).toHaveAttribute(
      'href',
      '/profile',
    )
    expect(sentRequests(fetchMock).every((request) => request.method === 'GET')).toBe(true)
  })

  it('says what is left to play to a reader still in placement', async () => {
    stubLadder({ ...ladder(), mine: null })
    renderAt('/ranked/java/ladder', signedIn())

    const mine = await screen.findByRole('region', { name: 'Ta place' })
    expect(
      await within(mine).findByText(
        'Tu n’es pas encore sur l’échelle : il te reste 3 duels de placement.',
      ),
    ).toBeInTheDocument()
    expect(within(mine).getByRole('link', { name: 'Jouer un duel' })).toHaveAttribute(
      'href',
      '/ranked?subject=java',
    )
  })

  it('says how to enter the ladder to a reader who has not played this season', async () => {
    stubApi({
      ...SIGNED_IN_API,
      '/api/v1/ranked/ladders/java': { body: { ...ladder(), mine: null } },
      '/api/v1/me/ranked': { body: { ...OVERVIEW, subjects: [] } },
    })
    renderAt('/ranked/java/ladder', signedIn())

    expect(
      await screen.findByText(
        'Tu n’es pas encore sur l’échelle : 5 duels de placement cette saison, et tu y entres.',
      ),
    ).toBeInTheDocument()
  })

  it('shows an empty state at the start of a season, rather than an empty list', async () => {
    stubLadder({ ...ladder({ players: 0, rows: [] }), mine: null })
    renderAt('/ranked/java/ladder', signedIn())

    expect(
      await screen.findByRole('heading', { name: 'Personne sur l’échelle pour l’instant' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Jouer un duel de placement' })).toHaveAttribute(
      'href',
      '/ranked?subject=java',
    )
    expect(screen.queryByRole('region', { name: 'Les meilleurs' })).not.toBeInTheDocument()
  })

  it('loads the next page on demand, and stops when every player is shown', async () => {
    const page = (index: number, count: number): RankedLadderRow[] =>
      Array.from({ length: count }, (_, row) => anonymous(index * 20 + row + 1, 400 - row))
    stubLadder(ladder({ players: 25, rows: page(0, 20) }))
    renderAt('/ranked/java/ladder', signedIn())

    const best = await screen.findByRole('region', { name: 'Les meilleurs' })
    expect(within(best).getAllByRole('listitem')).toHaveLength(20)
    const fetchMock = stubLadder(ladder({ players: 25, page: 1, rows: page(1, 5) }))
    await userEvent.click(within(best).getByRole('button', { name: 'Voir plus' }))

    await waitFor(() => expect(within(best).getAllByRole('listitem')).toHaveLength(25))
    expect(within(best).getAllByRole('listitem')[24]).toHaveTextContent('Place 25')
    expect(within(best).queryByRole('button', { name: 'Voir plus' })).not.toBeInTheDocument()
    const asked = sentRequests(fetchMock).find((request) => request.url.includes('/ladders/'))
    expect(new URL(asked!.url).searchParams.get('page')).toBe('1')
    expect(new URL(asked!.url).searchParams.get('size')).toBe('20')
  })

  it('keeps the rows shown and offers to try again when the next page fails', async () => {
    stubLadder(
      ladder({
        players: 40,
        rows: Array.from({ length: 20 }, (_, row) => anonymous(row + 1, 400 - row)),
      }),
    )
    renderAt('/ranked/java/ladder', signedIn())

    const best = await screen.findByRole('region', { name: 'Les meilleurs' })
    stubLadder({}, 500)
    await userEvent.click(within(best).getByRole('button', { name: 'Voir plus' }))

    expect(await within(best).findByRole('alert')).toHaveTextContent(
      'La suite n’a pas pu venir. Réessaie.',
    )
    expect(within(best).getAllByRole('listitem')).toHaveLength(20)
    expect(within(best).getByRole('button', { name: 'Voir plus' })).toBeEnabled()
  })

  it('says a subject without a ladder is unknown, with nothing to try again', async () => {
    stubLadder({ title: 'Introuvable', status: 404 }, 404)
    renderAt('/ranked/java/ladder', signedIn())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ce sujet n’existe pas, ou il n’a pas encore d’échelle.',
    )
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument()
  })

  it('offers to try again when the ladder cannot be loaded', async () => {
    stubLadder({}, 500)
    renderAt('/ranked/java/ladder', signedIn())

    expect(await screen.findByText('Impossible de charger l’échelle.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })
})
