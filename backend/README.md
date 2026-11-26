# How the collector works

The collector is the Python program that runs hidden on Windows. It watches the
PC's network, turns what it sees into information a non-technical person can
understand ("Chrome downloaded 300 MB from Google"), warns when something looks
odd and keeps a history. The UI (the page at `http://127.0.0.1:8765`) only
**shows** what the collector has already prepared.

This document explains how it works at a high level. To install and run it, see
the [main README](../README.md).

## Overview

```mermaid
flowchart LR
    subgraph Windows
        T[Windows<br/>connection table]
        N[Network adapters<br/>via Npcap]
    end

    subgraph Collector
        C[collector<br/>who talks to whom]
        S[sniffer<br/>bytes and site names]
        U[usage<br/>totals per program]
        I[ipdb + resolver<br/>who owns each IP]
        A[alerts<br/>behavior rules]
        H[(history<br/>SQLite)]
        W[notifier<br/>Windows notifications]
        API[Local API<br/>127.0.0.1:8765]
    end

    T --> C
    N --> S --> U
    C --> U
    I --> C
    U --> A --> W
    A --> H
    U --> H
    C --> API
    U --> API
    A --> API
    H --> API
    API --> UI[UI in the browser]
```

The collector combines **two sources** that complement each other:

| Source | What it answers | Needs |
|---|---|---|
| **Windows connection table** (via `psutil`) | *Which program* is connected *to which address* | nothing |
| **Packet capture** (via Npcap, the Wireshark driver) | *How many bytes* went through and *what the site name is* | Npcap installed |

Without Npcap the app keeps working: it shows the programs and who they talk
to, it just doesn't measure data volume.

## The 2-second cycle

Everything happens in a loop that runs every **2 seconds**, in the background,
even with no page open (`api.py`, the `tick` function):

1. **Reads the open connections** and which program each one belongs to.
2. **Collects the bytes captured** since the last round and assigns each one to
   the program that owns the connection.
3. **Builds the summary**: groups by program, identifies the company and country
   of each destination, sums the traffic and computes speed.
4. **Applies the alert rules** to that summary.
5. **Records** in the history what each program exchanged and the alerts seen.
6. **Notifies** Windows of new or worsened alerts.

When the page requests `/api/snapshot`, the collector runs that same round on
the spot and returns the result, plus the speed over the last ~5 minutes for the
live chart.

## The pieces

### 1. Who talks to whom: `collector.py`

Asks Windows for the list of open connections (the same thing `netstat -b`
shows) and finds the name and path of each one's executable. Connections that
have already closed (`TIME_WAIT`) are ignored: Windows only keeps them for a few
seconds and they no longer have an owner.

It also builds a **local port → program** map, including UDP ports. That map
is what makes it possible to know whose bytes the capture sees.

### 2. Bytes and site names: `sniffer.py`

One thread per network adapter reads packets through Npcap. For each packet,
the collector reads **only the headers** (IP, TCP/UDP) and notes: which
connection it is, whether the packet left or arrived at the PC, and its size.

Besides sizes, it uses the only two places where the **site name** travels in
plain text:

- **DNS answer** – when a program asks "what is the IP of `www.youtube.com`?",
  the answer links the IP to the name.
- **TLS SNI** – at the start of every HTTPS connection the browser says in
  plain text which site it wants to talk to.

Packet **contents** are never stored or read; the rest of HTTPS is encrypted
anyway.

Decisions that matter:

- **Reads the Npcap library directly**, not through scapy: reading through
  scapy, the collector lost ~55% of packets on fast downloads. Reading directly,
  none.
- **Only the first 2048 bytes** of each packet are copied – the real size comes
  from the IP header, and 2048 bytes are enough for the SNI.
- **8 MB buffer per adapter** in kernel memory. More than that didn't improve
  anything and would increase Windows non-paged memory usage.

### 3. Bytes → program: `usage.py`

The capture reports "local connection 50000 ↔ 142.250.79.46:443 received 1.2 MB".
`usage` looks up the port → program map and adds those bytes to the right
program, and also per destination. With the time between two rounds, it
computes the speed.

If the port has already closed before the next round (very short connections),
there is no way to know the owner anymore: those bytes go to **"Programs that
have exited"**.

Totals are kept after the connection closes – a program that downloaded 50 MB
and finished keeps showing its 50 MB.

### 4. Who owns each IP: `ipdb.py`, `resolver.py`, `friendly.py`

An IP alone means nothing to a non-technical person. The collector tries, in
this order:

1. **Site name** seen by the capture (DNS/SNI) – e.g. `mail.google.com`.
2. **Reverse DNS** – asks DNS for the server name (e.g. `…1e100.net`). Done in
   the background and cached, so nothing blocks.
