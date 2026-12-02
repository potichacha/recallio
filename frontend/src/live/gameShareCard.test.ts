import { describe, expect, it } from 'vitest'
import {
  drawGameShare,
  GAME_SHARE_HEIGHT,
  GAME_SHARE_WIDTH,
  gameShareCard,
  type GameShare,
} from './gameShareCard'

type Call = { name: string; args: unknown[] }

/** Un contexte de dessin qui note chaque appel : jsdom ne dessine pas. */
function recordingContext(): { context: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = []
  const context = new Proxy(
    {},
    {
      get:
        (_, name) =>
        (...args: unknown[]) =>
          calls.push({ name: String(name), args }),
      set: () => true,
    },
  )
  return { context: context as CanvasRenderingContext2D, calls }
}

const texts = (calls: Call[]) =>
  calls.filter((call) => call.name === 'fillText').map((call) => call.args[0])

const SHARE: GameShare = {
  subjects: 'Java et Kubernetes',
  rank: '2e',
  playerCount: 4,
  score: '6 420',
  correct: 7,
  total: 10,
  secondsPerAnswer: 6,
  url: 'https://recallio.example',
}

describe('the image of a finished game (ADR 0045, 0080)', () => {
  it('writes the place of the player, in large, and its three numbers', () => {
    const { context, calls } = recordingContext()

    drawGameShare(context, SHARE)

    expect(texts(calls)).toEqual([
      'recallio',
      'JAVA ET KUBERNETES',
      '2e',
      'sur 4 joueurs',
      '6 420',
      'points',
      '7 / 10',
      'justes',
      '6 s',
      'par réponse',
      'À toi de jouer : recallio.example',
    ])
  })

  it('leaves the time per answer blank for a player who answered nothing', () => {
    const { context, calls } = recordingContext()

    drawGameShare(context, {
      ...SHARE,
      playerCount: 1,
      correct: 0,
      secondsPerAnswer: undefined,
    })

    expect(texts(calls)).toEqual(expect.arrayContaining(['sur 1 joueur', '0 / 10', 'juste', '–']))
  })

  it('is a portrait card, with a text for a phone that shares no file', () => {
    const card = gameShareCard(SHARE)

    expect(card.image).toMatchObject({ width: GAME_SHARE_WIDTH, height: GAME_SHARE_HEIGHT })
    expect(GAME_SHARE_HEIGHT / GAME_SHARE_WIDTH).toBe(1.25)
    expect(card.text).toBe(
      '2e sur 4 joueurs à une partie Recallio : Java et Kubernetes. À toi de jouer !',
    )
  })
})
