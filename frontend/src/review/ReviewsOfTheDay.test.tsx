import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  fakeSession,
  renderAt,
  SIGNED_IN_API,
  stubApi,
  TEST_PROFILE,
  TEST_SUBJECTS,
} from '../test/render'

const signedIn = () => fakeSession({ status: 'authenticated', userName: 'Alice' })

function counts(dueNow: number) {
  return { total: 40, seen: 10, mastered: 2, dueNow, dueToday: dueNow }
}

function subjectStats(slug: string, title: string, dueNow: number, newToday: number) {
  return {
    slug,
    title,
    counts: counts(dueNow),
    newToday,
    notions: { total: 0, discovered: 0, acquired: 0, mastered: 0, expert: 0 },
    readiness: { essentials: 0, acquired: 0, mastered: 0, percent: 0, ready: false },
    themes: [],
  }
}

type Subjects = ReturnType<typeof subjectStats>[]

/** Java et Go suivis : 8 et 4 cartes à revoir, 3 et 2 nouvelles. */
const JAVA_AND_GO: Subjects = [subjectStats('java', 'Java', 8, 3), subjectStats('go', 'Go', 4, 2)]

function stubReviews(subjects: Subjects = JAVA_AND_GO) {
  return stubApi({
    ...SIGNED_IN_API,
    '/api/v1/me': {
      body: { ...TEST_PROFILE, followedSubjects: subjects.map((subject) => subject.slug) },
    },
    '/api/v1/subjects': { body: TEST_SUBJECTS },
    '/api/v1/me/review-stats': {
      body: {
        overall: counts(subjects.reduce((sum, subject) => sum + subject.counts.dueNow, 0)),
        newToday: subjects.reduce((sum, subject) => sum + subject.newToday, 0),
        subjects,
      },
    },
  })
}

beforeEach(() => localStorage.clear())

describe('the reviews of the day (ADR 0077)', () => {
  it('says how many cards are due, across the followed subjects', async () => {
    stubReviews()
    renderAt('/review', signedIn())

    const title = await screen.findByRole('heading', { level: 1, name: 'Révisions du jour' })
    expect(title.closest('header')).toHaveTextContent('12cartes à revoir')
  })

  it('writes a single due card in the singular', async () => {
    stubReviews([subjectStats('java', 'Java', 1, 0)])
    renderAt('/review', signedIn())

    const title = await screen.findByRole('heading', { level: 1, name: 'Révisions du jour' })
    expect(title.closest('header')).toHaveTextContent('1carte à revoir')
  })

  it('lists each followed subject with its due and new cards, leading to the length of its session', async () => {
    stubReviews()
    renderAt('/review', signedIn())

    const subjects = within(await screen.findByRole('list', { name: 'Tes sujets' }))
    const java = subjects.getByRole('link', { name: /^Java/ })
    expect(java).toHaveTextContent('8 à revoir')
    expect(java).toHaveTextContent('+ 3 nouvelles')
    expect(java).toHaveAttribute('href', '/review?subject=java')
    const go = subjects.getByRole('link', { name: /^Go/ })
    expect(go).toHaveTextContent('4 à revoir')
    expect(go).toHaveAttribute('href', '/review?subject=go')
  })

  it('starts with the subject that has the most cards due, for the default length', async () => {
    stubReviews()
    renderAt('/review', signedIn())

    expect(await screen.findByRole('link', { name: 'Commencer par Java' })).toHaveAttribute(
      'href',
      '/review?subject=java&minutes=10',
    )
  })

  it('starts for the length of the last session on this device', async () => {
    localStorage.setItem(
      'recallio.review-session',
      JSON.stringify({ subject: 'go', minutes: null }),
    )
    stubReviews([subjectStats('java', 'Java', 2, 0), subjectStats('go', 'Go', 6, 0)])
    renderAt('/review', signedIn())

    expect(await screen.findByRole('link', { name: 'Commencer par Go' })).toHaveAttribute(
      'href',
      '/review?subject=go&minutes=none',
    )
  })

  it('says only « Commencer » to someone who follows a single subject', async () => {
    stubReviews([subjectStats('java', 'Java', 5, 2)])
    renderAt('/review', signedIn())

    expect(await screen.findByRole('link', { name: 'Commencer' })).toHaveAttribute(
      'href',
      '/review?subject=java&minutes=10',
    )
  })

  it('offers the new cards when nothing is due', async () => {
    stubReviews([subjectStats('java', 'Java', 0, 0), subjectStats('go', 'Go', 0, 4)])
    renderAt('/review', signedIn())

    const title = await screen.findByRole('heading', { level: 1, name: 'Révisions du jour' })
    expect(title.closest('header')).toHaveTextContent('Rien à revoir')
    expect(title.closest('header')).toHaveTextContent('4 nouvelles cartes à découvrir')
    expect(screen.getByRole('link', { name: 'Commencer par Go' })).toBeInTheDocument()
    const subjects = within(screen.getByRole('list', { name: 'Tes sujets' }))
    expect(subjects.getByRole('link', { name: /^Java/ })).toHaveTextContent('À jour')
  })

  it('starts nothing when everything is up to date', async () => {
    stubReviews([subjectStats('java', 'Java', 0, 0)])
    renderAt('/review', signedIn())

    expect(await screen.findByText('Tes cartes reviennent au bon moment.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Commencer/ })).not.toBeInTheDocument()
  })

  it('keeps every subject one click away, to review one not followed yet', async () => {
    stubReviews()
    renderAt('/review', signedIn())

    expect(await screen.findByRole('link', { name: 'Réviser un autre sujet' })).toHaveAttribute(
      'href',
      '/review?view=catalog',
    )
  })

  it('opens on the subjects for someone who follows none', async () => {
    stubReviews([])
    renderAt('/review', signedIn())

    expect(await screen.findByRole('heading', { level: 1, name: 'Révisions' })).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Langages' })).toBeInTheDocument()
  })

  it('offers to retry when the reviews do not load', async () => {
    stubApi({
      ...SIGNED_IN_API,
      '/api/v1/subjects': { body: TEST_SUBJECTS },
      '/api/v1/me/review-stats': { status: 500, body: { status: 500 } },
    })
    renderAt('/review', signedIn())

    expect(await screen.findByText('Impossible de charger tes révisions.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })
})
