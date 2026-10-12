import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { sampleAlerts } from '../testData.js'
import AlertsPanel from './AlertsPanel.jsx'

describe('AlertsPanel', () => {
  it('says all is clear when there are no alerts', () => {
    render(<AlertsPanel alerts={[]} dismissed={{}} onDismiss={() => {}} />)
    expect(screen.getByText('Nenhum comportamento estranho encontrado até agora.')).toBeInTheDocument()
  })

  it('shows each alert with level, message and advice', () => {
    render(<AlertsPanel alerts={sampleAlerts} dismissed={{}} onDismiss={() => {}} />)

    expect(screen.getByText('Perigo')).toBeInTheDocument()
    expect(screen.getByText('Programa desconhecido enviando dados: xyz')).toBeInTheDocument()
    expect(screen.getByText('xyz já enviou 150 MB para a internet.')).toBeInTheDocument()
    expect(screen.getByText(/pesquise o nome dele/)).toBeInTheDocument()
    expect(screen.getByText('Informação')).toBeInTheDocument()
  })

  it('dismisses an alert', async () => {
    const onDismiss = vi.fn()
    render(<AlertsPanel alerts={sampleAlerts} dismissed={{}} onDismiss={onDismiss} />)

    await userEvent.click(screen.getAllByRole('button', { name: 'Entendi' })[0])

    expect(onDismiss).toHaveBeenCalledWith(sampleAlerts[0])
  })

  it('hides dismissed alerts behind a toggle', async () => {
    render(
      <AlertsPanel alerts={sampleAlerts} dismissed={{ 'envio-desconhecido:xyz': 'perigo' }} onDismiss={() => {}} />,
    )
    expect(screen.queryByText('Programa desconhecido enviando dados: xyz')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Mostrar 1 alerta já visto' }))
    expect(screen.getByText('Programa desconhecido enviando dados: xyz')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Entendi' })).toHaveLength(1)

    await userEvent.click(screen.getByRole('button', { name: 'Esconder alertas já vistos' }))
    expect(screen.queryByText('Programa desconhecido enviando dados: xyz')).not.toBeInTheDocument()
  })

  it('shows a dismissed alert again when it gets worse', () => {
    render(
      <AlertsPanel alerts={sampleAlerts} dismissed={{ 'envio-desconhecido:xyz': 'atencao' }} onDismiss={() => {}} />,
    )
    expect(screen.getByText('Programa desconhecido enviando dados: xyz')).toBeInTheDocument()
  })
})
