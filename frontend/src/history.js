import { formatBytes } from './format.js'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** '14' -> '14:00'; '2026-10-12' -> 'Mon 10/12' (or '10/12' with short, to fit on the axis) */
export function pointLabel(key, unit, { short = false } = {}) {
  if (unit === 'hour') return `${Number(key)}:00`
  const [year, month, day] = key.split('-').map(Number)
  const date = `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`
  if (short) return date
  return `${WEEKDAYS[new Date(year, month - 1, day).getDay()]} ${date}`
}

const PERIOD_TEXT = { 1: 'Today', 7: 'In the last 7 days', 30: 'In the last 30 days' }

/** One-sentence summary of the period, in plain English. */
export function describeHistory(history) {
  const { totals, apps, days } = history
  const period = PERIOD_TEXT[days] ?? `In the last ${days} days`
  if (!totals.sent && !totals.received) {
    return `${period} there is no saved data yet. History is recorded while the collector is running.`
  }
  const top = apps[0]
  const share = Math.round(top.share * 100)
  return (
    `${period} this PC downloaded ${formatBytes(totals.received)} and uploaded ${formatBytes(totals.sent)}. ` +
    `The top user was ${top.name} (${share < 1 ? 'less than 1' : share}% of the total).`
  )
}

/** '2026-10-12 14:30:00' -> '10/12 at 14:30' */
export function formatWhen(value) {
  const [date, time] = value.split(' ')
  const [, month, day] = date.split('-')
  return `${month}/${day} at ${time.slice(0, 5)}`
}
