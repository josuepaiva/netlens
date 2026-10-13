import { useState } from 'react'
import { formatBytes } from '../format.js'
import { pointLabel } from '../history.js'

/** Barras de uma serie so (total por hora ou por dia), com tooltip e versao em tabela. */
export default function UsageChart({ series, unit }) {
  const [hovered, setHovered] = useState(null)
  const [asTable, setAsTable] = useState(false)
  const totals = series.map((p) => p.sent + p.received)
  const max = Math.max(...totals, 0)
  // Rotulos do eixo: no maximo ~8, para nao embolar
  const labelEvery = Math.max(1, Math.ceil(series.length / 8))
  const caption = unit === 'hour' ? 'Uso por hora (baixado + enviado)' : 'Uso por dia (baixado + enviado)'

  return (
    <figure className="usage-chart">
      <figcaption>
        <span>{caption}</span>
        <button type="button" className="link" onClick={() => setAsTable((v) => !v)}>
          {asTable ? 'Ver como gráfico' : 'Ver como tabela'}
        </button>
      </figcaption>

      {asTable ? (
        <table className="destinations">
          <thead>
            <tr>
              <th>{unit === 'hour' ? 'Hora' : 'Dia'}</th>
              <th>Baixado</th>
              <th>Enviado</th>
            </tr>
          </thead>
          <tbody>
            {series.map((p) => (
              <tr key={p.key}>
                <td>{pointLabel(p.key, unit)}</td>
                <td>{formatBytes(p.received)}</td>
                <td>{formatBytes(p.sent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="chart-area">
          <span className="chart-max">{max > 0 ? formatBytes(max) : ''}</span>
          <div className="bars" role="img" aria-label={`${caption}. Máximo ${formatBytes(max)}.`}>
            {series.map((p, i) => (
              <div
                key={p.key}
                className="bar-slot"
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
                data-testid="bar-slot"
              >
                <div
                  className="bar"
                  style={{ height: max > 0 ? `${(totals[i] / max) * 100}%` : '0%' }}
                />
                {hovered === i && (
                  <div className="chart-tooltip" role="tooltip">
                    <strong>{pointLabel(p.key, unit)}</strong>
                    <span>↓ baixado {formatBytes(p.received)}</span>
                    <span>↑ enviado {formatBytes(p.sent)}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="bar-labels" aria-hidden="true">
            {series.map((p, i) => (
              <span key={p.key}>{i % labelEvery === 0 ? pointLabel(p.key, unit) : ''}</span>
            ))}
          </div>
        </div>
      )}
    </figure>
  )
}
