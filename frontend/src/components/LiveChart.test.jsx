import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import LiveChart, { niceMax } from './LiveChart.jsx'

const timeline = [
  { time: '21:00:00', sent_rate: 0, received_rate: 1000 },
  { time: '21:00:02', sent_rate: 300, received_rate: 4000 },
  { time: '21:00:04', sent_rate: 100, received_rate: 2000 },
]

function plot() {
  const el = screen.getByTestId('live-plot')
  el.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 220, right: 200, bottom: 220 })
  return el
}

describe('LiveChart', () => {
  it('draws one line and one area per series, with an accessible summary', () => {
    const { container } = render(<LiveChart timeline={timeline} />)
    expect(container.querySelectorAll('.series-line')).toHaveLength(2)
    expect(container.querySelectorAll('.series-area')).toHaveLength(2)
    expect(plot()).toHaveAccessibleName(/Now: downloading 2 KB\/s, uploading 100 B\/s/)
    expect(screen.getByText('5 KB/s')).toBeInTheDocument() // rounded top of the axis
  })

  it('shows both series for the moment under the pointer', () => {
    render(<LiveChart timeline={timeline} />)
    fireEvent.mouseMove(plot(), { clientX: 100 })

    const tooltip = screen.getByRole('tooltip')
    expect(tooltip).toHaveTextContent('21:00:02')
    expect(tooltip).toHaveTextContent('3.9 KB/sdownloading')
    expect(tooltip).toHaveTextContent('300 B/suploading')

    fireEvent.mouseLeave(plot())
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('can be read with the keyboard', () => {
    render(<LiveChart timeline={timeline} />)
    const el = plot()
    fireEvent.keyDown(el, { key: 'ArrowLeft' })
    expect(screen.getByRole('tooltip')).toHaveTextContent('21:00:02')
    fireEvent.keyDown(el, { key: 'ArrowLeft' })
    fireEvent.keyDown(el, { key: 'ArrowLeft' })
    expect(screen.getByRole('tooltip')).toHaveTextContent('21:00:00')
    fireEvent.keyDown(el, { key: 'ArrowRight' })
    expect(screen.getByRole('tooltip')).toHaveTextContent('21:00:02')
    fireEvent.keyDown(el, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('waits for at least two points', () => {
    render(<LiveChart timeline={timeline.slice(0, 1)} />)
    expect(screen.getByText('Gathering the first few seconds of data…')).toBeInTheDocument()
  })

  it('shows a custom message when there is no data', () => {
    render(<LiveChart timeline={[]} emptyMessage="Sem captura" />)
    expect(screen.getByText('Sem captura')).toBeInTheDocument()
  })
})

describe('niceMax', () => {
  it.each([
    [0, 1024],
    [-5, 1024],
    [600, 1000],
    [4000, 5 * 1024], // 3.9 KB -> 5 KB
    [1024, 1024],
    [1500, 2 * 1024],
    [7 * 1024 * 1024, 10 * 1024 * 1024],
    [300 * 1024 * 1024, 500 * 1024 * 1024],
  ])('%s -> %s', (value, expected) => {
    expect(niceMax(value)).toBe(expected)
  })
})
