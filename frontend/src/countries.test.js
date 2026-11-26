import { describe, expect, it } from 'vitest'
import { countryName } from './countries.js'

describe('countryName', () => {
  it('translates ISO codes to English names', () => {
    expect(countryName('US')).toBe('United States')
    expect(countryName('BR')).toBe('Brazil')
  })

  it('handles missing and invalid codes', () => {
    expect(countryName(null)).toBeNull()
    expect(countryName('')).toBeNull()
    expect(countryName('not-a-country')).toBe('not-a-country')
  })
})
