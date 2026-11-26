import { describe, expect, it } from 'vitest'
import { describeHistory, formatWhen, pointLabel } from './history.js'

const MB = 1024 * 1024

describe('pointLabel', () => {
  it('labels hours and days in English', () => {
    expect(pointLabel('09', 'hour')).toBe('9:00')
    expect(pointLabel('2026-10-12', 'day')).toBe('Mon 10/12')
    expect(pointLabel('2026-10-04', 'day')).toBe('Sun 10/04')
    expect(pointLabel('2026-10-12', 'day', { short: true })).toBe('10/12')
    expect(pointLabel('09', 'hour', { short: true })).toBe('9:00')
  })
})

describe('describeHistory', () => {
  it('summarizes the period and the top program', () => {
    const history = {
      days: 7,
      totals: { sent: 300 * MB, received: 2048 * MB },
      apps: [{ name: 'OneDrive', share: 0.8 }],
    }
    expect(describeHistory(history)).toBe(
      'In the last 7 days this PC downloaded 2 GB and uploaded 300 MB. The top user was OneDrive (80% of the total).',
    )
  })

  it('handles today and tiny shares', () => {
    const history = { days: 1, totals: { sent: 1, received: 1 }, apps: [{ name: 'Chrome', share: 0.004 }] }
    expect(describeHistory(history)).toMatch(/^Today this PC downloaded .* \(less than 1% of the total\)\.$/)
  })

  it('explains an empty period', () => {
    expect(describeHistory({ days: 30, totals: { sent: 0, received: 0 }, apps: [] })).toBe(
      'In the last 30 days there is no saved data yet. History is recorded while the collector is running.',
    )
  })
})

describe('formatWhen', () => {
  it('formats database timestamps', () => {
    expect(formatWhen('2026-10-12 14:30:59')).toBe('10/12 at 14:30')
  })
})
