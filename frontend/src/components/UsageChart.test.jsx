import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import UsageChart from './UsageChart.jsx'

const MB = 1024 * 1024
const series = [
  { key: '2026-10-11', sent: 0, received: 0 },
  { key: '2026-10-12', sent: 1 * MB, received: 3 * MB },
  { key: '2026-10-13', sent: 0, received: 2 * MB },
]

function stacks() {
  return screen.getAllByTestId('bar-slot').map((slot) => slot.querySelector('.stack'))
}

describe('UsageChart', () => {
  it('scales each stack to the largest total', () => {
    render(<UsageChart series={series} unit="day" />)
    expect(stacks().map((s) => s.style.height)).toEqual(['0%', '100%', '50%'])
    expect(screen.getByText('4 MB')).toBeInTheDocument() // axis maximum
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Data per day, downloaded and uploaded stacked. Maximum 4 MB.',
    )
  })

  it('stacks upload on top of download, in proportion', () => {
    render(<UsageChart series={series} unit="day" />)
    const segments = [...stacks()[1].children]
    expect(segments.map((s) => s.className)).toEqual(['seg seg-up', 'seg seg-down'])
    expect(segments.map((s) => Number(s.style.flexGrow))).toEqual([1 * MB, 3 * MB])
  })

  it('leaves out empty segments', () => {
    render(<UsageChart series={series} unit="day" />)
    expect(stacks()[0].children).toHaveLength(0)
    expect([...stacks()[2].children].map((s) => s.className)).toEqual(['seg seg-down'])
  })

  it('has a legend for both series', () => {
    render(<UsageChart series={series} unit="day" />)
    const caption = screen.getByText('Data per day').closest('figcaption')
    expect(caption).toHaveTextContent('Downloaded (in)')
    expect(caption).toHaveTextContent('Uploaded (out)')
  })

  it('shows download, upload and total on hover', async () => {
    render(<UsageChart series={series} unit="day" />)
    await userEvent.hover(screen.getAllByTestId('bar-slot')[1])

    const tooltip = screen.getByRole('tooltip')
    expect(tooltip).toHaveTextContent('Mon 10/12')
    expect(tooltip).toHaveTextContent('3 MBdownloaded')
    expect(tooltip).toHaveTextContent('1 MBuploaded')
    expect(tooltip).toHaveTextContent('4 MBtotal')

    await userEvent.unhover(screen.getAllByTestId('bar-slot')[1])
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('switches to a table view with the two values and the total', async () => {
    const hourly = series.map((p, i) => ({ ...p, key: String(i).padStart(2, '0') }))
    render(<UsageChart series={hourly} unit="hour" />)
    await userEvent.click(screen.getByRole('button', { name: 'View as table' }))

    const rows = screen.getAllByRole('row')
    expect(rows).toHaveLength(4)
    expect(screen.getByRole('columnheader', { name: 'Hour' })).toBeInTheDocument()
    expect(within(rows[2]).getAllByRole('cell').map((c) => c.textContent)).toEqual([
      '1:00',
      '3 MB',
      '1 MB',
      '4 MB',
    ])
    await userEvent.click(screen.getByRole('button', { name: 'View as chart' }))
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('draws empty stacks when there is no data', () => {
    render(<UsageChart series={[{ key: '01', sent: 0, received: 0 }]} unit="hour" />)
    expect(stacks()[0].style.height).toBe('0%')
  })
})
