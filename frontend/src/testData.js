export const snapshot = {
  generated_at: '2026-10-12T12:00:00+00:00',
  totals: { apps: 2, connections: 4 },
  ip_database: 'ready',
  apps: [
    {
      name: 'Google Chrome',
      category: 'Navegador',
      process: 'chrome.exe',
      pids: [10],
      connections: 3,
      unknown_destinations: 1,
      countries: ['US'],
      destinations: [
        {
          ip: '142.250.79.46',
          port: 443,
          host: 'gru14s01-in-f14.1e100.net',
          company: 'Google',
          country: 'US',
          network_owner: 'GOOGLE',
          service: 'Conexão segura (HTTPS)',
          network: 'internet',
          connections: 2,
        },
        {
          ip: '52.1.2.3',
          port: 8443,
          host: null,
          company: null,
          country: null,
          network_owner: null,
          service: 'Porta 8443',
          network: 'internet',
          connections: 1,
        },
      ],
    },
    {
      name: 'Spotify',
      category: 'Música',
      process: 'spotify.exe',
      pids: [20],
      connections: 1,
      unknown_destinations: 0,
      countries: ['SE'],
      destinations: [
        {
          ip: '35.186.224.25',
          port: 443,
          host: 'ap.spotify.com',
          company: 'Spotify',
          country: 'SE',
          network_owner: 'SPOTIFY',
          service: 'Conexão segura (HTTPS)',
          network: 'internet',
          connections: 1,
        },
      ],
    },
  ],
}

export function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  })
}
