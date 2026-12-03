import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DuoQuest, DuoQuestBoard, Friend, FriendLeague, Friends } from '../api/friends'
import { fakeSession, renderAt, sentRequests, SIGNED_IN_API, stubApi } from '../test/render'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

const FRIENDS = '/api/v1/me/friends'
const LEAGUE = '/api/v1/me/friends/league'
const QUESTS = '/api/v1/me/duo-quests'
const INVITATION = '/api/v1/me/friend-invitation'

const LINA_ID = '0193f6c2-0000-7000-8000-00000000000a'
const HUGO_ID = '0193f6c2-0000-7000-8000-00000000000b'
const QUEST_ID = '0193f6c2-0000-7000-8000-0000000000c1'
const TOKEN = 'q7Zr2mXv9KdP4tLsA8bNcH3yEw5uJ6fG'
const WEEK = { weekStart: '2026-11-30', weekEnd: '2026-12-06' }

function friend(overrides: Partial<Friend> = {}): Friend {
  return {
    friendshipId: LINA_ID,
    displayName: 'Lina',
    since: '2026-11-20T10:00:00Z',
    duoStreak: { days: 6, meDoneToday: false, friendDoneToday: true },
    week: [true, true, true, false, true, true, true],
    heldDays: 6,
    ...overrides,
  }
}

const HUGO = friend({
  friendshipId: HUGO_ID,
  displayName: 'Hugo',
  duoStreak: { days: 0, meDoneToday: false, friendDoneToday: false },
  week: [true, false, true, true, false, true, true],
  heldDays: 5,
})

const friends = (list: Friend[] = [friend(), HUGO]): Friends => ({
  ...WEEK,
  maxFriends: 50,
  friends: list,
})

const LEAGUE_BODY: FriendLeague = {
  ...WEEK,
  entries: [
    {
      rank: 1,
      displayName: 'Lina',
      me: false,
      friendshipId: LINA_ID,
      week: [true, true, true, false, true, true, true],
      heldDays: 6,
    },
    {
      rank: 2,
      displayName: 'Alice',
      me: true,
      week: [true, true, false, true, true, true, false],
      heldDays: 5,
    },
    {
      rank: 2,
      displayName: 'Hugo',
      me: false,
      friendshipId: HUGO_ID,
      week: [true, false, true, true, false, true, true],
      heldDays: 5,
    },
  ],
}

const KINDS: DuoQuestBoard['kinds'] = [
  { kind: 'LESSONS', target: 12, xp: 80 },
  { kind: 'REVIEWS', target: 150, xp: 80 },
  { kind: 'HELD_DAYS', target: 10, xp: 100 },
]

function quest(overrides: Partial<DuoQuest> = {}): DuoQuest {
  return {
    id: QUEST_ID,
    friendshipId: HUGO_ID,
    friendName: 'Hugo',
    kind: 'LESSONS',
    status: 'ACTIVE',
    proposedByMe: true,
    target: 12,
    xp: 80,
    progress: 7,
    myPart: 4,
    friendPart: 3,
    ...WEEK,
    daysLeft: 3,
    ...overrides,
  }
}

const board = (overrides: Partial<DuoQuestBoard> = {}): DuoQuestBoard => ({
  ...WEEK,
  proposals: [],
  kinds: KINDS,
  ...overrides,
})

const problem = (status: number, code: string) => ({
  status,
  body: { status, code, title: 'Refus', detail: 'Le détail du serveur.' },
})

type Responses = Parameters<typeof stubApi>[0]

/** Le faux serveur : un compte qui a deux amis, sans quête ni lien d'invitation. */
function stubFriends(responses: Responses = {}) {
  const all: Responses = {
    ...SIGNED_IN_API,
    [FRIENDS]: { body: friends() },
    [LEAGUE]: { body: LEAGUE_BODY },
    [QUESTS]: { body: board() },
    [INVITATION]: { body: { active: false } },
    ...responses,
  }
  return { fetchMock: stubApi(all), responses: all }
}

const sent = (fetchMock: ReturnType<typeof stubApi>, method: string) =>
  sentRequests(fetchMock)
    .filter((request) => request.method === method)
    .map((request) => new URL(request.url).pathname)

