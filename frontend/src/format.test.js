import { describe, expect, it } from 'vitest'
import { describeTraffic, formatBytes, formatRate } from './format.js'

describe('formatBytes', () => {
  it.each([
    [0, '0 B'],
    [512, '512 B'],
    [1536, '1,5 KB'],
    [5 * 1024 * 1024, '5 MB'],
    [150 * 1024 * 1024, '150 MB'],
    [3.25 * 1024 ** 4, '3,3 TB'],
  ])('%s -> %s', (bytes, expected) => {
    expect(formatBytes(bytes)).toBe(expected)
  })

  it('treats missing or negative values as zero', () => {
    expect(formatBytes(undefined)).toBe('0 B')
    expect(formatBytes(-5)).toBe('0 B')
  })

  it('formats rates', () => {
    expect(formatRate(2048)).toBe('2 KB/s')
  })
})

describe('describeTraffic', () => {
  it('shows the current speed and the totals', () => {
    expect(describeTraffic({ sent: 1536, received: 5242880, sent_rate: 0, received_rate: 1024 })).toBe(
      'agora ↓ 1 KB/s ↑ 0 B/s · total ↓ 5 MB ↑ 1,5 KB',
    )
  })

  it('shows only totals when idle', () => {
    expect(describeTraffic({ sent: 10, received: 20, sent_rate: 0, received_rate: 0 })).toBe(
      'total ↓ 20 B ↑ 10 B',
    )
  })

  it('returns null when nothing was transferred or the fields are missing', () => {
    expect(describeTraffic({ sent: 0, received: 0, sent_rate: 0, received_rate: 0 })).toBeNull()
    expect(describeTraffic({})).toBeNull()
  })
})
