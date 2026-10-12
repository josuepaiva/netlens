let names = null
try {
  names = new Intl.DisplayNames(['pt-BR'], { type: 'region' })
} catch {
  names = null
}

/** 'US' -> 'Estados Unidos'. Codigos desconhecidos voltam como vieram. */
export function countryName(code) {
  if (!code) return null
  try {
    return names?.of(code) ?? code
  } catch {
    return code
  }
}
