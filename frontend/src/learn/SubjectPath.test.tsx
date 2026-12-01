import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { TourOutline } from '../api/tour'
import {
  fakeSession,
  renderAt,
  SIGNED_IN_API,
  stubApi,
  TEST_PROFILE,
  TEST_SUBJECTS,
} from '../test/render'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

const entry = (slug: string, title: string, pageCount = 1) => ({ slug, title, pageCount })

/** Le Tour de Java des tests : une unité faite, « Les collections » en cours, « Les flux » à venir. */
const TOUR: TourOutline = {
  subjectSlug: 'java',
  subjectTitle: 'Java',
  domains: [
    {
      id: 'bases',
      title: 'Les bases',
      chapters: [
        {
          id: 'premiers-pas',
          title: 'Premiers pas',
          notions: [entry('bienvenue', 'Bienvenue')],
          exercises: [],
        },
        {
          id: 'collections',
          title: 'Les collections',
          notions: [
            entry('list', 'List et ArrayList'),
            entry('set', 'Set et HashSet', 2),
            entry('map', 'Map et HashMap'),
          ],
          exercises: [{ notion: 'map', cardId: 'c1', summary: 'Compter les mots' }],
        },
        {
          id: 'flux',
          title: 'Les flux',
          notions: [entry('lambdas', 'Les lambdas'), entry('filter', 'filter et map')],
          exercises: [],
        },
      ],
    },
  ],
}

const IN_THE_COLLECTIONS = {
  validatedNotions: ['bienvenue', 'list'],
  knownNotions: [],
  lastPage: { notion: 'set', page: 2 },
}

const DUE = (dueNow: number) => ({
  overall: { total: 30, seen: 12, mastered: 4, dueNow, dueToday: dueNow },
  newToday: 8,
  subjects: [],
})

function stubPath(extra: Record<string, { status?: number; body: unknown }> = {}) {
  return stubApi({
    ...SIGNED_IN_API,
    '/api/v1/subjects': { body: TEST_SUBJECTS },
    '/api/v1/me/review-stats': { body: DUE(12) },
    '/api/v1/subjects/java/tour': { body: TOUR },
    '/api/v1/me/tour/java': { body: IN_THE_COLLECTIONS },
    ...extra,
  })
}

