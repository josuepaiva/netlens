const UNITS = ['B', 'KB', 'MB', 'GB', 'TB']

/** 1536 -> '1,5 KB' */
export function formatBytes(bytes) {
  let value = Math.max(0, bytes || 0)
  let unit = 0
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024
    unit += 1
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: digits })} ${UNITS[unit]}`
}

/** 2048 -> '2 KB/s' */
export function formatRate(bytesPerSecond) {
  return `${formatBytes(bytesPerSecond)}/s`
}