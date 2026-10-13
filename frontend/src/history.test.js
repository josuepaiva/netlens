import { describe, expect, it } from 'vitest'
import { describeHistory, formatWhen, pointLabel } from './history.js'

const MB = 1024 * 1024

describe('pointLabel', () => {
  it('labels hours and days in Portuguese', () => {
    expect(pointLabel('09', 'hour')).toBe('9h')
    expect(pointLabel('2026-10-12', 'day')).toBe('seg 12/10')
    expect(pointLabel('2026-10-04', 'day')).toBe('dom 04/10')
    expect(pointLabel('2026-10-12', 'day', { short: true })).toBe('12/10')
    expect(pointLabel('09', 'hour', { short: true })).toBe('9h')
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
      'Nos últimos 7 dias o PC baixou 2 GB e enviou 300 MB. Quem mais usou foi OneDrive (80% do total).',
    )
  })

  it('handles today and tiny shares', () => {
    const history = { days: 1, totals: { sent: 1, received: 1 }, apps: [{ name: 'Chrome', share: 0.004 }] }
    expect(describeHistory(history)).toMatch(/^Hoje o PC baixou .* \(menos de 1% do total\)\.$/)
  })

  it('explains an empty period', () => {
    expect(describeHistory({ days: 30, totals: { sent: 0, received: 0 }, apps: [] })).toBe(
      'Nos últimos 30 dias ainda não há dados guardados. O histórico é gravado enquanto o coletor está rodando.',
    )
  })
})

describe('formatWhen', () => {
  it('formats database timestamps', () => {
    expect(formatWhen('2026-10-12 14:30:59')).toBe('12/10 às 14:30')
  })
})
