import { describe, expect, it } from 'vitest'
import { countryName } from './countries.js'

describe('countryName', () => {
  it('translates ISO codes to Portuguese', () => {
    expect(countryName('US')).toBe('Estados Unidos')
    expect(countryName('BR')).toBe('Brasil')
  })

  it('handles missing and invalid codes', () => {
    expect(countryName(null)).toBeNull()
    expect(countryName('')).toBeNull()
    expect(countryName('nao-e-pais')).toBe('nao-e-pais')
  })
})