describe('the path of the door « Apprendre » (ADR 0077)', () => {
  it('opens on the path of the subject one follows, unit by unit', async () => {
    stubPath()
    renderAt('/learn', signedIn())

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ton chemin en Java' }),
    ).toBeInTheDocument()
    const units = within(await screen.findByRole('list', { name: 'Les unités' }))
    expect(units.getByRole('region', { name: 'Premiers pas' })).toHaveTextContent(
      'Unité 1 · terminée',
    )
    expect(units.getByRole('region', { name: 'Les collections' })).toHaveTextContent(
      'Unité 2 · 1 leçon sur 3',
    )
    expect(units.getByRole('region', { name: 'Les flux' })).toHaveTextContent('Unité 3 · 2 leçons')
  })

  it('shows the lessons of the unit in progress: done, in progress, to come, then its exercise', async () => {
    stubPath()
    renderAt('/learn', signedIn())

    const lessons = within(
      await screen.findByRole('list', { name: 'Les leçons de l’unité Les collections' }),
    )
    expect(lessons.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'List et ArrayList : terminée',
      'Leçon en cours : Set et HashSet Continuer',
      'Map et HashMap : à venir',
      'Exercice : Compter les mots',
    ])
    // La leçon en cours reprend à la page où l'on s'était arrêté.
    const current = lessons.getByRole('link', { name: /^Leçon en cours/ })
    expect(current).toHaveAttribute('href', '/subjects/java/tour/set?page=2')
    expect(current).toHaveAttribute('aria-current', 'step')
    // Une leçon à venir s'ouvre : le Tour se lit librement.
    expect(lessons.getByRole('link', { name: /^Map et HashMap/ })).toHaveAttribute(
      'href',
      '/subjects/java/tour/map',
    )
    expect(lessons.getByRole('link', { name: /^Exercice/ })).toHaveAttribute(
      'href',
      '/subjects/java/practice/map?from=tour&card=c1',
    )
  })

  it('says « Commencer » for a lesson never opened', async () => {
    stubPath({
      '/api/v1/me/tour/java': {
        body: { validatedNotions: [], knownNotions: [], lastPage: null },
      },
    })
    renderAt('/learn', signedIn())

    const first = await screen.findByRole('link', {
      name: /^Leçon en cours\s*:\s*Bienvenue\s*Commencer$/,
    })
    expect(first).toHaveAttribute('href', '/subjects/java/tour/bienvenue')
  })

  it('keeps the lessons of the other units folded, one click away', async () => {
    stubPath()
    renderAt('/learn', signedIn())

    const later = await screen.findByRole('region', { name: 'Les flux' })
    const lambdas = within(later).getByRole('link', { name: /^Les lambdas/, hidden: true })
    expect(lambdas).not.toBeVisible()
    await userEvent.click(within(later).getByRole('heading', { name: 'Les flux' }))
    expect(lambdas).toBeVisible()
  })

  it('leads to the reviews of the day, with the cards due', async () => {
    stubPath()
    renderAt('/learn', signedIn())

    expect(
      await screen.findByRole('link', { name: /^Révisions du jour\s*:\s*12 à revoir$/ }),
    ).toHaveAttribute('href', '/review')
  })

  it('still leads to the reviews of the day when nothing is due', async () => {
    stubPath({ '/api/v1/me/review-stats': { body: DUE(0) } })
    renderAt('/learn', signedIn())

    await screen.findByRole('list', { name: 'Les unités' })
    expect(screen.getByRole('link', { name: 'Révisions du jour' })).toHaveAttribute(
      'href',
      '/review',
    )
  })

  it('switches to the path of another followed subject', async () => {
    stubPath({
      '/api/v1/me': { body: { ...TEST_PROFILE, followedSubjects: ['java', 'go'] } },
      '/api/v1/subjects/go/tour': { body: { ...TOUR, subjectSlug: 'go', subjectTitle: 'Go' } },
      '/api/v1/me/tour/go': { body: { validatedNotions: [], knownNotions: [], lastPage: null } },
    })
    const router = renderAt('/learn', signedIn())

    const subject = await screen.findByRole('combobox', { name: 'Sujet' })
    expect(subject).toHaveValue('java')
    await userEvent.selectOptions(subject, 'Go')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ton chemin en Go' }),
    ).toBeInTheDocument()
    expect(router.state.location.search).toBe('?subject=go')
  })

  it('opens on the subject of the last session on this device', async () => {
    localStorage.setItem('recallio.review-session', JSON.stringify({ subject: 'go', minutes: 5 }))
    stubPath({
      '/api/v1/me': { body: { ...TEST_PROFILE, followedSubjects: ['java', 'go'] } },
      '/api/v1/subjects/go/tour': { body: { ...TOUR, subjectSlug: 'go', subjectTitle: 'Go' } },
      '/api/v1/me/tour/go': { body: { validatedNotions: [], knownNotions: [], lastPage: null } },
    })
    renderAt('/learn', signedIn())

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ton chemin en Go' }),
    ).toBeInTheDocument()
  })

  it('shows all the subjects on demand, and leads back to the path', async () => {
    stubPath()
    const router = renderAt('/learn', signedIn())

    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: 'Sujet' }),
      'Tous les sujets…',
    )

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Tes sujets, pas à pas' }),
    ).toBeInTheDocument()
    expect(router.state.location.search).toBe('?view=catalog')
    expect(screen.getByRole('link', { name: 'Revenir à ton chemin' })).toHaveAttribute(
      'href',
      '/learn',
    )
  })

  it('keeps the outline of the Tour, the course and the level check one click away', async () => {
    stubPath()
    renderAt('/learn', signedIn())

    const more = within(await screen.findByRole('navigation', { name: 'Aussi dans Apprendre' }))
    expect(more.getByRole('link', { name: 'Le sommaire du Tour de Java' })).toHaveAttribute(
      'href',
      '/subjects/java/tour',
    )
    expect(more.getByRole('link', { name: 'Le cours de Java' })).toHaveAttribute(
      'href',
      '/subjects/java/course',
    )
    expect(more.getByRole('link', { name: /test de niveau/ })).toHaveAttribute(
      'href',
      '/subjects/java/level-check',
    )
  })

  it('shows the subjects to someone whose followed subjects have no Tour', async () => {
    stubPath({
      '/api/v1/subjects': { body: [{ ...TEST_SUBJECTS[0], hasTour: false }] },
    })
    renderAt('/learn', signedIn())

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Tes sujets, pas à pas' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Revenir à ton chemin' })).not.toBeInTheDocument()
  })

  it('says so once every lesson is done', async () => {
    stubPath({
      '/api/v1/me/tour/java': {
        body: {
          validatedNotions: ['bienvenue', 'list', 'set', 'map', 'lambdas', 'filter'],
          knownNotions: [],
          lastPage: null,
        },
      },
    })
    renderAt('/learn', signedIn())

    expect(
      await screen.findByText(/^Tu as fait toutes les leçons de ce chemin\./),
    ).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Leçon en cours/ })).not.toBeInTheDocument()
  })

  it('offers to retry when the path does not load', async () => {
    stubPath({ '/api/v1/subjects/java/tour': { status: 500, body: { status: 500 } } })
    renderAt('/learn', signedIn())

    expect(await screen.findByText('Impossible de charger ton chemin.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })
})