3. **Local IP → company database** (`backend/data/ip2asn-combined.tsv.gz`, from
   iptoasn.com): says which network the IP belongs to and its registration
   country, even with no name at all. It stays on the PC – no IP is sent out.

`friendly.py` turns everything into plain English: `chrome.exe` → "Google
Chrome", `1e100.net` → "Google", `AMAZON-02` → "Amazon (AWS)", port 443 →
"Secure connection (HTTPS)". It also flags destinations that are known
**trackers**.

> The country is where the **network is registered**, not where the server
> physically is – a Google server in São Paulo shows up as "United States".

### 5. Alerts: `alerts.py`

Simple rules applied to each round's summary. Each alert says what happened and
what to do, and has a level:

| Rule | Level |
|---|---|
| Program running from Downloads, Temp, the Recycle Bin or the Public folder and using the internet | Warning; Danger if it sent ≥ 1 MB |
| Unknown program sending ≥ 10 MB, or ≥ 1 MB/s right now | Warning; Danger from 100 MB |
| Any program sending ≥ 1 MB to unidentified servers | Warning |
| Known program sending ≥ 200 MB and more than it receives (e.g. backup) | Info |
| Talking to known trackers | Info |

The collector **remembers the path** of every program it has seen, so a
"suspicious folder" alert doesn't disappear when the program finishes sending
and exits.

### 6. Windows notifications: `notifier.py`

Warning and Danger alerts become native Windows notifications, shown through
PowerShell (which is why they appear as "Windows PowerShell"). Each alert
notifies once – again only if it gets worse – with at most 5 per minute.

The alert text contains the **program name**, which malware controls. That's
why it never goes into the command: it is passed XML-escaped through the
standard input of a fixed script, which prevents command injection through a
malicious file name.

### 7. History: `history.py`

A SQLite file at `backend/data/history.sqlite3` stores:

- **usage per program, per hour** (bytes sent and received);
- **every alert seen**, with its worst level and when it was first and last seen.

Data older than **90 days** is deleted automatically. Histories recorded by
older, Portuguese-language versions are migrated to the English levels and
categories when the file is opened.

### 8. The API: `api.py`

Local web server (FastAPI) that only accepts connections from the PC itself
(`127.0.0.1`). It also serves the files of the built UI.

| Route | What it returns |
|---|---|
| `GET /api/snapshot` | Programs, destinations, traffic, alerts, speed over the last few minutes, today's usage and the status of each piece |
| `GET /api/history?days=1\|7\|30` | Summary of the period: hourly/daily series, program ranking and alerts |
| `GET /api/health` | Whether the collector, the capture and the IP database are working |

## Running hidden with Windows

`autostart.py` registers the collector in **your user's** startup key
(`HKCU\…\Run`), no administrator needed. At login, Windows runs
`pythonw.exe start_collector.pyw` – the windowless version of Python. With no
terminal, logs go to `backend/data/collector.log` (up to 3 MB).

## Privacy

- Everything stays on the PC: the API only listens on `127.0.0.1` and no data is
  sent to external services – not even the IPs (the company database is local).
- Packet contents are never stored; only sizes and the site names that already
  travel in plain text.

## Limitations

- It is a **monitor, not an antivirus**: malware that injects itself into a
  legitimate program shows up under that program's name, and rootkits can hide
  connections from Windows itself.
- The bytes counted are what went over the network, including headers and
  retransmissions: a 47.7 MB download shows up as ~50 MB.
- With encrypted DNS (e.g. Avast's "Real Site"), site names come only from the
  SNI; QUIC (HTTP/3) connections only get the company name.
- The history only covers the time the collector was running.

## File map

| File | Role |
|---|---|
| `netlens/api.py` | Wires everything together, runs the 2 s cycle and serves the API |
| `netlens/collector.py` | Windows connections and the per-program summary |
| `netlens/sniffer.py` | Npcap capture: bytes per connection, DNS and SNI |
| `netlens/usage.py` | Sums bytes per program and computes speeds |
| `netlens/ipdb.py` | Local IP → company and country database |
| `netlens/resolver.py` | Reverse DNS in the background |
| `netlens/friendly.py` | Plain-English names and the tracker list |
| `netlens/alerts.py` | Alert rules |
| `netlens/notifier.py` | Windows notifications |
| `netlens/history.py` | SQLite history |
| `netlens/autostart.py` | Turns starting with Windows on/off |
| `netlens/__main__.py` | Entry point (`python -m netlens`) |
| `start_collector.pyw` | Windowless launcher used at login |
| `netlens/e2e_server.py`, `e2e_server.py` | e2e test server, with scenario data instead of the real network |
