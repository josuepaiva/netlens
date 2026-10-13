// Cenarios do servidor de testes (backend/wiresharkeasy/e2e_server.py).
// Cada teste comeca com reset: app, uso acumulado, historico e notificacoes do zero.

export const MB = 1024 * 1024

/** PC tranquilo: navegador e musica, tudo identificado. */
export const calm = {
  connections: [
    { pid: 10, process: 'chrome.exe', ip: '142.250.79.46', exe: 'C:\\Program Files\\Google\\Chrome\\chrome.exe' },
    { pid: 10, process: 'chrome.exe', ip: '104.16.1.1' },
    { pid: 20, process: 'spotify.exe', ip: '35.186.224.25' },
  ],
  owners: { 'tcp:50000': 'chrome.exe', 'tcp:50001': 'chrome.exe', 'tcp:50002': 'spotify.exe' },
  traffic: [
    { local_port: 50000, ip: '142.250.79.46', sent: 1 * MB, received: 5 * MB },
    { local_port: 50001, ip: '104.16.1.1', sent: 0, received: 1 * MB },
    { local_port: 50002, ip: '35.186.224.25', sent: 0, received: 3 * MB },
  ],
  sites: { '142.250.79.46': 'mail.google.com' },
  hosts: { '35.186.224.25': 'ap.spotify.com' },
  ip_owners: {
    '142.250.79.46': [15169, 'US', 'GOOGLE'],
    '104.16.1.1': [13335, 'US', 'CLOUDFLARENET'],
    '35.186.224.25': [15169, 'SE', 'GOOGLE'],
  },
}

/** Programa rodando da pasta Temp e mandando 150 MB para um servidor sem nome. */
export const suspicious = {
  ...calm,
  connections: [
    ...calm.connections,
    { pid: 66, process: 'atualizador.exe', ip: '5.9.1.1', exe: 'C:\\Users\\ana\\AppData\\Local\\Temp\\atualizador.exe' },
  ],
  owners: { ...calm.owners, 'tcp:50066': 'atualizador.exe' },
  traffic: [...calm.traffic, { local_port: 50066, ip: '5.9.1.1', sent: 150 * MB, received: 10_000 }],
}

/** Chrome conversando com um rastreador conhecido. */
export const withTracker = {
  ...calm,
  connections: [...calm.connections, { pid: 10, process: 'chrome.exe', ip: '142.250.0.9' }],
  sites: { ...calm.sites, '142.250.0.9': 'www.google-analytics.com' },
  ip_owners: { ...calm.ip_owners, '142.250.0.9': [15169, 'US', 'GOOGLE'] },
}

/** Uma semana de historico guardado. */
export const withHistory = {
  ...calm,
  history: [
    { days_ago: 3, app: 'OneDrive', category: 'Armazenamento na nuvem', sent: 40 * MB, received: 2 * MB },
    { days_ago: 1, app: 'Google Chrome', category: 'Navegador', sent: 4 * MB, received: 60 * MB },
    { days_ago: 1, app: 'Spotify', category: 'Música', sent: 0, received: 30 * MB },
  ],
}

export async function useScenario(request, spec) {
  const response = await request.post('/__e2e/reset', { data: spec })
  if (!response.ok()) throw new Error(`Falha ao montar o cenário: ${response.status()}`)
}

export async function addTraffic(request, items) {
  const response = await request.post('/__e2e/traffic', { data: items })
  if (!response.ok()) throw new Error(`Falha ao adicionar tráfego: ${response.status()}`)
}

export async function notifications(request) {
  return (await request.get('/__e2e/notifications')).json()
}

export function nav(page, name) {
  return page.getByRole('navigation', { name: 'Seções' }).getByRole('button', { name: new RegExp(`^${name}`) })
}
