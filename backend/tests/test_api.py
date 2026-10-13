import time

import pytest
from fastapi.testclient import TestClient

from wiresharkeasy.api import create_app
from wiresharkeasy.collector import RawConnection
from wiresharkeasy.history import HistoryStore
from wiresharkeasy.ipdb import IpOwner
from wiresharkeasy.sniffer import Flow


class StaticResolver:
    def get(self, ip):
        return "gru14s01-in-f14.1e100.net" if ip == "142.250.79.46" else None


class FakeIpDb:
    def __init__(self, status="ready", owners=None):
        self.status = status
        self.owners = owners or {}

    def lookup(self, ip):
        return self.owners.get(ip)


class FakeCapture:
    def __init__(self, status="ready", detail=None, deltas=None, sites=None):
        self.status = status
        self.detail = detail
        self.ledger = self
        self._deltas = deltas or {}
        self._sites = sites or {}

    def drain(self):
        deltas, self._deltas = self._deltas, {}
        return deltas

    def site_for(self, ip):
        return self._sites.get(ip)


class RecordingNotifier:
    """Nunca mostra notificacoes de verdade durante os testes."""

    def __init__(self):
        self.status = "ready"
        self.detail = None
        self.seen = []

    def notify(self, alerts):
        self.seen.append([a["id"] for a in alerts])
        return []


def client_with(read, ipdb=None, capture=None, owners=None, history=None, notifier=None):
    return TestClient(
        create_app(
            read=read,
            resolver=StaticResolver(),
            ipdb=ipdb or FakeIpDb(),
            capture=capture or FakeCapture(),
            read_owners=lambda: owners or {},
            history=history or HistoryStore(":memory:"),
            notifier=notifier or RecordingNotifier(),
            background=False,
        )
    )


def test_snapshot_happy_path():
    client = client_with(
        lambda: [
            RawConnection(10, "chrome.exe", "142.250.79.46", 443, "ESTABLISHED"),
            RawConnection(1, "node.exe", "127.0.0.1", 5173, "ESTABLISHED"),
        ]
    )

    body = client.get("/api/snapshot").json()
    assert [a["name"] for a in body["apps"]] == ["Google Chrome"]
    assert body["apps"][0]["destinations"][0]["company"] == "Google"
    assert body["ip_database"] == "ready"

    with_pc = client.get("/api/snapshot?include_this_pc=true").json()
    assert {a["name"] for a in with_pc["apps"]} == {"Google Chrome", "Node.js"}


def test_snapshot_uses_ip_database():
    ipdb = FakeIpDb(owners={"104.16.1.1": IpOwner(13335, "US", "CLOUDFLARENET")})
    client = client_with(
        lambda: [RawConnection(10, "claude.exe", "104.16.1.1", 443, "ESTABLISHED")], ipdb
    )

    dest = client.get("/api/snapshot").json()["apps"][0]["destinations"][0]
    assert dest["company"] == "Cloudflare (rede de entrega de conteúdo)"
    assert dest["country"] == "US"


def test_snapshot_reports_missing_ip_database():
    client = client_with(
        lambda: [RawConnection(10, "claude.exe", "104.16.1.1", 443, "ESTABLISHED")],
        FakeIpDb(status="missing"),
    )

    body = client.get("/api/snapshot").json()
    assert body["ip_database"] == "missing"
    assert body["apps"][0]["destinations"][0]["company"] is None
    assert client.get("/api/health").json()["ip_database"] == "missing"


def test_snapshot_includes_captured_traffic():
    capture = FakeCapture(
        deltas={Flow("tcp", 50000, "104.16.1.1", 443): (100, 2000)},
        sites={"104.16.1.1": "claude.ai"},
    )
    client = client_with(
        lambda: [RawConnection(10, "claude.exe", "104.16.1.1", 443, "ESTABLISHED")],
        capture=capture,
        owners={("tcp", 50000): "claude.exe"},
    )

    body = client.get("/api/snapshot").json()
    app = body["apps"][0]
    assert (app["name"], app["sent"], app["received"]) == ("Claude", 100, 2000)
    assert app["destinations"][0]["site"] == "claude.ai"
    assert body["traffic_capture"] == {"status": "ready", "detail": None}

    # Os totais continuam na proxima leitura, mesmo sem trafego novo
    assert client.get("/api/snapshot").json()["apps"][0]["received"] == 2000


