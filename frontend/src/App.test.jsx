import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App, { filterApps } from './App.jsx'
import { historySample, jsonResponse, routedFetch, sampleAlerts, snapshot } from './testData.js'

describe('App', () => {
  it('lists the apps using the network', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)

    expect(await screen.findByText('Google Chrome')).toBeInTheDocument()
    expect(screen.getByText('Spotify')).toBeInTheDocument()
    expect(screen.getByText(/2 programas com 4 conexões abertas agora/)).toBeInTheDocument()
  })

  it('filters by company name', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByText('Google Chrome')

    await userEvent.type(screen.getByLabelText('Buscar'), 'spotify')

    expect(screen.queryByText('Google Chrome')).not.toBeInTheDocument()
    expect(screen.getByText('Spotify')).toBeInTheDocument()
  })

  it('says when the search finds nothing', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByText('Google Chrome')

    await userEvent.type(screen.getByLabelText('Buscar'), 'netflix')

    expect(screen.getByText('Nenhum programa encontrado para essa busca.')).toBeInTheDocument()
  })

  it('says when nothing is using the network', async () => {
    const empty = { ...snapshot, apps: [], totals: { apps: 0, connections: 0 } }
    render(<App fetchImpl={() => jsonResponse(empty)} />)

    expect(await screen.findByText('Nenhum programa está usando a rede agora.')).toBeInTheDocument()
  })

  it('has no notice when the ip database is ready', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByText('Google Chrome')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it.each([
    ['missing', /não foi encontrada/],
    ['error', /está corrompida/],
    ['loading', /Carregando a base/],
  ])('explains the ip database state "%s"', async (state, message) => {
    render(<App fetchImpl={() => jsonResponse({ ...snapshot, ip_database: state })} />)
    expect(await screen.findByRole('status')).toHaveTextContent(message)
  })

  it('shows the traffic of the whole PC', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    expect(
      await screen.findByText('Este PC: agora ↓ 1 KB/s ↑ 0 B/s · total ↓ 5 MB ↑ 1,5 KB'),
    ).toBeInTheDocument()
  })

  it('explains when traffic capture is unavailable', async () => {
    const body = {
      ...snapshot,
      traffic_capture: { status: 'unavailable', detail: 'O Npcap não está instalado.' },
    }
    render(<App fetchImpl={() => jsonResponse(body)} />)
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Não dá para medir quantos dados cada programa usa. O Npcap não está instalado.',
    )
    expect(screen.getByText('Google Chrome')).toBeInTheDocument()
  })

  it('shows alerts and remembers when one is dismissed', async () => {
    const body = { ...snapshot, alerts: sampleAlerts }
    const { unmount } = render(<App fetchImpl={() => jsonResponse(body)} />)

    expect(await screen.findByText('Programa desconhecido enviando dados: xyz')).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Entendi' })[0])
    expect(screen.queryByText('Programa desconhecido enviando dados: xyz')).not.toBeInTheDocument()

    unmount()
    render(<App fetchImpl={() => jsonResponse(body)} />)
    expect(await screen.findByText('Google Chrome conversou com 1 rastreador')).toBeInTheDocument()
    expect(screen.queryByText('Programa desconhecido enviando dados: xyz')).not.toBeInTheDocument()
  })

  it('says all is clear when there are no alerts', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    expect(await screen.findByText('Nenhum comportamento estranho encontrado até agora.')).toBeInTheDocument()
  })

  it('says Windows notifications are on when the collector can send them', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    expect(await screen.findByText('Avisos do Windows ligados')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('explains when Windows notifications are broken', async () => {
    const body = {
      ...snapshot,
      windows_notifications: { status: 'unavailable', detail: 'Não foi possível mostrar a notificação do Windows: x' },
    }
    render(<App fetchImpl={() => jsonResponse(body)} />)
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Os avisos do Windows não estão funcionando. Não foi possível mostrar a notificação do Windows: x',
    )
    expect(screen.queryByText('Avisos do Windows ligados')).not.toBeInTheDocument()
  })

  it('switches between the live view and the history', async () => {
    render(
      <App fetchImpl={routedFetch({ '/api/snapshot': snapshot, '/api/history': historySample })} />,
    )
    expect(await screen.findByText('Google Chrome')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Histórico' }))
    expect(await screen.findByText('Quem mais usou')).toBeInTheDocument()
    expect(screen.queryByLabelText('Buscar')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Agora' }))
    expect(screen.getByLabelText('Buscar')).toBeInTheDocument()
  })

  it('filters by site name', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByText('Google Chrome')

    await userEvent.type(screen.getByLabelText('Buscar'), 'mail.google')

    expect(screen.getByText('Google Chrome')).toBeInTheDocument()
    expect(screen.queryByText('Spotify')).not.toBeInTheDocument()
  })

  it('filters by country name', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByText('Google Chrome')

    await userEvent.type(screen.getByLabelText('Buscar'), 'suécia')

    expect(screen.queryByText('Google Chrome')).not.toBeInTheDocument()
    expect(screen.getByText('Spotify')).toBeInTheDocument()
  })

  it('shows an error when the collector is down', async () => {
    render(<App fetchImpl={() => Promise.reject(new TypeError('Failed to fetch'))} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Ele está rodando?')
  })

  it('asks for internal connections when the checkbox is ticked', async () => {
    const fetchImpl = vi.fn(() => jsonResponse(snapshot))
    render(<App fetchImpl={fetchImpl} />)
    await screen.findByText('Google Chrome')

    await userEvent.click(screen.getByLabelText('Mostrar conexões internas do PC'))

    expect(fetchImpl).toHaveBeenLastCalledWith('/api/snapshot?include_this_pc=true')
  })

  it('pauses and resumes', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByText('Google Chrome')

    await userEvent.click(screen.getByRole('button', { name: 'Pausar' }))
    expect(screen.getByText(/\(pausado\)/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(screen.queryByText(/\(pausado\)/)).not.toBeInTheDocument()
  })
})

describe('filterApps', () => {
  it('matches app, process, host and ip, ignoring case and spaces', () => {
    expect(filterApps(snapshot.apps, '  CHROME ')).toHaveLength(1)
    expect(filterApps(snapshot.apps, '1e100')).toHaveLength(1)
    expect(filterApps(snapshot.apps, '35.186')).toHaveLength(1)
    expect(filterApps(snapshot.apps, '')).toHaveLength(2)
    expect(filterApps(snapshot.apps, 'nada')).toHaveLength(0)
  })
})
