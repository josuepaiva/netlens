import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import UsageChart from './UsageChart.jsx'

const MB = 1024 * 1024
const series = [
  { key: '2026-10-11', sent: 0, received: 0 },
  { key: '2026-10-12', sent: 1 * MB, received: 3 * MB },
  { key: '2026-10-13', sent: 0, received: 2 * MB },
]

describe('UsageChart', () => {
  it('scales bars to the largest total', () => {
    render(<UsageChart series={series} unit="day" />)
    const heights = screen.getAllByTestId('bar-slot').map((slot) => slot.firstChild.style.height)
    expect(heights).toEqual(['0%', '100%', '50%'])
    expect(screen.getByText('4 MB')).toBeInTheDocument() // maximo do eixo
    expect(screen.getByRole('img')).toHaveAccessibleName('Uso por dia (baixado + enviado). Máximo 4 MB.')
  })

  it('shows a tooltip with download and upload on hover', async () => {
    render(<UsageChart series={series} unit="day" />)
    await userEvent.hover(screen.getAllByTestId('bar-slot')[1])

    const tooltip = screen.getByRole('tooltip')
    expect(tooltip).toHaveTextContent('seg 12/10')
    expect(tooltip).toHaveTextContent('↓ baixado 3 MB')
    expect(tooltip).toHaveTextContent('↑ enviado 1 MB')

    await userEvent.unhover(screen.getAllByTestId('bar-slot')[1])
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('switches to a table view', async () => {
    render(<UsageChart series={series} unit="hour" />)
    await userEvent.click(screen.getByRole('button', { name: 'Ver como tabela' }))
    expect(screen.getAllByRole('row')).toHaveLength(4)
    expect(screen.getByRole('columnheader', { name: 'Hora' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ver como gráfico' }))
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('draws empty bars when there is no data', () => {
    render(<UsageChart series={[{ key: '01', sent: 0, received: 0 }]} unit="hour" />)
    expect(screen.getByTestId('bar-slot').firstChild.style.height).toBe('0%')
  })
})
