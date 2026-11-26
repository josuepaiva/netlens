import { formatBytes, formatRate } from '../format.js'

const PATHS = {
  down: 'M6 1.5v10M1.8 7.6 6 11.8l4.2-4.2',
  up: 'M6 12.5v-10M1.8 6.4 6 2.2l4.2 4.2',
}

/**
 * Download (blue) or upload (orange) arrow, in the colors of the chart series.
 * The drawing is decorative; the character stays hidden, only for screen readers and copy/paste.
 */
export function Arrow({ dir }) {
  return (
    <span className={`arrow arrow-${dir}`}>
      <svg viewBox="0 0 12 14" aria-hidden="true">
        <path d={PATHS[dir]} />
      </svg>
      <span className="sr-only">{dir === 'down' ? '↓' : '↑'}</span>
    </span>
  )
}

/** "↓ 161 MB ↑ 43.7 MB" with colored arrows and highlighted numbers. */
export function TrafficPair({ down, up, format = formatBytes, sep = ' ' }) {
  return (
    <span className="traffic-pair">
      <Arrow dir="down" /> <strong className="traffic-value">{format(down)}</strong>
      {sep}
      <Arrow dir="up" /> <strong className="traffic-value">{format(up)}</strong>
    </span>
  )
}

/** Current speed (if any) and total for a program or the PC; nothing if no data went through. */
export function TrafficSummary({ stats }) {
  const { sent, received, sent_rate: sentRate, received_rate: receivedRate } = stats
  if (!sent && !received) return null
  return (
    <span className="app-traffic">
      {(receivedRate > 0 || sentRate > 0) && (
        <>
          now <TrafficPair down={receivedRate} up={sentRate} format={formatRate} />
          {' · '}
        </>
      )}
      total <TrafficPair down={received} up={sent} />
    </span>
  )
}
