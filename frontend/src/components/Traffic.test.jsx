import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Arrow, TrafficPair, TrafficSummary } from './Traffic.jsx'

describe('Arrow', () => {
  it('draws a colored arrow and keeps the character for screen readers and copy/paste', () => {
    const { container } = render(
      <>
        <Arrow dir="down" />
        <Arrow dir="up" />
      </>,
    )
    const [down, up] = container.querySelectorAll('.arrow')
    expect(down).toHaveClass('arrow-down')
    expect(up).toHaveClass('arrow-up')
    expect(down.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(down).toHaveTextContent('↓')
    expect(up).toHaveTextContent('↑')
  })
})

describe('TrafficPair', () => {
  it('shows download then upload with highlighted values', () => {
    const { container } = render(<TrafficPair down={161 * 1024 * 1024} up={44.7 * 1024 * 1024} sep=" · " />)
    expect(container).toHaveTextContent('↓ 161 MB · ↑ 44,7 MB')
    expect([...container.querySelectorAll('.traffic-value')].map((e) => e.textContent)).toEqual([
      '161 MB',
      '44,7 MB',
    ])
  })

  it('accepts another format, like speed', () => {
    const { container } = render(<TrafficPair down={2048} up={0} format={(v) => `${v}!`} />)
    expect(container).toHaveTextContent('↓ 2048! ↑ 0!')
  })
})

describe('TrafficSummary', () => {
  it('shows the current speed and the totals', () => {
    const { container } = render(
      <TrafficSummary stats={{ sent: 1536, received: 5242880, sent_rate: 0, received_rate: 1024 }} />,
    )
    expect(container).toHaveTextContent('agora ↓ 1 KB/s ↑ 0 B/s · total ↓ 5 MB ↑ 1,5 KB')
    expect(container.querySelectorAll('.arrow-down')).toHaveLength(2)
  })

  it('shows only totals when idle', () => {
    const { container } = render(<TrafficSummary stats={{ sent: 10, received: 20, sent_rate: 0, received_rate: 0 }} />)
    expect(container).toHaveTextContent(/^total ↓ 20 B ↑ 10 B$/)
  })

  it('renders nothing when nothing was transferred or the fields are missing', () => {
    expect(render(<TrafficSummary stats={{ sent: 0, received: 0 }} />).container).toBeEmptyDOMElement()
    expect(render(<TrafficSummary stats={{}} />).container).toBeEmptyDOMElement()
  })
})
