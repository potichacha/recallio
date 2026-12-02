import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import {
  fakeSession,
  renderAt,
  sentRequests,
  SIGNED_IN_API,
  stubApi,
  TEST_PROFILE,
} from '../test/render'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

const BATCHES = '/api/v1/admin/access-code-batches'
const ADMIN_API = {
  ...SIGNED_IN_API,
  '/api/v1/me': { body: { ...TEST_PROFILE, roles: ['admin'] } },
}
const FORBIDDEN = { status: 403, body: { status: 403, code: 'forbidden', detail: 'Refusé.' } }

const batch = (overrides: Record<string, unknown> = {}) => ({
  id: 'b1',
  label: 'Testeurs de décembre',
  plusDays: 90,
  maxRedemptionsPerCode: 1,
  codeCount: 3,
  usedCodes: 1,
  redemptions: 1,
  createdAt: '2026-12-01T10:00:00Z',
  expiresAt: null,
  expired: false,
  revokedAt: null,
  ...overrides,
})

const page = (items: unknown[], totalPages = 1) => ({
  body: { items, page: 0, size: 20, totalItems: items.length, totalPages },
})

const CODES = ['K7QW2-M9XDF-4TLPA-8RBNC-H3VYE', 'A2B3C-D4E5F-G6H7J-K8L9M-N2P3Q']

type Responses = Parameters<typeof stubApi>[0]

