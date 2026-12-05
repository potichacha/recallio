import { beforeEach, describe, expect, it } from 'vitest'
import {
  forgetGuestSeat,
  guestGameOfCode,
  guestSeatOf,
  reloadGuestSeats,
  rememberGuestSeat,
} from './guestSeat'

const SEAT = { playerId: 'seat-1', token: 'jeton-invite', code: '483921' }

describe('the seat of a guest (ADR 0082)', () => {
  beforeEach(() => {
    sessionStorage.clear()
    reloadGuestSeats()
  })

  it('is kept per game: the token of one game is not the token of another', () => {
    rememberGuestSeat('game-1', SEAT)
    rememberGuestSeat('game-2', { playerId: 'seat-9', token: 'autre-jeton', code: '112233' })

    expect(guestSeatOf('game-1')).toEqual(SEAT)
    expect(guestSeatOf('game-2')?.token).toBe('autre-jeton')
    expect(guestSeatOf('game-3')).toBeUndefined()
  })

  it('survives a reload of the page, in the session storage of the tab, never in localStorage', () => {
    rememberGuestSeat('game-1', SEAT)
    reloadGuestSeats()

    expect(guestSeatOf('game-1')).toEqual(SEAT)
    expect(localStorage).toHaveLength(0)
  })

  it('finds the game a code already gave a seat in', () => {
    rememberGuestSeat('game-1', SEAT)

    expect(guestGameOfCode('483921')).toBe('game-1')
    expect(guestGameOfCode('000000')).toBeUndefined()
  })

  it('is forgotten from memory and from the storage, and leaves nothing behind', () => {
    rememberGuestSeat('game-1', SEAT)
    forgetGuestSeat('game-1')

    expect(guestSeatOf('game-1')).toBeUndefined()
    reloadGuestSeats()
    expect(guestSeatOf('game-1')).toBeUndefined()
    expect(sessionStorage).toHaveLength(0)
  })

  it('ignores a storage that is unreadable or holds something else', () => {
    sessionStorage.setItem('recallio.guest-seats', 'pas du JSON')
    reloadGuestSeats()
    expect(guestSeatOf('game-1')).toBeUndefined()

    sessionStorage.setItem('recallio.guest-seats', JSON.stringify({ 'game-1': { token: 3 } }))
    reloadGuestSeats()
    expect(guestSeatOf('game-1')).toBeUndefined()
  })
})
