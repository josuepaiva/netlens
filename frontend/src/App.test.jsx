import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App, { filterApps } from './App.jsx'
import { historySample, jsonResponse, routedFetch, sampleAlerts, snapshot } from './testData.js'

function nav(name) {
  return within(screen.getByRole('navigation', { name: 'Seções' })).getByRole('button', { name: new RegExp(`^${name}`) })
}

async function openPrograms() {
  await userEvent.click(nav('Programas'))
}

describe('App - visão geral', () => {
  it('opens on the overview with the main numbers', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)

    expect(await screen.findByRole('heading', { name: 'Visão geral' })).toBeInTheDocument()
    expect(screen.getByText('Baixando agora').closest('.tile')).toHaveTextContent('1 KB/s')
    expect(screen.getByText('Usado hoje').closest('.tile')).toHaveTextContent('12 MB')
    expect(screen.getByText('Programas conectados').closest('.tile')).toHaveTextContent('2')
    expect(screen.getByText('Alertas', { selector: '.tile-label' }).closest('.tile')).toHaveTextContent(
      'tudo tranquilo',
    )
  })

  it('shows the live chart, top programs and top destinations', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByRole('heading', { name: 'Visão geral' })

    expect(screen.getByTestId('live-plot')).toHaveAccessibleName(/Agora: baixando 1 KB\/s, enviando 0 B\/s/)
    const top = screen.getByRole('region', { name: 'Programas que mais usaram' })
    expect(within(top).getAllByRole('listitem')[0]).toHaveTextContent('Google Chrome')
    const table = screen.getByRole('region', { name: 'Principais destinos' })
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent('Google Chrome')
  })

  it('opens the programs page filtered when a top program is clicked', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    const top = await screen.findByRole('region', { name: 'Programas que mais usaram' })

    await userEvent.click(within(top).getByRole('button', { name: /Spotify/ }))

    expect(screen.getByRole('heading', { name: 'Programas' })).toBeInTheDocument()
    expect(screen.getByLabelText('Buscar')).toHaveValue('Spotify')
    expect(screen.queryByText('Google Chrome')).not.toBeInTheDocument()
  })

  it('shows urgent alerts and counts them in the menu', async () => {
    render(<App fetchImpl={() => jsonResponse({ ...snapshot, alerts: sampleAlerts })} />)
    const panel = await screen.findByRole('region', { name: 'Alertas recentes' })

    expect(within(panel).getByText('Programa desconhecido enviando dados: xyz')).toBeInTheDocument()
    expect(within(panel).queryByText(/rastreador/)).not.toBeInTheDocument() // info fica fora do resumo
    expect(screen.getByLabelText('1 alertas novos')).toHaveTextContent('1')
    expect(screen.getByText('Alertas', { selector: '.tile-label' }).closest('.tile')).toHaveTextContent('1 de perigo')
  })
})

describe('App - programas', () => {
  it('lists the programs using the network', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByRole('heading', { name: 'Visão geral' })
    await openPrograms()

    expect(screen.getByText('Spotify')).toBeInTheDocument()
    expect(screen.getAllByText('Google Chrome').length).toBeGreaterThan(0)
  })

  it('filters by company, site and country', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByRole('heading', { name: 'Visão geral' })
    await openPrograms()

    await userEvent.type(screen.getByLabelText('Buscar'), 'suécia')
    expect(screen.queryByText('Google Chrome')).not.toBeInTheDocument()
    expect(screen.getByText('Spotify')).toBeInTheDocument()

    await userEvent.clear(screen.getByLabelText('Buscar'))
    await userEvent.type(screen.getByLabelText('Buscar'), 'netflix')
    expect(screen.getByText('Nenhum programa encontrado para essa busca.')).toBeInTheDocument()
  })

  it('says when nothing is using the network', async () => {
    const empty = { ...snapshot, apps: [], totals: { ...snapshot.totals, apps: 0, connections: 0 } }
    render(<App fetchImpl={() => jsonResponse(empty)} />)
    await screen.findByRole('heading', { name: 'Visão geral' })
    await openPrograms()
    expect(screen.getByText('Nenhum programa está usando a rede agora.')).toBeInTheDocument()
  })

  it('asks for internal connections when the checkbox is ticked', async () => {
    const fetchImpl = vi.fn(() => jsonResponse(snapshot))
    render(<App fetchImpl={fetchImpl} />)
    await screen.findByRole('heading', { name: 'Visão geral' })
    await openPrograms()

    await userEvent.click(screen.getByLabelText('Mostrar conexões internas do PC'))

    expect(fetchImpl).toHaveBeenLastCalledWith('/api/snapshot?include_this_pc=true')
  })
})

