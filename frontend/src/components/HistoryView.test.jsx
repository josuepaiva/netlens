import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { historySample, jsonResponse } from '../testData.js'
import HistoryView from './HistoryView.jsx'

describe('HistoryView', () => {
  it('shows the summary, chart, ranking and alert log', async () => {
    render(<HistoryView fetchImpl={() => jsonResponse(historySample)} />)

    expect(await screen.findByText(/In the last 7 days this PC downloaded 3 MB and uploaded 1 MB/)).toBeInTheDocument()
    expect(screen.getAllByTestId('bar-slot')).toHaveLength(2)
    expect(screen.getByText('OneDrive')).toBeInTheDocument()
    const oneDrive = screen.getByText('OneDrive').closest('li')
    expect(oneDrive).toHaveTextContent('↓ 1 MB ↑ 1 MB · 50%')
    expect(oneDrive.querySelector('.arrow-down')).toBeInTheDocument()
    expect(screen.getByText('xyz sending data')).toBeInTheDocument()
    expect(screen.getByText('Seen from 10/12 at 14:30 to 10/12 at 15:00')).toBeInTheDocument()
  })

  it('asks for another period', async () => {
    const fetchImpl = vi.fn(() => jsonResponse(historySample))
    render(<HistoryView fetchImpl={fetchImpl} />)
    await screen.findByText('OneDrive')
    expect(fetchImpl).toHaveBeenLastCalledWith('/api/history?days=7')

    await userEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(fetchImpl).toHaveBeenLastCalledWith('/api/history?days=1')
    expect(screen.getByRole('button', { name: 'Today' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('handles an empty history', async () => {
    const empty = { ...historySample, totals: { sent: 0, received: 0 }, apps: [], alerts: [] }
    render(<HistoryView fetchImpl={() => jsonResponse(empty)} />)

    expect(await screen.findByText(/there is no saved data yet/)).toBeInTheDocument()
    expect(screen.getByText('No usage recorded in this period.')).toBeInTheDocument()
    expect(screen.getByText('No alerts in this period.')).toBeInTheDocument()
  })

  it('shows an error when the collector is down', async () => {
    render(<HistoryView fetchImpl={() => Promise.reject(new TypeError('Failed to fetch'))} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Is it running?')
  })

  it('shows an error when the API fails', async () => {
    render(<HistoryView fetchImpl={() => jsonResponse({ detail: 'x' }, 500)} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('error 500')
  })

  it('limits the ranking to the top 10', async () => {
    const many = {
      ...historySample,
      apps: Array.from({ length: 12 }, (_, i) => ({ name: `App ${i}`, category: 'Outro', sent: 1, received: 1, share: 1 / 12 })),
    }
    render(<HistoryView fetchImpl={() => jsonResponse(many)} />)
    expect(await screen.findByText('And 2 more programs with less usage.')).toBeInTheDocument()
    expect(screen.queryByText('App 11')).not.toBeInTheDocument()
  })
})
