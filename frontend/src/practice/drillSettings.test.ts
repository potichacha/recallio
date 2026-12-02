import { describe, expect, it } from 'vitest'
import {
  initialDrillSubjects,
  loadDrillSettings,
  MAX_DRILL_SUBJECTS,
  newDrillSeed,
  saveDrillSettings,
  toggleDrillSubject,
} from './drillSettings'

const VISIBLE = ['java', 'go', 'python', 'cpp', 'sql', 'docker', 'kafka']

describe('the settings of the intensive review (ADR 0078)', () => {
  it('remembers the last settings on the device', () => {
    saveDrillSettings({ subjects: ['go', 'java'], level: 'SENIOR', formulateFirst: false })

    expect(loadDrillSettings()).toEqual({
      subjects: ['go', 'java'],
      level: 'SENIOR',
      formulateFirst: false,
    })
  })

  it('reads nothing from an empty, unreadable or foreign storage', () => {
    expect(loadDrillSettings()).toEqual({})

    localStorage.setItem('recallio.drill', '{pas du JSON')
    expect(loadDrillSettings()).toEqual({})

    localStorage.setItem(
      'recallio.drill',
      JSON.stringify({ subjects: ['go', 42], level: 'EXPERT', formulateFirst: 'oui' }),
    )
    expect(loadDrillSettings()).toEqual({ subjects: ['go'] })
  })

  it('opens on the subjects of the last session that still exist', () => {
    expect(initialDrillSubjects(['go', 'retiré', 'go'], ['java'], VISIBLE)).toEqual(['go'])
  })

  it('opens on the followed subjects when nothing is remembered, five at most', () => {
    expect(initialDrillSubjects(undefined, ['java', 'go'], VISIBLE)).toEqual(['java', 'go'])
    expect(initialDrillSubjects(['retiré'], ['java'], VISIBLE)).toEqual(['java'])
    expect(initialDrillSubjects(undefined, VISIBLE, VISIBLE)).toHaveLength(MAX_DRILL_SUBJECTS)
    expect(initialDrillSubjects(undefined, [], VISIBLE)).toEqual([])
  })

  it('adds and removes a subject, but never a sixth', () => {
    expect(toggleDrillSubject(['java'], 'go')).toEqual(['java', 'go'])
    expect(toggleDrillSubject(['java', 'go'], 'java')).toEqual(['go'])

    const five = VISIBLE.slice(0, MAX_DRILL_SUBJECTS)
    expect(toggleDrillSubject(five, 'kafka')).toEqual(five)
  })

  it('draws a seed the server reads as an integer', () => {
    const seed = newDrillSeed()

    expect(Number.isSafeInteger(seed)).toBe(true)
    expect(seed).toBeGreaterThanOrEqual(0)
  })
})