const region = (name: string) => screen.findByRole('region', { name })

afterEach(() => vi.unstubAllGlobals())

describe('the friends screen without a friend (ADR 0081)', () => {
  it('says what the screen is for, and leads to the invitation', async () => {
    stubFriends({
      [FRIENDS]: { body: friends([]) },
      [LEAGUE]: { body: { ...WEEK, entries: [] } },
    })
    renderAt('/friends', signedIn())

    expect(
      await screen.findByRole('heading', { level: 2, name: 'À deux, on tient mieux' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Amis' })).toBeInTheDocument()
    expect(screen.getByText(/Tu n’as pas encore d’amis ici/)).toBeInTheDocument()
    expect(screen.getByText(/Une ligue classée sur la régularité/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Inviter un ami' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'J’ai reçu un lien d’invitation' })).toHaveAttribute(
      'href',
      '/friends/invite',
    )
    // Ni ligue d'un seul joueur, ni quête, ni série.
    expect(screen.queryByRole('region', { name: 'Ligue de la semaine' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Quête à deux' })).not.toBeInTheDocument()
  })

  it('creates the link from the empty screen', async () => {
    const { fetchMock } = stubFriends({
      [FRIENDS]: { body: friends([]) },
      [LEAGUE]: { body: { ...WEEK, entries: [] } },
      [`POST ${INVITATION}`]: {
        status: 201,
        body: { token: TOKEN, expiresAt: '2026-12-09T10:00:00Z' },
      },
    })
    renderAt('/friends', signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Inviter un ami' }))

    expect(await screen.findByRole('textbox', { name: 'Ton lien d’invitation' })).toHaveValue(
      `${window.location.origin}/friends/invite#${TOKEN}`,
    )
    expect(sent(fetchMock, 'POST')).toEqual([INVITATION])
  })

  it('offers to try again when the friends cannot be read', async () => {
    const { responses } = stubFriends({ [LEAGUE]: { status: 500, body: {} } })
    renderAt('/friends', signedIn())

    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger tes amis.')
    responses[LEAGUE] = { body: LEAGUE_BODY }
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))

    expect(await region('Ligue de la semaine')).toBeInTheDocument()
  })
})

describe('the duo streak (ADR 0081)', () => {
  it.each([
    [false, true, 'Lina a tenu sa journée. À toi !'],
    [true, false, 'Tu as tenu ta journée. Au tour de Lina !'],
    [true, true, 'Vous avez tous les deux tenu votre journée. Bravo !'],
    [false, false, 'Personne n’a encore tenu sa journée. Qui commence ?'],
  ])(
    'says the word of the day when I am done: %s, and my friend: %s',
    async (meDoneToday, friendDoneToday, word) => {
      stubFriends({
        [FRIENDS]: {
          body: friends([friend({ duoStreak: { days: 6, meDoneToday, friendDoneToday } }), HUGO]),
        },
      })
      renderAt('/friends', signedIn())

      const banner = await region('6 jours avec Lina')
      expect(within(banner).getByText('Série à deux')).toBeInTheDocument()
      expect(within(banner).getByText(word)).toBeInTheDocument()
    },
  )

  it('counts a single day in the singular', async () => {
    stubFriends({
      [FRIENDS]: {
        body: friends([
          friend({ duoStreak: { days: 1, meDoneToday: true, friendDoneToday: true } }),
        ]),
      },
    })
    renderAt('/friends', signedIn())

    expect(await region('1 jour avec Lina')).toBeInTheDocument()
  })

  it('offers to start a streak with a friend who has none yet', async () => {
    stubFriends({ [FRIENDS]: { body: friends([HUGO]) } })
    renderAt('/friends', signedIn())

    expect(await region('Une série à lancer avec Hugo')).toBeInTheDocument()
  })
})

describe('the list of friends (ADR 0081)', () => {
  it('lists every friend with the duo streak and the held days of the week, in words too', async () => {
    stubFriends()
    renderAt('/friends', signedIn())

    const list = within(await region('Tes amis')).getAllByRole('listitem')
    expect(list).toHaveLength(2)
    expect(list[0]).toHaveTextContent('Lina')
    expect(list[0]).toHaveTextContent('Série à deux : 6 jours')
    expect(list[0]).toHaveTextContent('6 jours tenus sur 7')
    expect(list[1]).toHaveTextContent('Hugo')
    expect(list[1]).toHaveTextContent('Pas encore de série à deux')
    expect(list[1]).toHaveTextContent('5 jours tenus sur 7')
    expect(
      screen.getByText(
        'Seuls tes amis te voient ici. Ton profil reste privé tant que tu ne l’ouvres pas.',
      ),
    ).toBeInTheDocument()
  })

  it('removes a friend only after a confirmation that says the quest goes too', async () => {
    const { fetchMock, responses } = stubFriends({
      [`DELETE ${FRIENDS}/${HUGO_ID}`]: { status: 204, body: null },
    })
    renderAt('/friends', signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Retirer Hugo' }))

    const confirmation = screen.getByRole('group', { name: /Retirer Hugo de tes amis \?/ })
    expect(confirmation).toHaveTextContent('votre quête à deux en cours part avec elle')
    expect(confirmation).toHaveTextContent('Hugo ne reçoit aucun message.')
    expect(within(confirmation).getByRole('button', { name: 'Non, garder' })).toHaveFocus()
    expect(sent(fetchMock, 'DELETE')).toEqual([])

    responses[FRIENDS] = { body: friends([friend()]) }
    await userEvent.click(within(confirmation).getByRole('button', { name: 'Oui, retirer' }))

    await waitFor(() =>
      expect(
        within(screen.getByRole('region', { name: 'Tes amis' })).getAllByRole('listitem'),
      ).toHaveLength(1),
    )
    expect(sent(fetchMock, 'DELETE')).toEqual([`${FRIENDS}/${HUGO_ID}`])
  })

  it('keeps the friend when the removal is cancelled', async () => {
    const { fetchMock } = stubFriends()
    renderAt('/friends', signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Retirer Lina' }))
    await userEvent.click(screen.getByRole('button', { name: 'Non, garder' }))

    expect(screen.queryByRole('group', { name: /de tes amis \?/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retirer Lina' })).toBeInTheDocument()
    expect(sent(fetchMock, 'DELETE')).toEqual([])
  })

  it('says so when the friend was already gone', async () => {
    stubFriends({ [`DELETE ${FRIENDS}/${HUGO_ID}`]: problem(404, 'friend.not-found') })
    renderAt('/friends', signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Retirer Hugo' }))
    await userEvent.click(screen.getByRole('button', { name: 'Oui, retirer' }))

    expect(
      await screen.findByText('Cette personne ne fait plus partie de tes amis.'),
    ).toHaveAttribute('role', 'alert')
  })
})

describe('the league of the week (ADR 0081)', () => {
  it('ranks me and my friends on held days, ties sharing the rank the server gives', async () => {
    stubFriends()
    renderAt('/friends', signedIn())

    const league = await region('Ligue de la semaine')
    expect(within(league).getByText('Jours tenus')).toBeInTheDocument()
    const rows = within(league).getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      // Le rang, l'initiale de la pastille, le nom, les jours tenus en toutes lettres, puis en chiffre.
      'Rang 1LLina6 jours tenus sur 76',
      'Rang 2AToi5 jours tenus sur 75',
      'Rang 2HHugo5 jours tenus sur 75',
    ])
    // Sept pastilles par ligne, décoratives : le texte dit les jours tenus.
    expect(rows[0].querySelectorAll('[aria-hidden="true"] > span')).toHaveLength(7)
  })
})

describe('the duo quest (ADR 0081)', () => {
  it('proposes a quest to a chosen friend, among the kinds of the catalogue', async () => {
    const { fetchMock, responses } = stubFriends({
      [`POST ${QUESTS}`]: { status: 201, body: quest({ status: 'PROPOSED' }) },
    })
    renderAt('/friends', signedIn())

    const section = await region('Quête à deux')
    // Chaque sorte dit son objectif et l'XP qu'elle rapporte.
    expect(
      within(section).getByRole('button', { name: /12 leçons.*\+80 XP chacun/ }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(
      within(section).getByRole('button', { name: /150 cartes.*\+80 XP chacun/ }),
    ).toBeInTheDocument()
    await userEvent.click(within(section).getByRole('button', { name: 'Hugo' }))
    await userEvent.click(
      within(section).getByRole('button', { name: /10 jours tenus.*\+100 XP chacun/ }),
    )
    responses[QUESTS] = {
      body: board({
        quest: quest({
          status: 'PROPOSED',
          kind: 'HELD_DAYS',
          target: 10,
          xp: 100,
          progress: null,
          myPart: null,
          friendPart: null,
        }),
      }),
    }
    await userEvent.click(within(section).getByRole('button', { name: 'Proposer la quête' }))

    expect(
      await within(section).findByText('En attente de la réponse de Hugo.'),
    ).toBeInTheDocument()
    expect(
      within(section).getByText('Avec Hugo : tenir 10 jours à vous deux cette semaine'),
    ).toBeInTheDocument()
    const proposal = sentRequests(fetchMock).find((request) => request.method === 'POST')
    expect(await proposal?.json()).toEqual({ friendshipId: HUGO_ID, kind: 'HELD_DAYS' })
  })

  it('names the only friend on the button, without asking who', async () => {
    stubFriends({ [FRIENDS]: { body: friends([friend()]) } })
    renderAt('/friends', signedIn())

    const section = await region('Quête à deux')
    expect(within(section).getByRole('button', { name: 'Proposer à Lina' })).toBeInTheDocument()
    expect(within(section).queryByText('Avec qui ?')).not.toBeInTheDocument()
  })

  it('says that a quest is already running when the server refuses another', async () => {
    stubFriends({
      [`POST ${QUESTS}`]: problem(409, 'friend.duo-quest-already-running'),
    })
    renderAt('/friends', signedIn())

    const section = await region('Quête à deux')
    await userEvent.click(within(section).getByRole('button', { name: 'Proposer la quête' }))

    expect(await within(section).findByRole('alert')).toHaveTextContent(
      'Tu es déjà engagé dans une quête à deux cette semaine. Termine-la, ou retire-la, avant d’en commencer une autre.',
    )
  })

  it('shows the quest in progress: the goal, both parts and the days left', async () => {
    stubFriends({ [QUESTS]: { body: board({ quest: quest() }) } })
    renderAt('/friends', signedIn())

    const section = await region('Quête à deux')
    expect(within(section).getByText('Encore 3 jours')).toBeInTheDocument()
    expect(
      within(section).getByText('Avec Hugo : terminer 12 leçons cette semaine'),
    ).toBeInTheDocument()
    expect(within(section).getByRole('img', { name: '7 leçons sur 12' })).toBeInTheDocument()
    expect(within(section).getByText('7 / 12')).toBeInTheDocument()
    expect(within(section).getByText('Toi : 4 · Hugo : 3')).toBeInTheDocument()
    // Une quête en cours : on n'en propose pas une autre.
    expect(within(section).queryByRole('button', { name: /^Proposer/ })).not.toBeInTheDocument()
  })

  it('draws a long quest on a bar, and says the last day', async () => {
    stubFriends({
      [QUESTS]: {
        body: board({
          quest: quest({
            kind: 'REVIEWS',
            target: 150,
            progress: 90,
            myPart: 50,
            friendPart: 40,
            daysLeft: 1,
          }),
        }),
      },
    })
    renderAt('/friends', signedIn())

    const section = await region('Quête à deux')
    expect(within(section).getByText('Dernier jour')).toBeInTheDocument()
    expect(within(section).getByRole('progressbar', { name: '90 cartes sur 150' })).toHaveAttribute(
      'value',
      '90',
    )
  })

  it('abandons the quest in progress only after a confirmation', async () => {
    const { fetchMock, responses } = stubFriends({
      [QUESTS]: { body: board({ quest: quest() }) },
      [`DELETE ${QUESTS}/${QUEST_ID}`]: { status: 204, body: null },
    })
    renderAt('/friends', signedIn())

    const section = await region('Quête à deux')
    await userEvent.click(within(section).getByRole('button', { name: 'Abandonner la quête' }))
    expect(within(section).getByRole('group')).toHaveTextContent(
      'Abandonner cette quête ? Elle s’efface pour Hugo aussi',
    )
    expect(sent(fetchMock, 'DELETE')).toEqual([])

    responses[QUESTS] = { body: board() }
    await userEvent.click(within(section).getByRole('button', { name: 'Oui, abandonner' }))

    expect(
      await within(section).findByRole('button', { name: 'Proposer la quête' }),
    ).toBeInTheDocument()
    expect(sent(fetchMock, 'DELETE')).toEqual([`${QUESTS}/${QUEST_ID}`])
  })

  it('keeps the quest when abandoning is cancelled', async () => {
    const { fetchMock } = stubFriends({ [QUESTS]: { body: board({ quest: quest() }) } })
    renderAt('/friends', signedIn())

    const section = await region('Quête à deux')
    await userEvent.click(within(section).getByRole('button', { name: 'Abandonner la quête' }))
    await userEvent.click(within(section).getByRole('button', { name: 'Non, continuer' }))

    expect(within(section).getByRole('button', { name: 'Abandonner la quête' })).toBeInTheDocument()
    expect(sent(fetchMock, 'DELETE')).toEqual([])
  })

  it('cancels my own proposal after a confirmation', async () => {
    const pending = quest({ status: 'PROPOSED', progress: null, myPart: null, friendPart: null })
    const { fetchMock, responses } = stubFriends({
      [QUESTS]: { body: board({ quest: pending }) },
      [`DELETE ${QUESTS}/${QUEST_ID}`]: { status: 204, body: null },
    })
    renderAt('/friends', signedIn())

    const section = await region('Quête à deux')
    expect(within(section).getByText('En attente de la réponse de Hugo.')).toBeInTheDocument()
    // Rien n'est lu de l'ami tant qu'il n'a pas accepté : pas de progression.
    expect(within(section).queryByRole('img')).not.toBeInTheDocument()
    await userEvent.click(within(section).getByRole('button', { name: 'Annuler ma proposition' }))
    responses[QUESTS] = { body: board() }
    await userEvent.click(within(section).getByRole('button', { name: 'Oui, annuler' }))

    expect(
      await within(section).findByRole('button', { name: 'Proposer la quête' }),
    ).toBeInTheDocument()
    expect(sent(fetchMock, 'DELETE')).toEqual([`${QUESTS}/${QUEST_ID}`])
  })

  it('shows a finished quest with the XP earned, once, and nothing to abandon', async () => {
    stubFriends({
      [QUESTS]: {
        body: board({
          quest: quest({
            status: 'COMPLETED',
            progress: 12,
            myPart: 7,
            friendPart: 5,
            daysLeft: 2,
          }),
        }),
      },
    })
    renderAt('/friends', signedIn())

    const section = await region('Quête à deux')
    expect(within(section).getByText('Quête terminée !')).toBeInTheDocument()
    expect(within(section).getAllByText(/80 XP/)).toHaveLength(1)
    expect(within(section).getByText(/Vous avez gagné 80 XP chacun/)).toBeInTheDocument()
    expect(within(section).queryByRole('button')).not.toBeInTheDocument()
    expect(within(section).queryByText(/Encore/)).not.toBeInTheDocument()
  })

  it('accepts the quest a friend proposes', async () => {
    const proposal = quest({
      status: 'PROPOSED',
      proposedByMe: false,
      friendshipId: LINA_ID,
      friendName: 'Lina',
      progress: null,
      myPart: null,
      friendPart: null,
    })
    const { fetchMock, responses } = stubFriends({
      [QUESTS]: { body: board({ proposals: [proposal] }) },
      [`PUT ${QUESTS}/${QUEST_ID}/acceptance`]: { body: { ...proposal, status: 'ACTIVE' } },
    })
    renderAt('/friends', signedIn())

    const section = await region('Quête à deux')
    expect(within(section).getByText('Une proposition pour toi')).toBeInTheDocument()
    expect(
      within(section).getByText(/te propose de terminer 12 leçons cette semaine/),
    ).toBeInTheDocument()
    responses[QUESTS] = {
      body: board({
        quest: { ...proposal, status: 'ACTIVE', progress: 3, myPart: 1, friendPart: 2 },
      }),
    }
    await userEvent.click(
      within(section).getByRole('button', { name: 'Accepter la quête de Lina' }),
    )

    expect(await within(section).findByText('Toi : 1 · Lina : 2')).toBeInTheDocument()
    expect(within(section).queryByText('Une proposition pour toi')).not.toBeInTheDocument()
    expect(sent(fetchMock, 'PUT')).toEqual([`${QUESTS}/${QUEST_ID}/acceptance`])
  })

  it('refuses the quest a friend proposes', async () => {
    const proposal = quest({ status: 'PROPOSED', proposedByMe: false, progress: null })
    const { fetchMock, responses } = stubFriends({
      [QUESTS]: { body: board({ proposals: [proposal] }) },
      [`DELETE ${QUESTS}/${QUEST_ID}`]: { status: 204, body: null },
    })
    renderAt('/friends', signedIn())

    const section = await region('Quête à deux')
    responses[QUESTS] = { body: board() }
    await userEvent.click(
      await within(section).findByRole('button', { name: 'Refuser la quête de Hugo' }),
    )

    await waitFor(() =>
      expect(within(section).queryByText('Une proposition pour toi')).not.toBeInTheDocument(),
    )
    expect(sent(fetchMock, 'DELETE')).toEqual([`${QUESTS}/${QUEST_ID}`])
  })

  it('says why a proposal cannot be accepted while another quest is running', async () => {
    const proposal = quest({
      id: '0193f6c2-0000-7000-8000-0000000000c2',
      status: 'PROPOSED',
      proposedByMe: false,
      friendshipId: LINA_ID,
      friendName: 'Lina',
      progress: null,
    })
    stubFriends({
      [QUESTS]: { body: board({ quest: quest(), proposals: [proposal] }) },
      [`PUT ${QUESTS}/${proposal.id}/acceptance`]: problem(409, 'friend.duo-quest-already-running'),
    })
    renderAt('/friends', signedIn())

    const section = await region('Quête à deux')
    await userEvent.click(
      within(section).getByRole('button', { name: 'Accepter la quête de Lina' }),
    )

    expect(
      await within(section).findByText(/Tu es déjà engagé dans une quête à deux/),
    ).toHaveAttribute('role', 'alert')
  })
})

describe('inviting a friend (ADR 0081)', () => {
  const CREATED = { status: 201, body: { token: TOKEN, expiresAt: '2026-12-09T10:00:00Z' } }
  const LINK = `${window.location.origin}/friends/invite#${TOKEN}`

  it('creates the link at once when none is active, with the token in the fragment and its expiry', async () => {
    const { fetchMock } = stubFriends({ [`POST ${INVITATION}`]: CREATED })
    renderAt('/friends', signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Inviter' }))

    const panel = await region('Inviter un ami')
    expect(
      await within(panel).findByRole('textbox', { name: 'Ton lien d’invitation' }),
    ).toHaveValue(LINK)
    expect(panel).toHaveTextContent('Il marche jusqu’au 9 décembre 2026')
    expect(panel).toHaveTextContent('il ne se réaffichera pas')
    expect(sent(fetchMock, 'POST')).toEqual([INVITATION])
    // Le jeton n'est dans aucune adresse demandée au serveur, ni gardé sur l'appareil.
    expect(
      sentRequests(fetchMock)
        .map((request) => request.url)
        .join('\n'),
    ).not.toContain(TOKEN)
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(TOKEN)
  })

  it('warns before replacing a link that still works', async () => {
    const { fetchMock } = stubFriends({
      [INVITATION]: { body: { active: true, expiresAt: '2026-12-05T10:00:00Z' } },
      [`POST ${INVITATION}`]: CREATED,
    })
    renderAt('/friends', signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Inviter' }))

    const panel = await region('Inviter un ami')
    expect(panel).toHaveTextContent('Tu as déjà un lien qui marche, jusqu’au 5 décembre 2026.')
    expect(panel).toHaveTextContent('en créer un nouveau arrête l’ancien')
    expect(sent(fetchMock, 'POST')).toEqual([])

    await userEvent.click(within(panel).getByRole('button', { name: 'Remplacer mon lien' }))

    expect(
      await within(panel).findByRole('textbox', { name: 'Ton lien d’invitation' }),
    ).toHaveValue(LINK)
    expect(sent(fetchMock, 'POST')).toEqual([INVITATION])
  })

  it('copies the link', async () => {
    stubFriends({ [`POST ${INVITATION}`]: CREATED })
    const user = userEvent.setup()
    renderAt('/friends', signedIn())

    await user.click(await screen.findByRole('button', { name: 'Inviter' }))
    await user.click(await screen.findByRole('button', { name: 'Copier le lien' }))

    expect(await screen.findByText('Lien copié.')).toHaveAttribute('role', 'status')
    expect(await navigator.clipboard.readText()).toBe(LINK)
  })

  it('shares the link through the phone when it can', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    stubFriends({ [`POST ${INVITATION}`]: CREATED })
    renderAt('/friends', signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Inviter' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Partager' }))

    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: LINK }))
    Reflect.deleteProperty(navigator, 'share')
  })

  it('revokes the link, which then has to be created again', async () => {
    const { fetchMock } = stubFriends({
      [`POST ${INVITATION}`]: CREATED,
      [`DELETE ${INVITATION}`]: { status: 204, body: null },
    })
    renderAt('/friends', signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Inviter' }))
    const panel = await region('Inviter un ami')
    await userEvent.click(await within(panel).findByRole('button', { name: 'Révoquer mon lien' }))

    expect(
      await within(panel).findByText('Ton lien est révoqué : il ne marche plus.'),
    ).toBeInTheDocument()
    expect(within(panel).queryByRole('textbox')).not.toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Créer mon lien' })).toBeInTheDocument()
    expect(
      within(panel).queryByRole('button', { name: 'Révoquer mon lien' }),
    ).not.toBeInTheDocument()
    expect(sent(fetchMock, 'DELETE')).toEqual([INVITATION])
  })

  it('keeps the link while the screen stays open, and says when the server does not answer', async () => {
    const { responses } = stubFriends({})
    renderAt('/friends', signedIn())

    // Sans réponse prévue, le faux serveur échoue comme un réseau coupé.
    await userEvent.click(await screen.findByRole('button', { name: 'Inviter' }))
    const panel = await region('Inviter un ami')
    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      'Le serveur ne répond pas : tu es peut-être hors ligne.',
    )

    responses[`POST ${INVITATION}`] = CREATED
    await userEvent.click(within(panel).getByRole('button', { name: 'Créer mon lien' }))
    await within(panel).findByRole('textbox', { name: 'Ton lien d’invitation' })
    await userEvent.click(within(panel).getByRole('button', { name: 'Fermer' }))
    expect(screen.queryByRole('region', { name: 'Inviter un ami' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Inviter' }))

    expect(await screen.findByRole('textbox', { name: 'Ton lien d’invitation' })).toHaveValue(LINK)
  })
})

describe('the ways to the friends screen (ADR 0081)', () => {
  it('opens it from the side menu, the home and the profile, never from a fifth tab', async () => {
    stubFriends()
    renderAt('/friends', signedIn())

    await region('Ligue de la semaine')
    const navigation = screen.getByRole('navigation', { name: 'Navigation principale' })
    expect(within(navigation).getAllByRole('link')).toHaveLength(4)
    const side = screen.getByRole('link', { name: 'Amis' })
    expect(side).toHaveAttribute('href', '/friends')
    expect(side).toHaveAttribute('aria-current', 'page')
    // Sur un téléphone, il n'est pas affiché : l'accueil et le profil y mènent.
    expect(side).toHaveClass('hidden', 'md:flex')
  })

  it('asks a visitor to sign in', async () => {
    stubApi({})
    renderAt('/friends')

    expect(await screen.findByRole('heading', { name: 'Connexion requise' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Amis' })).not.toBeInTheDocument()
  })
})
