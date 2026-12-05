import { describe, expect, it } from 'vitest'
import { ApiError } from './errors'
import { createQueryClient, shouldRetry } from './queryClient'

const refusal = (status: number) => new ApiError(status, 'code', 'Refusé.')

describe('the retries of a failed read', () => {
  it('retries a breakdown three times: the network, or an error of the server', () => {
    expect(shouldRetry(0, new TypeError('Failed to fetch'))).toBe(true)
    expect(shouldRetry(2, refusal(503))).toBe(true)
    expect(shouldRetry(3, refusal(503))).toBe(false)
  })

  it('does not insist on what the server refused: the page would only wait behind its silhouette', () => {
    for (const status of [400, 403, 404, 409, 410, 422]) {
      expect(shouldRetry(0, refusal(status)), String(status)).toBe(false)
    }
  })

  it('retries the refusals that can pass the second time', () => {
    for (const status of [401, 408, 429]) {
      expect(shouldRetry(0, refusal(status)), String(status)).toBe(true)
    }
  })

  it('gives this rule to every read of the application', () => {
    expect(createQueryClient().getDefaultOptions().queries?.retry).toBe(shouldRetry)
  })
})
