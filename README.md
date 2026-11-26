# NetLens

Shows, in plain language, which programs on your PC are using the internet and
who they are talking to. Windows only.

It works in two layers:

- **Connections** – reads the Windows connection table (via `psutil`). No
  driver or administrator rights needed.
- **Data volume and site names** – uses [Npcap](https://npcap.com) (the same
  driver Wireshark uses) to count the bytes of each connection and read the two
  names that travel in plain text: the DNS answer and the SNI at the start of an
  HTTPS connection. Packet contents are never stored. Without Npcap the app
  keeps working, just without this part. If Npcap was installed with the
  "restrict to administrators" option, the collector must run as administrator.

Your data never leaves your PC: the collector only listens on `127.0.0.1`.

### About the numbers

- Bytes are what went over the network, including headers and retransmissions –
  a 47.7 MB download shows up as ~50 MB, the way your ISP would count it.
- On the "Overview" page, totals count from when the collector started; the
  "History" page keeps everything the collector saw while it was running.
- Traffic from a port that closed before the next reading (every 3 s) goes to
  "Programs that have exited".
- If the PC's DNS is encrypted (e.g. Avast's "Real Site"), site names come only
  from the SNI; QUIC (HTTP/3) connections only get the company name.

### Alerts

Simple rules, each one explaining what happened and what to do
(`backend/netlens/alerts.py`):

| Rule | Level |
|---|---|
| Program running from Downloads, Temp, the Recycle Bin or the Public folder and using the internet | Warning; Danger if it sent ≥ 1 MB |
| Unknown program sending ≥ 10 MB or ≥ 1 MB/s | Warning; Danger from 100 MB |
| Any program sending ≥ 1 MB to unidentified servers | Warning |
| Known program sending ≥ 200 MB and more than it receives (e.g. backup) | Info |
| Talking to known trackers/ad networks | Info |

The "Got it" button hides an alert in this browser; it comes back if it gets
more serious.

Warning and Danger alerts also become **Windows notifications**, sent by the
collector itself – they arrive even with the browser closed, and clicking one
opens the app. Each alert notifies once (again if it gets worse), at most 5 per
minute. They show up under the name "Windows PowerShell", which is what displays
them; Windows "Do not disturb" mode may hold them in the Notification Center.

This is a monitor, not an antivirus: malware that injects itself into a
legitimate program shows up under that program's name, and rootkits can hide
connections from Windows itself.

## Structure

How the collector works inside (data sources, the 2 s cycle, alerts, history,
privacy): [backend/README.md](backend/README.md).

- `backend/` – Python collector (FastAPI + psutil), port 8765
  - `collector.py` reads the connections and groups them by program
  - `friendly.py` turns executables, server names and ports into plain English
  - `resolver.py` finds the server name (reverse DNS) in the background
  - `ipdb.py` local IP → network owner company and registration country database
  - `sniffer.py` capture via Npcap: bytes per connection and site names (DNS/SNI)
  - `usage.py` sums bytes per program and computes speed
  - `alerts.py` alert rules
  - `history.py` SQLite history (hourly usage and alerts seen)
  - `autostart.py` turns starting with Windows on/off
  - `notifier.py` native Windows notifications for alerts
- `backend/start_collector.pyw` – windowless launcher used at login
- `frontend/` – React UI (Vite)

## Running

```bash
# backend (once)
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt

# frontend (once)
cd frontend
npm install
npm run build
```

Download the company and country database (~9 MB, [iptoasn.com](https://iptoasn.com),
public domain). It lives in `backend/data/`, outside git; run it again now and
then to update it:

```bash
cd backend
.venv\Scripts\python -m netlens.ipdb
```

Without it the app works, but many servers show up as "unidentified".

Then just the collector (it also serves the built UI):

```bash
cd backend
.venv\Scripts\python -m netlens
```

Open http://127.0.0.1:8765.

### Start with Windows

For history and alerts to work all the time, the collector can start on its own
at login, with no window (`pythonw.exe`). It is registered in your user's
startup key (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`), no
administrator needed:

```bash
cd backend
.venv\Scripts\python -m netlens.autostart install
```

`status` shows whether it is enabled and `uninstall` undoes it. Without a window,
logs go to `backend/data/collector.log` (up to 3 MB). If the project folder
moves, run `install` again.

To develop the UI with hot reload, keep the collector running and use
`npm run dev` in `frontend/` (http://localhost:5180, proxying `/api`).

## Tests

```bash
cd backend && .venv\Scripts\python -m pytest
cd frontend && npm test
```

### E2E (Playwright)

```bash
cd frontend
npx playwright install chromium   # once
npm run test:e2e
```

The e2e tests use the real app (API, alerts, history, notifier and the built UI)
served by `backend/e2e_server.py` on port **8799**, with the data sources
swapped for controlled scenarios (`frontend/e2e/scenarios.js`):

- nothing touches the PC's network, Npcap, the real IP database or external services;
- each test's history lives in a temporary database;
- Windows notifications are only recorded, never shown.

`playwright.config.js` refuses to run against port 8765 (the collector that
starts with Windows), so it never touches your real history. The `mobile`
project runs the tests tagged `@mobile` on a Pixel 7.

## Roadmap

1. ✅ Program → who it is connected to (psutil + reverse DNS)
2. ✅ Company and country for any IP (local IP→ASN database), even without
   reverse DNS. The country is where the **network is registered**, not the
   server's physical location (a Google server in São Paulo shows up as
   "United States").
3. ✅ Data volume per program and real site names (Npcap: DNS/SNI)
4. ✅ Classification and alerts ("tracker", "unknown program sending a lot")
5. ✅ History: volume per program, per hour, and an alert log, in
   `backend/data/history.sqlite3` (on the PC only, 90 days). The collector
   writes every 2 s in the background, even with the page closed.

## License

[MIT](LICENSE) © 2026 Josué Paiva
