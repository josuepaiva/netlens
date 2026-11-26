import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { sampleAlerts } from '../testData.js'
import AlertsPanel from './AlertsPanel.jsx'

describe('AlertsPanel', () => {
  it('says all is clear when there are no alerts', () => {
    render(<AlertsPanel alerts={[]} dismissed={{}} onDismiss={() => {}} />)
    expect(screen.getByText('No unusual behavior found so far.')).toBeInTheDocument()
  })

  it('shows each alert with level, message and advice', () => {
    render(<AlertsPanel alerts={sampleAlerts} dismissed={{}} onDismiss={() => {}} />)

    expect(screen.getByText('Danger')).toBeInTheDocument()
    expect(screen.getByText('Unknown program sending data: xyz')).toBeInTheDocument()
    expect(screen.getByText('xyz has already sent 150 MB to the internet.')).toBeInTheDocument()
    expect(screen.getByText(/search for its name/)).toBeInTheDocument()
    expect(screen.getByText('Info')).toBeInTheDocument()
  })

  it('dismisses an alert', async () => {
    const onDismiss = vi.fn()
    render(<AlertsPanel alerts={sampleAlerts} dismissed={{}} onDismiss={onDismiss} />)

    await userEvent.click(screen.getAllByRole('button', { name: 'Got it' })[0])

    expect(onDismiss).toHaveBeenCalledWith(sampleAlerts[0])
  })

  it('hides dismissed alerts behind a toggle', async () => {
    render(
      <AlertsPanel alerts={sampleAlerts} dismissed={{ 'unknown-upload:xyz': 'danger' }} onDismiss={() => {}} />,
    )
    expect(screen.queryByText('Unknown program sending data: xyz')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Show 1 alert already seen' }))
    expect(screen.getByText('Unknown program sending data: xyz')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Got it' })).toHaveLength(1)

    await userEvent.click(screen.getByRole('button', { name: 'Hide alerts already seen' }))
    expect(screen.queryByText('Unknown program sending data: xyz')).not.toBeInTheDocument()
  })

  it('shows a dismissed alert again when it gets worse', () => {
    render(
      <AlertsPanel alerts={sampleAlerts} dismissed={{ 'unknown-upload:xyz': 'warning' }} onDismiss={() => {}} />,
    )
    expect(screen.getByText('Unknown program sending data: xyz')).toBeInTheDocument()
  })
})
