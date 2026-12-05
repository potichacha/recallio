import { describe, expect, it } from 'vitest'
import { estimatedMinutes, FAILED_DOMAINS_TO_STOP, isOver, notionCount } from './levelCheckRun'

const passed = (domain: string) => ({ domain, passed: true })
const failed = (domain: string) => ({ domain, passed: false })

describe('the run of a level check (ADR 0068)', () => {
  it('goes on until every domain is asked', () => {
    expect(isOver([passed('a'), failed('b')], 3)).toBe(false)
    expect(isOver([passed('a'), failed('b'), passed('c')], 3)).toBe(true)
  })

  it('stops after two failed domains in a row, and only in a row', () => {
    expect(FAILED_DOMAINS_TO_STOP).toBe(2)
    expect(isOver([failed('a')], 12)).toBe(false)
    expect(isOver([failed('a'), passed('b'), failed('c')], 12)).toBe(false)
    expect(isOver([passed('a'), failed('b'), failed('c')], 12)).toBe(true)
  })

  it('estimates the length of the test from its questions, a minute at least', () => {
    const domains = (count: number, questions: number) =>
      Array.from({ length: count }, () => ({ questions: Array<unknown>(questions).fill(null) }))
    // Une douzaine de domaines de deux questions : environ cinq minutes (ADR 0068).
    expect(estimatedMinutes(domains(12, 2))).toBe(5)
    expect(estimatedMinutes(domains(5, 2))).toBe(2)
    expect(estimatedMinutes(domains(1, 1))).toBe(1)
    expect(estimatedMinutes([])).toBe(1)
  })

  it('counts the notions in French', () => {
    expect(notionCount(1)).toBe('1 notion')
    expect(notionCount(9)).toBe('9 notions')
  })
})
