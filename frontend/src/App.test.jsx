import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App, { filterApps } from './App.jsx'
import { historySample, jsonResponse, routedFetch, sampleAlerts, snapshot } from './testData.js'

function nav(name) {
  return within(screen.getByRole('navigation', { name: 'Sections' })).getByRole('button', { name: new RegExp(`^${name}`) })
}

async function openPrograms() {
  await userEvent.click(nav('Programs'))
}

describe('App - overview', () => {
  it('opens on the overview with the main numbers', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)

    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument()
    expect(screen.getByText('Downloading now').closest('.tile')).toHaveTextContent('1 KB/s')
    expect(screen.getByText('Used today').closest('.tile')).toHaveTextContent('12 MB')
    expect(screen.getByText('Connected programs').closest('.tile')).toHaveTextContent('2')
    expect(screen.getByText('Alerts', { selector: '.tile-name' }).closest('.tile')).toHaveTextContent(
      'all clear',
    )
  })

  it('shows the live chart, top programs and top destinations', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByRole('heading', { name: 'Overview' })

    expect(screen.getByTestId('live-plot')).toHaveAccessibleName(/Now: downloading 1 KB\/s, uploading 0 B\/s/)
    const top = screen.getByRole('region', { name: 'Programs that used the most' })
    expect(within(top).getAllByRole('listitem')[0]).toHaveTextContent('Google Chrome')
    const table = screen.getByRole('region', { name: 'Top destinations' })
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent('Google Chrome')
  })

  it('opens the programs page filtered when a top program is clicked', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    const top = await screen.findByRole('region', { name: 'Programs that used the most' })

    await userEvent.click(within(top).getByRole('button', { name: /Spotify/ }))

    expect(screen.getByRole('heading', { name: 'Programs' })).toBeInTheDocument()
    expect(screen.getByLabelText('Search')).toHaveValue('Spotify')
    expect(screen.queryByText('Google Chrome')).not.toBeInTheDocument()
  })

  it('shows urgent alerts and counts them in the menu', async () => {
    render(<App fetchImpl={() => jsonResponse({ ...snapshot, alerts: sampleAlerts })} />)
    const panel = await screen.findByRole('region', { name: 'Recent alerts' })

    expect(within(panel).getByText('Unknown program sending data: xyz')).toBeInTheDocument()
    expect(within(panel).queryByText(/tracker/)).not.toBeInTheDocument() // info stays out of the summary
    expect(screen.getByLabelText('1 new alert')).toHaveTextContent('1')
    expect(screen.getByText('Alerts', { selector: '.tile-name' }).closest('.tile')).toHaveTextContent('1 danger')
  })
})

describe('App - programs', () => {
  it('lists the programs using the network', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByRole('heading', { name: 'Overview' })
    await openPrograms()

    expect(screen.getByText('Spotify')).toBeInTheDocument()
    expect(screen.getAllByText('Google Chrome').length).toBeGreaterThan(0)
  })

  it('filters by company, site and country', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByRole('heading', { name: 'Overview' })
    await openPrograms()

    await userEvent.type(screen.getByLabelText('Search'), 'sweden')
    expect(screen.queryByText('Google Chrome')).not.toBeInTheDocument()
    expect(screen.getByText('Spotify')).toBeInTheDocument()

    await userEvent.clear(screen.getByLabelText('Search'))
    await userEvent.type(screen.getByLabelText('Search'), 'netflix')
    expect(screen.getByText('No programs match this search.')).toBeInTheDocument()
  })

  it('says when nothing is using the network', async () => {
    const empty = { ...snapshot, apps: [], totals: { ...snapshot.totals, apps: 0, connections: 0 } }
    render(<App fetchImpl={() => jsonResponse(empty)} />)
    await screen.findByRole('heading', { name: 'Overview' })
    await openPrograms()
    expect(screen.getByText('No program is using the network right now.')).toBeInTheDocument()
  })

  it('asks for internal connections when the checkbox is ticked', async () => {
    const fetchImpl = vi.fn(() => jsonResponse(snapshot))
    render(<App fetchImpl={fetchImpl} />)
    await screen.findByRole('heading', { name: 'Overview' })
    await openPrograms()

    await userEvent.click(screen.getByLabelText('Show connections inside this PC'))

    expect(fetchImpl).toHaveBeenLastCalledWith('/api/snapshot?include_this_pc=true')
  })
})

