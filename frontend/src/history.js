import { formatBytes } from './format.js'

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

/** '14' -> '14h'; '2026-10-12' -> 'seg 12/10' (ou '12/10' com short, para caber no eixo) */
export function pointLabel(key, unit, { short = false } = {}) {
  if (unit === 'hour') return `${Number(key)}h`
  const [year, month, day] = key.split('-').map(Number)
  const date = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`
  if (short) return date
  return `${WEEKDAYS[new Date(year, month - 1, day).getDay()]} ${date}`
}

const PERIOD_TEXT = { 1: 'Hoje', 7: 'Nos últimos 7 dias', 30: 'Nos últimos 30 dias' }

/** Frase-resumo do periodo, em portugues simples. */
export function describeHistory(history) {
  const { totals, apps, days } = history
  const period = PERIOD_TEXT[days] ?? `Nos últimos ${days} dias`
  if (!totals.sent && !totals.received) {
    return `${period} ainda não há dados guardados. O histórico é gravado enquanto o coletor está rodando.`
  }
  const top = apps[0]
  const share = Math.round(top.share * 100)
  return (
    `${period} o PC baixou ${formatBytes(totals.received)} e enviou ${formatBytes(totals.sent)}. ` +
    `Quem mais usou foi ${top.name} (${share < 1 ? 'menos de 1' : share}% do total).`
  )
}

/** '2026-10-12 14:30:00' -> '12/10 às 14:30' */
export function formatWhen(value) {
  const [date, time] = value.split(' ')
  const [, month, day] = date.split('-')
  return `${day}/${month} às ${time.slice(0, 5)}`
}
