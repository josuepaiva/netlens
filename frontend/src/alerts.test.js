import { describe, expect, it } from 'vitest'
import { isDismissed } from './alerts.js'

const warn = { id: 'a', level: 'warning' }
const danger = { id: 'a', level: 'danger' }

describe('isDismissed', () => {
  it('hides an alert dismissed at the same or higher level', () => {
    expect(isDismissed(warn, { a: 'warning' })).toBe(true)
    expect(isDismissed(warn, { a: 'danger' })).toBe(true)
  })

  it('shows it again when it gets worse, or if it was never dismissed', () => {
    expect(isDismissed(danger, { a: 'warning' })).toBe(false)
    expect(isDismissed(warn, {})).toBe(false)
  })
})