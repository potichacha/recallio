import { describe, expect, it } from 'vitest'
import type { TourOutline } from '../api/tour'
import { learningPath } from './learningPath'

const entry = (slug: string, title: string, pageCount = 1) => ({ slug, title, pageCount })

const OUTLINE: TourOutline = {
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
        // Un chapitre dont aucune notion n'a de page : il n'a pas d'unité.
        { id: 'vide', title: 'Sans page', notions: [], exercises: [] },
        {
          id: 'collections',
          title: 'Les collections',
          notions: [
            entry('list', 'List et ArrayList'),
            entry('set', 'Set et HashSet', 2),
            entry('map', 'Map et HashMap'),
          ],
          exercises: [
            {
              notion: 'map',
              cardId: '0195c0de-0000-7000-8000-000000000001',
              summary: 'Compter les mots avec `Map`',
            },
          ],
        },
      ],
    },
    {
      id: 'avance',
      title: 'Pour aller plus loin',
      chapters: [
        {
          id: 'flux',
          title: 'Les flux',
          notions: [entry('lambdas', 'Les lambdas')],
          exercises: [],
        },
      ],
    },
  ],
}

const progress = (validatedNotions: string[], extra = {}) => ({
  validatedNotions,
  knownNotions: [] as string[],
  lastPage: null,
  ...extra,
})

const states = (subject = progress([])) =>
  learningPath('java', OUTLINE, subject).map((unit) => [unit.title, unit.state])

describe('the learning path of a subject (ADR 0077)', () => {
  it('turns the chapters of the Tour into numbered units, across its domains', () => {
    const units = learningPath('java', OUTLINE, progress([]))

    expect(units.map((unit) => [unit.number, unit.title, unit.total])).toEqual([
      [1, 'Premiers pas', 1],
      [2, 'Les collections', 3],
      [3, 'Les flux', 1],
    ])
  })

  it('starts on the first lesson when nothing is done', () => {
    const [first] = learningPath('java', OUTLINE, progress([]))

    expect(states()).toEqual([
      ['Premiers pas', 'current'],
      ['Les collections', 'todo'],
      ['Les flux', 'todo'],
    ])
    expect(first.steps).toEqual([
      {
        kind: 'lesson',
        slug: 'bienvenue',
        title: 'Bienvenue',
        state: 'current',
        to: '/subjects/java/tour/bienvenue',
        resumed: false,
      },
    ])
  })

  it('counts the lessons done in a unit, and puts the next one forward', () => {
    const collections = learningPath('java', OUTLINE, progress(['bienvenue', 'list']))[1]

    expect(collections.state).toBe('current')
    expect([collections.done, collections.total]).toEqual([1, 3])
    expect(
      collections.steps.map((step) => (step.kind === 'lesson' ? step.state : step.kind)),
    ).toEqual(['done', 'current', 'todo', 'exercise'])
  })

  it('resumes the lesson in progress at the page last opened', () => {
    const collections = learningPath(
      'java',
      OUTLINE,
      progress(['bienvenue', 'list'], { lastPage: { notion: 'set', page: 2 } }),
    )[1]

    expect(collections.steps[1]).toMatchObject({
      state: 'current',
      to: '/subjects/java/tour/set?page=2',
      resumed: true,
    })
  })

  it('does not go back to a lesson already done, even if it was the last one opened', () => {
    const units = learningPath(
      'java',
      OUTLINE,
      progress(['bienvenue', 'list'], { lastPage: { notion: 'list', page: 1 } }),
    )

    expect(units[1].steps[0]).toMatchObject({ slug: 'list', state: 'done' })
    expect(units[1].steps[1]).toMatchObject({ slug: 'set', state: 'current', resumed: false })
  })

  it('counts a notion known at the level check as a lesson done (ADR 0068)', () => {
    const subject = progress(['list'], { knownNotions: ['bienvenue'] })

    expect(states(subject)).toEqual([
      ['Premiers pas', 'done'],
      ['Les collections', 'current'],
      ['Les flux', 'todo'],
    ])
  })

  it('opens an exercise in the practice of its notion, at the end of its unit', () => {
    const collections = learningPath('java', OUTLINE, progress([]))[1]

    expect(collections.steps.at(-1)).toEqual({
      kind: 'exercise',
      cardId: '0195c0de-0000-7000-8000-000000000001',
      title: 'Compter les mots avec Map',
      to: '/subjects/java/practice/map?from=tour&card=0195c0de-0000-7000-8000-000000000001',
    })
  })

  it('has no lesson in progress once every lesson is done', () => {
    const everything = progress(['bienvenue', 'list', 'set', 'map', 'lambdas'])

    expect(states(everything).map(([, state]) => state)).toEqual(['done', 'done', 'done'])
  })

  it('ignores a last page that left the Tour', () => {
    const subject = progress([], { lastPage: { notion: 'retiree', page: 1 } })

    expect(states(subject)[0]).toEqual(['Premiers pas', 'current'])
  })
})