def test_app_stays_listed_after_its_connection_closes():
    connections = [RawConnection(10, "powershell.exe", "104.16.1.1", 443, "ESTABLISHED")]
    capture = FakeCapture(deltas={Flow("tcp", 50000, "104.16.1.1", 443): (1000, 50_000_000)})
    client = client_with(lambda: list(connections), capture=capture, owners={("tcp", 50000): "powershell.exe"})

    assert client.get("/api/snapshot").json()["apps"][0]["received"] == 50_000_000
    connections.clear()  # o download terminou

    app = client.get("/api/snapshot").json()["apps"][0]
    assert (app["name"], app["received"], app["received_rate"], app["connections"]) == (
        "powershell",
        50_000_000,
        0,
        0,
    )


def test_snapshot_works_when_capture_is_unavailable():
    capture = FakeCapture(status="unavailable", detail="O Npcap não está instalado.")
    client = client_with(
        lambda: [RawConnection(10, "chrome.exe", "142.250.79.46", 443, "ESTABLISHED")], capture=capture
    )

    body = client.get("/api/snapshot").json()
    assert body["traffic_capture"] == {"status": "unavailable", "detail": "O Npcap não está instalado."}
    assert body["apps"][0]["name"] == "Google Chrome"
    assert body["apps"][0]["received"] == 0


def test_snapshot_includes_alerts():
    capture = FakeCapture(deltas={Flow("tcp", 50000, "5.9.1.1", 443): (150 * 1024 * 1024, 1000)})
    client = client_with(
        lambda: [
            RawConnection(
                10, "xyz.exe", "5.9.1.1", 443, "ESTABLISHED", r"C:\Users\ana\AppData\Local\Temp\xyz.exe"
            )
        ],
        capture=capture,
        owners={("tcp", 50000): "xyz.exe"},
    )

    body = client.get("/api/snapshot").json()
    assert [a["id"] for a in body["alerts"]] == [
        "envio-desconhecido:xyz",
        "pasta-suspeita:xyz",
        "servidor-desconhecido:xyz",
    ]
    assert body["apps"][0]["alert_level"] == "perigo"


def test_suspicious_folder_alert_survives_the_program_closing():
    exe = r"C:\Users\ana\AppData\Local\Temp\xyz.exe"
    connections = [RawConnection(10, "xyz.exe", "5.9.1.1", 443, "ESTABLISHED", exe)]
    capture = FakeCapture(deltas={Flow("tcp", 50000, "5.9.1.1", 443): (20 * 1024 * 1024, 0)})
    client = client_with(lambda: list(connections), capture=capture, owners={("tcp", 50000): "xyz.exe"})

    client.get("/api/snapshot")
    connections.clear()  # o programa enviou e fechou

    body = client.get("/api/snapshot").json()
    assert body["apps"][0]["path"] == exe
    assert "pasta-suspeita:xyz" in [a["id"] for a in body["alerts"]]
    assert body["apps"][0]["alert_level"] == "perigo"


def test_traffic_and_alerts_are_saved_to_history():
    capture = FakeCapture(deltas={Flow("tcp", 50000, "5.9.1.1", 443): (150 * 1024 * 1024, 1000)})
    client = client_with(
        lambda: [RawConnection(10, "xyz.exe", "5.9.1.1", 443, "ESTABLISHED")],
        capture=capture,
        owners={("tcp", 50000): "xyz.exe"},
    )
    client.get("/api/snapshot")

    history = client.get("/api/history?days=1").json()
    assert history["apps"][0]["name"] == "xyz"
    assert history["totals"] == {"sent": 150 * 1024 * 1024, "received": 1000}
    assert [a["id"] for a in history["alerts"]] == ["envio-desconhecido:xyz", "servidor-desconhecido:xyz"]


def test_alerts_are_handed_to_the_windows_notifier():
    notifier = RecordingNotifier()
    capture = FakeCapture(deltas={Flow("tcp", 50000, "5.9.1.1", 443): (150 * 1024 * 1024, 0)})
    client = client_with(
        lambda: [RawConnection(10, "xyz.exe", "5.9.1.1", 443, "ESTABLISHED")],
        capture=capture,
        owners={("tcp", 50000): "xyz.exe"},
        notifier=notifier,
    )

    body = client.get("/api/snapshot").json()

    assert notifier.seen == [["envio-desconhecido:xyz", "servidor-desconhecido:xyz"]]
    assert body["windows_notifications"] == {"status": "ready", "detail": None}


