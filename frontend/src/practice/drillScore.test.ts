import { describe, expect, it } from 'vitest'
import type { DrillCorrection } from '../api/drill'
import { summarizeDrill } from './drillScore'

function correction(subject: string, notion: string, correct: boolean): DrillCorrection {
  return {
    cardId: `${subject}-${notion}`,
    correct,
    correctChoices: [0],
    blanks: [],
    explanation: '',
    subjectSlug: subject,
    subjectTitle: subject.toUpperCase(),
    notionSlug: notion,
    notionTitle: notion,
    answersToday: 1,
  }
}

describe('the summary of an intensive review (ADR 0078)', () => {
  it('counts the right answers of the session', () => {
    const summary = summarizeDrill([
      correction('go', 'channels', true),
      correction('go', 'channels', false),
      correction('java', 'records', true),
    ])

    expect(summary).toMatchObject({ answered: 3, correct: 2, percent: 67 })
  })

  it('sorts each notion into what to rework and what is solid', () => {
    const { toRework, solid } = summarizeDrill([
      correction('go', 'channels', true),
      correction('go', 'channels', false),
      correction('java', 'records', true),
      correction('java', 'records', true),
    ])

    expect(toRework).toEqual([
      expect.objectContaining({ subjectSlug: 'go', notionSlug: 'channels', correct: 1, total: 2 }),
    ])
    expect(solid).toEqual([
      expect.objectContaining({ subjectSlug: 'java', notionSlug: 'records', correct: 2, total: 2 }),
    ])
  })

  it('groups the notions by subject, the least mastered first', () => {
    const { toRework } = summarizeDrill([
      correction('java', 'generics', true),
      correction('java', 'generics', false),
      correction('go', 'slices', false),
      correction('java', 'streams', false),
      correction('go', 'channels', true),
      correction('go', 'channels', false),
    ])

    // Les sujets dans l'ordre où la séance les a posés ; dans un sujet, la notion la moins réussie d'abord.
    expect(toRework.map((score) => `${score.subjectSlug}/${score.notionSlug}`)).toEqual([
      'java/streams',
      'java/generics',
      'go/slices',
      'go/channels',
    ])
  })

  it('keeps apart two notions that share a slug in two subjects', () => {
    const { toRework, solid } = summarizeDrill([
      correction('go', 'interfaces', false),
      correction('java', 'interfaces', true),
    ])

    expect(toRework).toHaveLength(1)
    expect(solid).toHaveLength(1)
  })

  it('has nothing to say about a session without an answer', () => {
    expect(summarizeDrill([])).toEqual({
      answered: 0,
      correct: 0,
      percent: 0,
      toRework: [],
      solid: [],
    })
  })
})
