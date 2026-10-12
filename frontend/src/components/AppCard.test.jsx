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
    expect(screen.getByText('Navegador')).toBeInTheDocument()
    expect(screen.getByText('1 destino desconhecido')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Conversando com Google, Servidor não identificado · redes registradas em Estados Unidos · 3 conexões',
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
        'Google',
        'Estados Unidos',
        'Conexão segura (HTTPS)',
        'gru14s01-in-f14.1e100.net · rede GOOGLE (142.250.79.46:443)',
        '2',
      ],
      ['Servidor não identificado', '—', 'Porta 8443', '(52.1.2.3:8443)', '1'],
    ])
  })

  it('omits the country part when no destination has one', () => {
    render(<AppCard app={{ ...chrome, countries: [] }} />)
    expect(
      screen.getByText('Conversando com Google, Servidor não identificado · 3 conexões'),
    ).toBeInTheDocument()
  })

  it('hides the warning badge when every destination is known', () => {
    render(<AppCard app={snapshot.apps[1]} />)
    expect(screen.queryByText(/desconhecido/)).not.toBeInTheDocument()
    expect(screen.getByText(/1 conexão$/)).toBeInTheDocument()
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
    expect(screen.getByText(/Conversando com A, B, C e mais 2/)).toBeInTheDocument()
  })
})

describe('describeDestination', () => {
  it('prefers company, then host, then a friendly fallback', () => {
    expect(describeDestination({ company: 'Google', host: 'x' })).toBe('Google')
    expect(describeDestination({ company: null, host: 'srv.example.com' })).toBe('srv.example.com')
    expect(describeDestination({ company: null, host: null })).toBe('Servidor não identificado')
  })
})