def test_snapshot_reports_broken_windows_notifications():
    notifier = RecordingNotifier()
    notifier.status, notifier.detail = "unavailable", "sem PowerShell"
    body = client_with(lambda: [], notifier=notifier).get("/api/snapshot").json()
    assert body["windows_notifications"] == {"status": "unavailable", "detail": "sem PowerShell"}


def test_snapshot_has_live_timeline_and_today_totals(monkeypatch):
    monkeypatch.setattr("wiresharkeasy.api.TIMELINE_POINTS", 3)
    capture = FakeCapture(deltas={Flow("tcp", 50000, "1.1.1.1", 443): (100, 2000)})
    client = client_with(lambda: [], capture=capture, owners={("tcp", 50000): "chrome.exe"})

    first = client.get("/api/snapshot").json()
    assert len(first["timeline"]) == 1
    assert set(first["timeline"][0]) == {"time", "sent_rate", "received_rate"}
    assert first["today"] == {"sent": 100, "received": 2000}

    for _ in range(4):
        body = client.get("/api/snapshot").json()
    assert len(body["timeline"]) == 3  # so os pontos mais recentes
    assert body["timeline"][-1]["received_rate"] == 0  # sem trafego novo


def test_timeline_stays_empty_without_capture():
    capture = FakeCapture(status="unavailable", detail="sem Npcap")
    body = client_with(lambda: [], capture=capture).get("/api/snapshot").json()
    assert body["timeline"] == []
    assert body["today"] == {"sent": 0, "received": 0}


@pytest.mark.parametrize("days", ["0", "91", "uma-semana"])
def test_history_rejects_invalid_periods(days):
    assert client_with(lambda: []).get(f"/api/history?days={days}").status_code == 422


def test_background_loop_records_without_any_request(monkeypatch):
    monkeypatch.setattr("wiresharkeasy.api.TICK_SECONDS", 0.01)
    capture = FakeCapture(deltas={Flow("tcp", 50000, "1.1.1.1", 443): (10, 20)})
    history = HistoryStore(":memory:")
    app = create_app(
        read=lambda: [],
        resolver=StaticResolver(),
        ipdb=FakeIpDb(),
        capture=capture,
        read_owners=lambda: {("tcp", 50000): "chrome.exe"},
        history=history,
        notifier=RecordingNotifier(),
    )
    with TestClient(app):  # o "with" liga o laco de fundo
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline and not history.summary(1)["apps"]:
            time.sleep(0.01)
    assert history.summary(1)["totals"] == {"sent": 10, "received": 20}


def test_background_loop_survives_a_failing_read(monkeypatch):
    monkeypatch.setattr("wiresharkeasy.api.TICK_SECONDS", 0.01)
    calls = []

    def flaky():
        calls.append(1)
        if len(calls) < 3:
            raise PermissionError("acesso negado")
        return []

    app = create_app(
        read=flaky,
        resolver=StaticResolver(),
        ipdb=FakeIpDb(),
        capture=FakeCapture(),
        read_owners=lambda: {},
        history=HistoryStore(":memory:"),
        notifier=RecordingNotifier(),
    )
    with TestClient(app):
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline and len(calls) < 4:
            time.sleep(0.01)
    assert len(calls) >= 4


def test_snapshot_without_problems_has_empty_alerts():
    body = client_with(
        lambda: [RawConnection(10, "chrome.exe", "142.250.79.46", 443, "ESTABLISHED")]
    ).get("/api/snapshot").json()
    assert body["alerts"] == []
    assert body["apps"][0]["alert_level"] is None


def test_snapshot_returns_503_when_reading_fails():
    def broken():
        raise PermissionError("acesso negado")

    response = client_with(broken).get("/api/snapshot")
    assert response.status_code == 503
    assert "acesso negado" in response.json()["detail"]


def test_snapshot_rejects_invalid_query():
    response = client_with(lambda: []).get("/api/snapshot?include_this_pc=talvez")
    assert response.status_code == 422


def test_health():
    assert client_with(lambda: []).get("/api/health").json() == {
        "status": "ok",
        "ip_database": "ready",
        "traffic_capture": "ready",
    }
