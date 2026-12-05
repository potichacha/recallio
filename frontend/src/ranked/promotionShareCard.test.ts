import { describe, expect, it } from 'vitest'
import {
  drawPromotionShare,
  PROMOTION_SHARE_HEIGHT,
  PROMOTION_SHARE_WIDTH,
  promotionShareCard,
  type PromotionShare,
} from './promotionShareCard'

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

const SHARE: PromotionShare = {
  subject: 'Java',
  from: { tier: 'GOLD', division: 1 },
  to: { tier: 'PLATINUM', division: 4 },
  url: 'https://recallio.example',
}

describe('the image of a promotion (ADR 0045, 0083)', () => {
  it('writes the rank reached, the subject and both emblems, and nothing about the player', () => {
    const { context, calls } = recordingContext()

    drawPromotionShare(context, SHARE)

    expect(texts(calls)).toEqual([
      'recallio',
      'PROMOTION · JAVA',
      'Platine',
      'Nouveau rang en classé',
      'I',
      'IV',
      'Or I',
      'Platine IV',
      'À toi de jouer : recallio.example',
    ])
  })

  it('draws a star for Master, which has no division', () => {
    const { context, calls } = recordingContext()

    drawPromotionShare(context, {
      ...SHARE,
      from: { tier: 'DIAMOND', division: 1 },
      to: { tier: 'MASTER', division: 0 },
    })

    expect(texts(calls)).toEqual([
      'recallio',
      'PROMOTION · JAVA',
      'Maître',
      'Nouveau rang en classé',
      'I',
      'Diamant I',
      'Maître',
      'À toi de jouer : recallio.example',
    ])
  })

  it('draws no gradient', () => {
    const { context, calls } = recordingContext()

    drawPromotionShare(context, SHARE)

    expect(calls.some((call) => /Gradient/.test(call.name))).toBe(false)
  })

  it('is a portrait image, handed to the share button with its text', () => {
    const card = promotionShareCard(SHARE)

    expect(card.image).toMatchObject({
      width: PROMOTION_SHARE_WIDTH,
      height: PROMOTION_SHARE_HEIGHT,
    })
    expect(PROMOTION_SHARE_HEIGHT / PROMOTION_SHARE_WIDTH).toBe(1.25)
    expect(card.title).toBe('Promotion en Platine')
    expect(card.text).toBe('Je passe Platine en classé Java sur Recallio. À toi de jouer !')
  })
})
