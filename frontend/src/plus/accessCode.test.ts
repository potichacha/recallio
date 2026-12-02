import { describe, expect, it } from 'vitest'
import { accessCodeProblem, formatAccessCode, isAccessCode } from './accessCode'

const CODE = 'K7QW2-M9XDF-4TLPA-8RBNC-H3VYE'

describe('the shape of an access code (ADR 0079)', () => {
  it.each([
    ['k7qw2-m9xdf-4tlpa-8rbnc-h3vye', CODE],
    ['K7QW2M9XDF4TLPA8RBNCH3VYE', CODE],
    ['  k7qw2 m9xdf 4tlpa 8rbnc h3vye\n', CODE],
    ['K7QW2–M9XDF—4TLPA_8RBNC.H3VYE', CODE],
    ['« K7QW2-M9XDF-4TLPA-8RBNC-H3VYE »', CODE],
    ['k7qw2m', 'K7QW2-M'],
    ['k7qw2', 'K7QW2'],
    ['k7qw2-', 'K7QW2'],
    ['', ''],
  ])('reads %j as %j: case, spaces, dashes and punctuation do not count', (typed, formatted) => {
    expect(formatAccessCode(typed)).toBe(formatted)
  })

  it('accepts a complete code, however it was typed', () => {
    expect(isAccessCode(CODE)).toBe(true)
    expect(isAccessCode('k7qw2 m9xdf 4tlpa 8rbnc h3vye')).toBe(true)
    expect(accessCodeProblem(CODE)).toBeUndefined()
  })

  it('says what is missing, so that a malformed code never costs an attempt on the server', () => {
    expect(accessCodeProblem('  ')).toBe('Entre ton code.')
    expect(accessCodeProblem('K7QW2-M9XDF-4TLPA-8RBNC-H3VY')).toBe(
      'Il manque 1 caractère : un code en a 25.',
    )
    expect(accessCodeProblem('K7QW2')).toBe('Il manque 20 caractères : un code en a 25.')
    expect(accessCodeProblem(`${CODE}2`)).toBe('Il y a 1 caractère en trop : un code en a 25.')
    expect(accessCodeProblem(`${CODE}234`)).toBe('Il y a 3 caractères en trop : un code en a 25.')
  })

  it.each(['0', 'O', '1', 'I'])('refuses %s, which no code contains', (character) => {
    const typed = `K7QW2-M9XDF-4TLPA-8RBNC-H3VY${character}`
    expect(isAccessCode(typed)).toBe(false)
    expect(accessCodeProblem(typed)).toBe(
      'Un code ne contient ni 0, ni O, ni 1, ni I : relis le tien.',
    )
  })
})
