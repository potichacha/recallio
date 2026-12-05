import { describe, expect, it } from 'vitest'
import type { DuelSummary } from '../api/ranked'
import {
  daysLeft,
  isAbove,
  leaguePoints,
  seasonLine,
  signed,
  spokenDelta,
  winStreak,
} from './leagueText'

const duel = (outcome: DuelSummary['outcome'] | null): DuelSummary =>
  ({ id: String(Math.random()), outcome }) as DuelSummary

describe('the words of the league (ADR 0083)', () => {
  it('writes a variation with its sign, never with a colour alone', () => {
    expect(signed(21)).toBe('+21')
    expect(signed(-17)).toBe('−17')
    expect(signed(0)).toBe('0')
    expect(spokenDelta(21)).toBe('21 points de ligue gagnés')
    expect(spokenDelta(-1)).toBe('1 point de ligue perdu')
    expect(spokenDelta(0)).toBe('Points de ligue inchangés')
  })

  it('agrees the unit with the number', () => {
    expect(leaguePoints(1)).toBe('1 point de ligue')
    expect(leaguePoints(64)).toBe('64 points de ligue')
  })

  it('counts the days left in the season, today included', () => {
    expect(daysLeft('2027-01-01', new Date(2026, 11, 3, 23, 30))).toBe(29)
    expect(daysLeft('2027-01-01', new Date(2026, 11, 31, 8))).toBe(1)
    expect(daysLeft('2027-01-01', new Date(2027, 0, 2))).toBe(0)
    expect(seasonLine('2026-T4', '2027-01-01', new Date(2026, 11, 3))).toBe(
      'Saison 2026-T4 · encore 29 jours',
    )
    expect(seasonLine('2026-T4', '2027-01-01', new Date(2026, 11, 31))).toBe(
      'Saison 2026-T4 · encore 1 jour',
    )
  })

  it('reads the wins in a row in the last duels, skipping those not settled yet', () => {
    expect(winStreak([duel('WIN'), duel(null), duel('WIN'), duel('LOSS'), duel('WIN')])).toBe(2)
    expect(winStreak([duel('DRAW'), duel('WIN')])).toBe(0)
    expect(winStreak([])).toBe(0)
  })

  it('compares two ranks on the ladder', () => {
    expect(isAbove({ tier: 'GOLD', division: 2 }, { tier: 'GOLD', division: 3 })).toBe(true)
    expect(isAbove({ tier: 'GOLD', division: 4 }, { tier: 'SILVER', division: 1 })).toBe(true)
    expect(isAbove({ tier: 'MASTER', division: 0 }, { tier: 'DIAMOND', division: 1 })).toBe(true)
    expect(isAbove({ tier: 'GOLD', division: 3 }, { tier: 'GOLD', division: 3 })).toBe(false)
  })
})