describe('App - alerts and history', () => {
  it('dismisses alerts on the alerts page and remembers it', async () => {
    const body = { ...snapshot, alerts: sampleAlerts }
    const { unmount } = render(<App fetchImpl={() => jsonResponse(body)} />)
    await screen.findByRole('heading', { name: 'Overview' })
    await userEvent.click(nav('Alerts'))

    await userEvent.click(screen.getAllByRole('button', { name: 'Got it' })[0])
    expect(screen.queryByText('Unknown program sending data: xyz')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/new alert/)).not.toBeInTheDocument()

    unmount()
    render(<App fetchImpl={() => jsonResponse(body)} />)
    await screen.findByRole('heading', { name: 'Overview' })
    expect(screen.queryByLabelText(/new alert/)).not.toBeInTheDocument()
  })

  it('opens the history page', async () => {
    render(<App fetchImpl={routedFetch({ '/api/snapshot': snapshot, '/api/history': historySample })} />)
    await screen.findByRole('heading', { name: 'Overview' })

    await userEvent.click(nav('History'))

    expect(screen.getByRole('heading', { name: 'History', level: 1 })).toBeInTheDocument()
    expect(await screen.findByText('Top users')).toBeInTheDocument()
    expect(screen.getByText('Total in period').closest('.tile')).toHaveTextContent('4 MB')
  })
})

describe('App - collector status', () => {
  it('shows the collector health in the sidebar', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    const health = await screen.findByLabelText('Collector status')
    expect(health).toHaveTextContent('Capture: working')
    expect(health).toHaveTextContent('Company database: working')
    expect(health).toHaveTextContent('Windows notifications: working')
  })

  it.each([
    [{ ip_database: 'missing' }, /was not found/],
    [{ ip_database: 'error' }, /is corrupted/],
    [{ traffic_capture: { status: 'unavailable', detail: 'Npcap is not installed.' } }, /Npcap is not installed/],
    [{ windows_notifications: { status: 'unavailable', detail: 'x' } }, /Windows notifications aren't working/],
  ])('explains problems: %o', async (patch, message) => {
    render(<App fetchImpl={() => jsonResponse({ ...snapshot, ...patch })} />)
    expect(await screen.findByRole('status')).toHaveTextContent(message)
  })

  it('has no notice when everything works', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByRole('heading', { name: 'Overview' })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows an error when the collector is down', async () => {
    render(<App fetchImpl={() => Promise.reject(new TypeError('Failed to fetch'))} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Is it running?')
    expect(screen.getByText('No connection to the collector')).toBeInTheDocument()
  })

  it('pauses and resumes', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByRole('heading', { name: 'Overview' })

    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByText('Paused')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Resume' }))
    expect(screen.getByText('Live')).toBeInTheDocument()
  })

  it('switches between dark and light themes', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByRole('heading', { name: 'Overview' })
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')

    await userEvent.click(screen.getByRole('button', { name: 'Use light theme' }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    expect(localStorage.getItem('netlens:theme')).toBe('light')
  })
})

describe('filterApps', () => {
  it('matches app, process, host, site and ip, ignoring case and spaces', () => {
    expect(filterApps(snapshot.apps, '  CHROME ')).toHaveLength(1)
    expect(filterApps(snapshot.apps, '1e100')).toHaveLength(1)
    expect(filterApps(snapshot.apps, 'mail.google')).toHaveLength(1)
    expect(filterApps(snapshot.apps, '35.186')).toHaveLength(1)
    expect(filterApps(snapshot.apps, '')).toHaveLength(2)
    expect(filterApps(snapshot.apps, 'nada')).toHaveLength(0)
  })
})
