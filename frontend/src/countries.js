let names = null
try {
  names = new Intl.DisplayNames(['en-US'], { type: 'region' })
} catch {
  names = null
}

/** 'BR' -> 'Brazil'. Unknown codes come back unchanged. */
export function countryName(code) {
  if (!code) return null
  try {
    return names?.of(code) ?? code
  } catch {
    return code
  }
}
