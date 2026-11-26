import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { snapshot } from '../testData.js'
import AppCard, { describeDestination } from './AppCard.jsx'

const chrome = snapshot.apps[0]

describe('AppCard', () => {
  it('summarizes who the app talks to', () => {
    render(<AppCard app={chrome} />)

    expect(screen.getByText('Google Chrome')).toBeInTheDocument()
    expect(screen.getByText('Browser')).toBeInTheDocument()
    expect(screen.getByText('1 unknown destination')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Talking to Google, Unidentified server · networks registered in United States · 3 connections',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('expands to show the destinations with country and network owner', async () => {
    render(<AppCard app={chrome} />)
    const header = screen.getByRole('button')

    await userEvent.click(header)

    expect(header).toHaveAttribute('aria-expanded', 'true')
    const cells = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent))
    expect(cells).toEqual([
      [
        'Googlemail.google.com',
        'United States',
        'Secure connection (HTTPS)',
        'gru14s01-in-f14.1e100.net · network GOOGLE (142.250.79.46:443)',
        '2',
        '↓ 5 MB ↑ 1.5 KB',
      ],
      ['Unidentified server', '—', 'Port 8443', '(52.1.2.3:8443)', '1', '—'],
    ])
    expect(screen.getByText('mail.google.com')).toHaveClass('site')
  })

  it('shows the current speed and totals of the app', () => {
    const { container } = render(<AppCard app={chrome} />)
    const traffic = container.querySelector('.app-traffic')
    expect(traffic).toHaveTextContent('now ↓ 1 KB/s ↑ 0 B/s · total ↓ 5 MB ↑ 1.5 KB')
    expect(traffic.querySelectorAll('.arrow-down')).toHaveLength(2)
    expect(traffic.querySelectorAll('.arrow-up')).toHaveLength(2)
  })

  it('marks apps with warnings or danger, but not info', () => {
    const { rerender } = render(<AppCard app={{ ...chrome, alert_level: 'danger' }} />)
    expect(screen.getByText('Danger')).toHaveClass('badge-danger')

    rerender(<AppCard app={{ ...chrome, alert_level: 'info' }} />)
    expect(screen.queryByText('Info')).not.toBeInTheDocument()
  })

  it('marks tracker destinations', async () => {
    const withTracker = {
      ...chrome,
      destinations: [{ ...chrome.destinations[0], tracker: 'Google Analytics' }],
    }
    render(<AppCard app={withTracker} />)
    await userEvent.click(screen.getByRole('button'))
    expect(screen.getByText('Tracker')).toHaveAttribute('title', 'Google Analytics')
  })

  it('shows no traffic line when nothing was measured', () => {
    render(<AppCard app={snapshot.apps[1]} />)
    expect(screen.queryByText(/total ↓/)).not.toBeInTheDocument()
  })

  it('omits the country part when no destination has one', () => {
    render(<AppCard app={{ ...chrome, countries: [] }} />)
    expect(
      screen.getByText('Talking to Google, Unidentified server · 3 connections'),
    ).toBeInTheDocument()
  })

  it('hides the warning badge when every destination is known', () => {
    render(<AppCard app={snapshot.apps[1]} />)
    expect(screen.queryByText(/unknown/)).not.toBeInTheDocument()
    expect(screen.getByText(/1 connection$/)).toBeInTheDocument()
  })

  it('shortens long company lists', () => {
    const many = {
      ...chrome,
      destinations: ['A', 'B', 'C', 'D', 'E'].map((company, i) => ({
        ...chrome.destinations[0],
        ip: `1.1.1.${i}`,
        company,
      })),
    }
    render(<AppCard app={many} />)
    expect(screen.getByText(/Talking to A, B, C and 2 more/)).toBeInTheDocument()
  })
})

describe('describeDestination', () => {
  it('prefers company, then site, then host, then a friendly fallback', () => {
    expect(describeDestination({ company: 'Google', site: 'a.com', host: 'x' })).toBe('Google')
    expect(describeDestination({ company: null, site: 'a.com', host: 'x' })).toBe('a.com')
    expect(describeDestination({ company: null, host: 'srv.example.com' })).toBe('srv.example.com')
    expect(describeDestination({ company: null, host: null })).toBe('Unidentified server')
  })
})