describe('the access code batches of the admins (ADR 0079)', () => {
  it('lists the batches: what they give, their codes, their expiry and what they are worth', async () => {
    stubApi({
      ...ADMIN_API,
      [BATCHES]: page([
        batch(),
        batch({ id: 'b2', label: 'École', expiresAt: '2026-11-15T12:00:00Z', expired: true }),
        batch({ id: 'b3', label: 'Fuite', revokedAt: '2026-11-20T12:00:00Z' }),
      ]),
    })
    renderAt('/admin/access-codes', signedIn())

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Codes d’accès' }),
    ).toBeInTheDocument()
    const rows = within(await screen.findByRole('table')).getAllByRole('row')
    expect(rows.map((row) => Array.from(row.children, (cell) => cell.textContent))).toEqual([
      ['Libellé', 'Jours de Plus', 'Codes', 'Codes utilisés', 'Expire le', 'État'],
      ['Testeurs de décembre', '90', '3', '1', 'Jamais', 'Actif'],
      ['École', '90', '3', '1', '15 nov. 2026', 'Expiré'],
      ['Fuite', '90', '3', '1', 'Jamais', 'Révoqué'],
    ])
    expect(screen.getByRole('link', { name: 'Testeurs de décembre' })).toHaveAttribute(
      'href',
      '/admin/access-codes/b1',
    )
  })

  it('says that there is no batch yet', async () => {
    stubApi({ ...ADMIN_API, [BATCHES]: page([]) })
    renderAt('/admin/access-codes', signedIn())

    expect(await screen.findByText('Aucun lot pour l’instant.')).toBeInTheDocument()
  })

  it('moves from one page of batches to the next', async () => {
    const fetchMock = stubApi({ ...ADMIN_API, [BATCHES]: page([batch()], 2) })
    renderAt('/admin/access-codes', signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Suivants' }))

    await waitFor(() =>
      expect(
        sentRequests(fetchMock)
          .map((request) => new URL(request.url))
          .filter((url) => url.pathname === BATCHES)
          .map((url) => url.searchParams.get('page')),
      ).toEqual(['0', '1']),
    )
  })

  it('creates a batch within the bounds of the server, and shows its codes this one time', async () => {
    const responses: Responses = {
      ...ADMIN_API,
      [BATCHES]: page([]),
      [`POST ${BATCHES}`]: {
        status: 201,
        body: { batch: batch({ label: 'Promo', codeCount: 2, usedCodes: 0 }), codes: CODES },
      },
    }
    const fetchMock = stubApi(responses)
    const user = userEvent.setup()
    renderAt('/admin/access-codes', signedIn())

    const form = within(await screen.findByRole('form', { name: 'Créer un lot' }))
    const count = form.getByRole('spinbutton', { name: 'Nombre de codes (1 à 200)' })
    const plusDays = form.getByRole('spinbutton', { name: /^Jours de Plus par code/ })
    const accounts = form.getByRole('spinbutton', { name: /^Comptes par code/ })
    expect(
      [count, plusDays, accounts].map((input) => [
        input.getAttribute('min'),
        input.getAttribute('max'),
      ]),
    ).toEqual([
      ['1', '200'],
      ['1', '3650'],
      ['1', '10000'],
    ])
    expect(form.getByRole('textbox', { name: 'Libellé' })).toHaveAttribute('maxlength', '100')

    await user.type(form.getByRole('textbox', { name: 'Libellé' }), 'Promo')
    await user.clear(count)
    await user.type(count, '2')
    await user.clear(plusDays)
    await user.type(plusDays, '90')
    responses[BATCHES] = page([batch({ label: 'Promo', codeCount: 2, usedCodes: 0 })])
    await user.click(form.getByRole('button', { name: 'Créer le lot' }))

    // Les codes, aussitôt, avec l'avertissement : ils ne reviendront pas.
    const created = await screen.findByRole('region', { name: '2 codes créés pour « Promo »' })
    expect(
      within(created)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(CODES)
    expect(created).toHaveTextContent('Note-les maintenant : ils ne seront plus jamais affichés.')
    expect(within(created).getByRole('heading', { level: 2 })).toHaveFocus()

    const sent = sentRequests(fetchMock).find((request) => request.method === 'POST')!
    expect(await sent.json()).toEqual({
      label: 'Promo',
      codeCount: 2,
      plusDays: 90,
      maxRedemptionsPerCode: 1,
    })
    // La liste est relue : le lot y est, sans ses codes.
    expect(await screen.findByRole('link', { name: 'Promo' })).toBeInTheDocument()

    // « Copier tout » : un code par ligne.
    await user.click(within(created).getByRole('button', { name: 'Copier tout' }))
    expect(await within(created).findByRole('status')).toHaveTextContent('Codes copiés.')
    expect(await navigator.clipboard.readText()).toBe(CODES.join('\n'))

    // Rien n'est gardé hors de l'écran, et les codes s'effacent dès qu'ils sont notés.
    expect(
      JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }),
    ).not.toContain('K7QW2')
    await user.click(within(created).getByRole('button', { name: 'J’ai noté les codes' }))
    expect(screen.queryByText(CODES[0])).not.toBeInTheDocument()
    expect(screen.getByRole('main')).not.toHaveTextContent('K7QW2')
  })

  it('sends the expiry as the end of the chosen day', async () => {
    const fetchMock = stubApi({
      ...ADMIN_API,
      [BATCHES]: page([]),
      [`POST ${BATCHES}`]: { status: 201, body: { batch: batch(), codes: [CODES[0]] } },
    })
    renderAt('/admin/access-codes', signedIn())

    const form = within(await screen.findByRole('form', { name: 'Créer un lot' }))
    await userEvent.type(form.getByRole('textbox', { name: 'Libellé' }), 'Promo')
    await userEvent.type(form.getByLabelText('Expire le (facultatif)'), '2031-06-30')
    await userEvent.click(form.getByRole('button', { name: 'Créer le lot' }))

    await screen.findByRole('region', { name: /^1 code créé pour/ })
    const sent = sentRequests(fetchMock).find((request) => request.method === 'POST')!
    const { expiresAt } = (await sent.json()) as { expiresAt: string }
    expect(new Date(expiresAt)).toEqual(new Date('2031-06-30T23:59:59.999'))
  })

  it('says why the server refused a batch', async () => {
    stubApi({
      ...ADMIN_API,
      [BATCHES]: page([]),
      [`POST ${BATCHES}`]: {
        status: 422,
        body: {
          status: 422,
          code: 'entitlement.expiry-in-the-past',
          detail: 'Cette date est déjà passée.',
        },
      },
    })
    renderAt('/admin/access-codes', signedIn())

    const form = within(await screen.findByRole('form', { name: 'Créer un lot' }))
    await userEvent.type(form.getByRole('textbox', { name: 'Libellé' }), 'Promo')
    await userEvent.click(form.getByRole('button', { name: 'Créer le lot' }))

    expect(await form.findByRole('alert')).toHaveTextContent('Cette date est déjà passée.')
    expect(screen.queryByRole('region', { name: /créé/ })).not.toBeInTheDocument()
  })

  it('refuses the page to a user who is not an admin, without showing the form', async () => {
    stubApi({ ...SIGNED_IN_API, [BATCHES]: FORBIDDEN })
    renderAt('/admin/access-codes', signedIn())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cette page est réservée aux administrateurs.',
    )
    expect(screen.queryByRole('form', { name: 'Créer un lot' })).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('is reached from the profile of an admin', async () => {
    stubApi({ ...ADMIN_API, '/api/v1/subjects': { body: [] } })
    renderAt('/profile', signedIn())

    expect(await screen.findByRole('link', { name: 'Codes d’accès' })).toHaveAttribute(
      'href',
      '/admin/access-codes',
    )
  })
})

