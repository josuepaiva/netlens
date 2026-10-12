import { describe, expect, it } from 'vitest'
import { alertsToNotify, isDismissed } from './alerts.js'

const warn = { id: 'a', level: 'atencao' }
const danger = { id: 'a', level: 'perigo' }
const info = { id: 'b', level: 'info' }

describe('isDismissed', () => {
  it('hides an alert dismissed at the same or higher level', () => {
    expect(isDismissed(warn, { a: 'atencao' })).toBe(true)
    expect(isDismissed(warn, { a: 'perigo' })).toBe(true)
  })

  it('shows it again when it gets worse, or if it was never dismissed', () => {
    expect(isDismissed(danger, { a: 'atencao' })).toBe(false)
    expect(isDismissed(warn, {})).toBe(false)
  })
})

describe('alertsToNotify', () => {
  it('notifies new warnings and escalations, never info', () => {
    expect(alertsToNotify([warn, info], {})).toEqual([warn])
    expect(alertsToNotify([warn], { a: 'atencao' })).toEqual([])
    expect(alertsToNotify([danger], { a: 'atencao' })).toEqual([danger])
  })
})
