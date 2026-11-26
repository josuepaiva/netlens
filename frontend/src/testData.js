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
      category: 'Browser',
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
          service: 'Secure connection (HTTPS)',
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
          service: 'Port 8443',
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
      category: 'Music',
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
          service: 'Secure connection (HTTPS)',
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
    id: 'unknown-upload:xyz',
    level: 'danger',
    app: 'xyz',
    title: 'Unknown program sending data: xyz',
    message: 'xyz has already sent 150 MB to the internet.',
    advice: "If you don't know what this program is, search for its name or close it.",
  },
  {
    id: 'trackers:Google Chrome',
    level: 'info',
    app: 'Google Chrome',
    title: 'Google Chrome talked to 1 tracker',
    message: 'Ad and usage trackers: Google Analytics.',
    advice: 'An ad blocker reduces this.',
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
    { name: 'OneDrive', category: 'Cloud storage', sent: 1048576, received: 1048576, share: 0.5 },
    { name: 'Spotify', category: 'Music', sent: 0, received: 2097152, share: 0.5 },
  ],
  alerts: [
    {
      id: 'unknown-upload:xyz',
      level: 'warning',
      app: 'xyz',
      title: 'xyz sending data',
      message: 'xyz has already sent 15 MB.',
      first_seen: '2026-10-12 14:30:00',
      last_seen: '2026-10-12 15:00:00',
    },
  ],
}

/** Fake fetch that answers based on the URL (snapshot or history). */
export function routedFetch(routes) {
  return (url) => {
    const match = Object.keys(routes).find((prefix) => url.startsWith(prefix))
    return match ? jsonResponse(routes[match]) : jsonResponse({ detail: 'not found' }, 404)
  }
}

export function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  })
}