describe('a batch of access codes (ADR 0079)', () => {
  const DETAIL = `${BATCHES}/b1`
  const detail = (overrides: Record<string, unknown> = {}) => ({
    body: {
      batch: batch(overrides),
      codes: [
        { suffix: '3VYE', redemptions: 1 },
        { suffix: '2P3Q', redemptions: 0 },
        { suffix: '2P3Q', redemptions: 0 },
      ],
    },
  })

  it('shows what the batch gives and each code by its last characters only', async () => {
    stubApi({ ...ADMIN_API, [DETAIL]: detail() })
    renderAt('/admin/access-codes/b1', signedIn())

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Testeurs de décembre' }),
    ).toBeInTheDocument()
    const facts = Object.fromEntries(
      screen
        .getAllByRole('term')
        .map((term) => [term.textContent, term.nextElementSibling?.textContent]),
    )
    expect(facts).toEqual({
      État: 'Actif',
      'Créé le': '1 déc. 2026',
      'Expire le': 'Jamais',
      'Jours de Plus par code': '90',
      'Comptes par code': '1',
      'Codes utilisés': '1 sur 3',
      Utilisations: '1',
    })
    const codes = within(screen.getByRole('region', { name: 'Codes' })).getAllByRole('listitem')
    expect(codes.map((code) => code.textContent)).toEqual([
      '…se termine par 3VYE1 utilisation sur 1',
      '…se termine par 2P3Q0 utilisation sur 1',
      '…se termine par 2P3Q0 utilisation sur 1',
    ])
  })

  it('revokes the batch only after a confirmation that says what it changes', async () => {
    const responses: Responses = {
      ...ADMIN_API,
      [DETAIL]: detail(),
      [`PUT ${DETAIL}/revocation`]: { body: batch({ revokedAt: '2026-12-02T12:00:00Z' }) },
    }
    const fetchMock = stubApi(responses)
    renderAt('/admin/access-codes/b1', signedIn())

    await userEvent.click(await screen.findByRole('button', { name: 'Révoquer le lot' }))
    const puts = () => sentRequests(fetchMock).filter((request) => request.method === 'PUT')
    expect(puts()).toEqual([])
    const confirmation = screen.getByRole('group', { name: 'Révoquer ce lot ?' })
    expect(confirmation).toHaveTextContent('Ses codes encore libres ne marcheront plus')
    expect(confirmation).toHaveTextContent(
      'Les comptes qui ont déjà utilisé un code gardent leurs jours de Plus.',
    )

    // « Annuler » ne fait rien partir.
    await userEvent.click(within(confirmation).getByRole('button', { name: 'Annuler' }))
    expect(puts()).toEqual([])

    await userEvent.click(screen.getByRole('button', { name: 'Révoquer le lot' }))
    responses[DETAIL] = detail({ revokedAt: '2026-12-02T12:00:00Z' })
    await userEvent.click(screen.getByRole('button', { name: 'Oui, révoquer' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Lot révoqué le 2 déc. 2026 : ses codes ne marchent plus.',
    )
    expect(puts()).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Révoquer le lot' })).not.toBeInTheDocument()
  })

  it('says that a batch does not exist', async () => {
    stubApi({ ...ADMIN_API, [DETAIL]: { status: 404, body: { status: 404, code: 'not-found' } } })
    renderAt('/admin/access-codes/b1', signedIn())

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Lot introuvable' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Retour aux lots' })).toHaveAttribute(
      'href',
      '/admin/access-codes',
    )
  })

  it('refuses the batch to a user who is not an admin', async () => {
    stubApi({ ...SIGNED_IN_API, [DETAIL]: FORBIDDEN })
    renderAt('/admin/access-codes/b1', signedIn())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cette page est réservée aux administrateurs.',
    )
  })
})
