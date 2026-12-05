import { act, waitFor } from '@testing-library/react'
import { expect } from 'vitest'

/** Un WebSocket factice : le test joue le rôle du serveur (messages, fermeture). */
export class FakeWebSocket {
  static instances: FakeWebSocket[] = []
  onmessage?: (event: { data: string }) => void
  onclose?: (event: { code: number; reason: string }) => void
  closed = false

  readonly url: string
  readonly protocols: string[]

  constructor(url: string, protocols: string[]) {
    this.url = url
    this.protocols = protocols
    FakeWebSocket.instances.push(this)
  }

  close() {
    this.closed = true
  }

  /** Le serveur diffuse l'état de la partie. */
  receive(game: object) {
    act(() => this.onmessage?.({ data: JSON.stringify({ type: 'game', game }) }))
  }

  serverClose(code: number, reason = '') {
    act(() => this.onclose?.({ code, reason }))
  }
}

/** La dernière connexion ouverte, une fois le jeton obtenu (asynchrone). */
export async function lastSocket(count = 1) {
  await waitFor(() => expect(FakeWebSocket.instances.length).toBeGreaterThanOrEqual(count))
  return FakeWebSocket.instances.at(-1)!
}

export const livePlayer = (
  userId: string,
  displayName: string,
  overrides: Record<string, unknown> = {},
) => ({
  userId,
  displayName,
  color: 'VIOLET',
  host: false,
  answered: false,
  guest: false,
  ...overrides,
})

export const liveStanding = (
  rank: number,
  userId: string,
  displayName: string,
  score: number,
  overrides: Record<string, unknown> = {},
) => ({
  rank,
  userId,
  displayName,
  color: 'VIOLET',
  score,
  correctCount: 0,
  lastPoints: 0,
  lastSpeedPoints: 0,
  lastAnswerMs: null,
  previousRank: null,
  averageAnswerMs: null,
  guest: false,
  ...overrides,
})

export const liveRound = (overrides: Record<string, unknown> = {}) => ({
  index: 3,
  total: 10,
  subject: 'java',
  topic: 'Collections',
  prompt: 'Quelle collection refuse les doublons et garde l’ordre d’insertion ?',
  choices: ['HashSet', 'LinkedHashSet', 'TreeSet', 'ArrayList'],
  multipleAnswers: false,
  remainingMs: 12_000,
  answeredCount: 0,
  reveal: null,
  ...overrides,
})

/** Une partie à code dont Alice (`u1`, le compte des tests) est l'hôte, en salle d'attente. */
export const codeGame = (overrides: Record<string, unknown> = {}) => ({
  id: 'game-1',
  groupId: null,
  subject: 'java',
  subjects: ['java', 'go'],
  hostId: 'u1',
  createdAt: '2026-12-02T18:00:00Z',
  status: 'LOBBY',
  code: '483921',
  settings: { questionCount: 10, questionSeconds: 20, hostPlays: true, guestsAllowed: true },
  players: [livePlayer('u1', 'Alice', { host: true })],
  round: null,
  standings: [],
  rematchGameId: null,
  ...overrides,
})
