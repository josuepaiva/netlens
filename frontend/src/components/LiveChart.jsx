import { useState } from 'react'
import { formatRate } from '../format.js'

const W = 1000
const H = 220

/**
 * Arredonda para cima num valor "redondo" (1, 2, 5 x 10^n) na unidade em que ele sera
 * exibido (B, KB, MB... de 1024), para o topo do eixo virar "5 KB/s" e nao "4,9 KB/s".
 */
export function niceMax(value) {
  if (!(value > 0)) return 1024
  let unit = 1
  while (value / unit >= 1024) unit *= 1024
  const scaled = value / unit
  const exponent = 10 ** Math.floor(Math.log10(scaled))
  const fraction = scaled / exponent
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10
  return nice * exponent * unit
}

function pathFor(values, max) {
  const step = values.length > 1 ? W / (values.length - 1) : 0
  return values.map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${(H - (v / max) * H).toFixed(1)}`)
}

const SERIES = [
  { key: 'received_rate', label: 'Baixando', className: 'series-down', keyClass: 'key-down' },
  { key: 'sent_rate', label: 'Enviando', className: 'series-up', keyClass: 'key-up' },
]

/** Velocidade do PC nos ultimos minutos: duas series, mira vertical e tooltip com as duas. */
export default function LiveChart({ timeline, emptyMessage }) {
  const [active, setActive] = useState(null)

  if (!timeline || timeline.length < 2) {
    return <div className="chart-empty">{emptyMessage ?? 'Juntando os primeiros segundos de dados…'}</div>
  }

  const max = niceMax(Math.max(...timeline.flatMap((p) => [p.sent_rate, p.received_rate])))
  const last = timeline.length - 1
  const point = active === null ? null : timeline[active]
  const left = active === null ? 0 : (active / last) * 100

  function pick(clientX, rect) {
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    setActive(Math.round(ratio * last))
  }

  function onKeyDown(event) {
    if (event.key === 'ArrowLeft') setActive((i) => Math.max(0, (i ?? last) - 1))
    else if (event.key === 'ArrowRight') setActive((i) => Math.min(last, (i ?? last) + 1))
    else if (event.key === 'Escape') setActive(null)
  }

  const current = timeline[last]
  return (
    <div className="live-chart">
      <div className="y-axis" aria-hidden="true">
        <span>{formatRate(max)}</span>
        <span>{formatRate(max / 2)}</span>
        <span>0</span>
      </div>
      <div
        className="plot"
        role="img"
        tabIndex={0}
        aria-label={`Velocidade nos últimos minutos. Agora: baixando ${formatRate(
          current.received_rate,
        )}, enviando ${formatRate(current.sent_rate)}. Use as setas para ver cada momento.`}
        onMouseMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
        onMouseLeave={() => setActive(null)}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        data-testid="live-plot"
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          {[0, H / 2, H].map((y) => (
            <line key={y} className="gridline" x1="0" x2={W} y1={y} y2={y} vectorEffect="non-scaling-stroke" />
          ))}
          {SERIES.map(({ key, className }) => {
            const d = pathFor(
              timeline.map((p) => p[key]),
              max,
            )
            return (
              <g key={key} className={className}>
                <path className="series-area" d={`${d.join(' ')} L${W},${H} L0,${H} Z`} opacity="0.1" />
                <path className="series-line" d={d.join(' ')} vectorEffect="non-scaling-stroke" />
              </g>
            )
          })}
        </svg>
        {point && (
          <>
            <div className="crosshair" style={{ left: `${left}%` }} />
            <div
              className="chart-tooltip"
              role="tooltip"
              style={{
                top: 8,
                left: `${left}%`,
                transform: left > 60 ? 'translateX(calc(-100% - 10px))' : 'translateX(10px)',
              }}
            >
              <span className="muted">{point.time}</span>
              {SERIES.map(({ key, label, keyClass }) => (
                <span key={key} className="row">
                  <span className={`key ${keyClass}`} />
                  <strong>{formatRate(point[key])}</strong>
                  <span className="muted">{label.toLowerCase()}</span>
                </span>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="x-axis" aria-hidden="true">
        <span>{timeline[0].time}</span>
        <span>agora</span>
      </div>
    </div>
  )
}

export function LiveLegend() {
  return (
    <div className="legend">
      {SERIES.map(({ key, label, keyClass }) => (
        <span key={key}>
          <span className={`key ${keyClass}`} />
          {label}
        </span>
      ))}
    </div>
  )
}
