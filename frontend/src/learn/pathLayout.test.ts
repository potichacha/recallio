import { describe, expect, it } from 'vitest'
import { isOnTheLeft, PATH_WIDTH, pathCurve, pathHeight, pathPoints } from './pathLayout'

describe('the layout of the path (ADR 0077)', () => {
  it('places the steps one under the other, alternating left and right', () => {
    const points = pathPoints(6)

    expect(points.map(isOnTheLeft)).toEqual([true, false, true, false, true, false])
    points.slice(1).forEach((point, index) => expect(point.y).toBeGreaterThan(points[index].y))
  })

  it('keeps every step far enough from the edges for its disc and for Rico', () => {
    for (const point of pathPoints(12)) {
      expect(point.x).toBeGreaterThanOrEqual(130)
      expect(point.x).toBeLessThanOrEqual(PATH_WIDTH - 130)
    }
  })

  it('grows with the number of steps, and takes no room without any', () => {
    expect(pathHeight(0)).toBe(0)
    expect(pathHeight(5)).toBeGreaterThan(pathHeight(4))
    expect(pathHeight(1)).toBeGreaterThan(pathPoints(1)[0].y)
  })

  it('draws one curve through every step', () => {
    const points = pathPoints(3)
    const curve = pathCurve(points)

    expect(curve.startsWith(`M${points[0].x} ${points[0].y}C`)).toBe(true)
    expect(curve.match(/C/g)).toHaveLength(2)
    expect(curve.endsWith(`${points[2].x} ${points[2].y}`)).toBe(true)
  })

  it('stops the travelled part at the step reached', () => {
    const points = pathPoints(4)

    expect(pathCurve(points, 1).endsWith(`${points[1].x} ${points[1].y}`)).toBe(true)
    // Rien de parcouru tant qu'on est sur la première étape, ni avec une seule étape.
    expect(pathCurve(points, 0)).toBe('')
    expect(pathCurve(points, -1)).toBe('')
    expect(pathCurve(pathPoints(1))).toBe('')
  })
})
