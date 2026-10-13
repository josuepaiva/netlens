export const snapshot = {
  generated_at: '2026-10-12T12:00:00+00:00',
  totals: {
    apps: 2,
    connections: 4,
    sent: 1536,
    received: 5242880,
    sent_rate: 0,
    received_rate: 1024,
  },
  ip_database: 'ready',
  traffic_capture: { status: 'ready', detail: null },
  windows_notifications: { status: 'ready', detail: null },
  alerts: [],
  today: { sent: 2097152, received: 10485760 },
  timeline: [
    { time: '21:00:00', sent_rate: 0, received_rate: 512 },
    { time: '21:00:02', sent_rate: 2048, received_rate: 4096 },
    { time: '21:00:04', sent_rate: 0, received_rate: 1024 },
  ],
  apps: [
    {
      name: 'Google Chrome',
      category: 'Navegador',
      process: 'chrome.exe',
      pids: [10],
      connections: 3,
      sent: 1536,
      received: 5242880,
      sent_rate: 0,
      received_rate: 1024,
      alert_level: null,
      unknown_destinations: 1,
      countries: ['US'],
      destinations: [
        {
          ip: '142.250.79.46',
          port: 443,
          site: 'mail.google.com',
          host: 'gru14s01-in-f14.1e100.net',
          company: 'Google',
          country: 'US',
          network_owner: 'GOOGLE',
          service: 'Conexão segura (HTTPS)',
          tracker: null,
          network: 'internet',
          connections: 2,
          sent: 1536,
          received: 5242880,
          sent_rate: 0,
          received_rate: 1024,
        },
        {
          ip: '52.1.2.3',
          port: 8443,
          site: null,
          host: null,
          company: null,
          country: null,
          network_owner: null,
          service: 'Porta 8443',
          tracker: null,
          network: 'internet',
          connections: 1,
          sent: 0,
          received: 0,
          sent_rate: 0,
          received_rate: 0,
        },
      ],
    },
    {
      name: 'Spotify',
      category: 'Música',
      process: 'spotify.exe',
      pids: [20],
      connections: 1,
      sent: 0,
      received: 0,
      sent_rate: 0,
      received_rate: 0,
      alert_level: null,
      unknown_destinations: 0,
      countries: ['SE'],
      destinations: [
        {
          ip: '35.186.224.25',
          port: 443,
          site: null,
          host: 'ap.spotify.com',
          company: 'Spotify',
          country: 'SE',
          network_owner: 'SPOTIFY',
          service: 'Conexão segura (HTTPS)',
          tracker: null,
          network: 'internet',
          connections: 1,
          sent: 0,
          received: 0,
          sent_rate: 0,
          received_rate: 0,
        },
      ],
    },
  ],
}

export const sampleAlerts = [
  {
    id: 'envio-desconhecido:xyz',
    level: 'perigo',
    app: 'xyz',
    title: 'Programa desconhecido enviando dados: xyz',
    message: 'xyz já enviou 150 MB para a internet.',
    advice: 'Se você não sabe o que é esse programa, pesquise o nome dele ou feche-o.',
  },
  {
    id: 'rastreadores:Google Chrome',
    level: 'info',
    app: 'Google Chrome',
    title: 'Google Chrome conversou com 1 rastreador',
    message: 'Rastreadores de anúncios e de uso: Google Analytics.',
    advice: 'Um bloqueador de anúncios reduz isso.',
  },
]

export const historySample = {
  days: 7,
  unit: 'day',
  start: '2026-10-06',
  totals: { sent: 1048576, received: 3145728 },
  series: [
    { key: '2026-10-11', sent: 0, received: 1048576 },
    { key: '2026-10-12', sent: 1048576, received: 2097152 },
  ],
  apps: [
    { name: 'OneDrive', category: 'Armazenamento na nuvem', sent: 1048576, received: 1048576, share: 0.5 },
    { name: 'Spotify', category: 'Música', sent: 0, received: 2097152, share: 0.5 },
  ],
  alerts: [
    {
      id: 'envio-desconhecido:xyz',
      level: 'atencao',
      app: 'xyz',
      title: 'xyz enviando dados',
      message: 'xyz já enviou 15 MB.',
      first_seen: '2026-10-12 14:30:00',
      last_seen: '2026-10-12 15:00:00',
    },
  ],
}

/** fetch falso que responde conforme a URL (snapshot ou historico). */
export function routedFetch(routes) {
  return (url) => {
    const match = Object.keys(routes).find((prefix) => url.startsWith(prefix))
    return match ? jsonResponse(routes[match]) : jsonResponse({ detail: 'não encontrado' }, 404)
  }
}

export function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  })
}
