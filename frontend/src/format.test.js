import { describe, expect, it } from 'vitest'
import { formatBytes, formatRate } from './format.js'

describe('formatBytes', () => {
  it.each([
    [0, '0 B'],
    [512, '512 B'],
    [1536, '1.5 KB'],
    [5 * 1024 * 1024, '5 MB'],
    [150 * 1024 * 1024, '150 MB'],
    [3.25 * 1024 ** 4, '3.3 TB'],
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