describe('App - alertas e histórico', () => {
  it('dismisses alerts on the alerts page and remembers it', async () => {
    const body = { ...snapshot, alerts: sampleAlerts }
    const { unmount } = render(<App fetchImpl={() => jsonResponse(body)} />)
    await screen.findByRole('heading', { name: 'Visão geral' })
    await userEvent.click(nav('Alertas'))

    await userEvent.click(screen.getAllByRole('button', { name: 'Entendi' })[0])
    expect(screen.queryByText('Programa desconhecido enviando dados: xyz')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/alertas novos/)).not.toBeInTheDocument()

    unmount()
    render(<App fetchImpl={() => jsonResponse(body)} />)
    await screen.findByRole('heading', { name: 'Visão geral' })
    expect(screen.queryByLabelText(/alertas novos/)).not.toBeInTheDocument()
  })

  it('opens the history page', async () => {
    render(<App fetchImpl={routedFetch({ '/api/snapshot': snapshot, '/api/history': historySample })} />)
    await screen.findByRole('heading', { name: 'Visão geral' })

    await userEvent.click(nav('Histórico'))

    expect(screen.getByRole('heading', { name: 'Histórico', level: 1 })).toBeInTheDocument()
    expect(await screen.findByText('Quem mais usou')).toBeInTheDocument()
    expect(screen.getByText('Total no período').closest('.tile')).toHaveTextContent('4 MB')
  })
})

describe('App - estado do coletor', () => {
  it('shows the collector health in the sidebar', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    const health = await screen.findByLabelText('Estado do coletor')
    expect(health).toHaveTextContent('Captura: funcionando')
    expect(health).toHaveTextContent('Base de empresas: funcionando')
    expect(health).toHaveTextContent('Avisos do Windows: funcionando')
  })

  it.each([
    [{ ip_database: 'missing' }, /não foi encontrada/],
    [{ ip_database: 'error' }, /está corrompida/],
    [{ traffic_capture: { status: 'unavailable', detail: 'O Npcap não está instalado.' } }, /O Npcap não está instalado/],
    [{ windows_notifications: { status: 'unavailable', detail: 'x' } }, /Os avisos do Windows não estão funcionando/],
  ])('explains problems: %o', async (patch, message) => {
    render(<App fetchImpl={() => jsonResponse({ ...snapshot, ...patch })} />)
    expect(await screen.findByRole('status')).toHaveTextContent(message)
  })

  it('has no notice when everything works', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByRole('heading', { name: 'Visão geral' })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows an error when the collector is down', async () => {
    render(<App fetchImpl={() => Promise.reject(new TypeError('Failed to fetch'))} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Ele está rodando?')
    expect(screen.getByText('Sem conexão com o coletor')).toBeInTheDocument()
  })

  it('pauses and resumes', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByRole('heading', { name: 'Visão geral' })

    await userEvent.click(screen.getByRole('button', { name: 'Pausar' }))
    expect(screen.getByText('Pausado')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(screen.getByText('Ao vivo')).toBeInTheDocument()
  })

  it('switches between dark and light themes', async () => {
    render(<App fetchImpl={() => jsonResponse(snapshot)} />)
    await screen.findByRole('heading', { name: 'Visão geral' })
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')

    await userEvent.click(screen.getByRole('button', { name: 'Usar tema claro' }))
    expect(document.documentElement).toHaveAttribute('data-theme', 'light')
    expect(localStorage.getItem('wiresharkeasy:theme')).toBe('light')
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
