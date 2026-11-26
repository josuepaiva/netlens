import { describe, expect, it } from 'vitest'
import { snapshot } from '../testData.js'
import { topDestinations } from './Overview.jsx'

describe('topDestinations', () => {
  it('flattens all programs and sorts by traffic, then connections', () => {
    const result = topDestinations(snapshot.apps)
    expect(result.map((d) => [d.app, d.ip])).toEqual([
      ['Google Chrome', '142.250.79.46'], // 5 MB
      ['Google Chrome', '52.1.2.3'], // 0 bytes, 1 connection
      ['Spotify', '35.186.224.25'], // 0 bytes, 1 connection
    ])
  })

  it('respects the limit and handles no programs', () => {
    expect(topDestinations(snapshot.apps, 1)).toHaveLength(1)
    expect(topDestinations([])).toEqual([])
  })
})
