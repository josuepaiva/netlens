from fastapi.testclient import TestClient

from wiresharkeasy.api import create_app
from wiresharkeasy.collector import RawConnection
from wiresharkeasy.ipdb import IpOwner


class StaticResolver:
    def get(self, ip):
        return "gru14s01-in-f14.1e100.net" if ip == "142.250.79.46" else None


class FakeIpDb:
    def __init__(self, status="ready", owners=None):
        self.status = status
        self.owners = owners or {}

    def lookup(self, ip):
        return self.owners.get(ip)


def client_with(read, ipdb=None):
    return TestClient(create_app(read=read, resolver=StaticResolver(), ipdb=ipdb or FakeIpDb()))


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
    assert client.get("/api/health").json() == {"status": "ok", "ip_database": "missing"}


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
    assert client_with(lambda: []).get("/api/health").json() == {"status": "ok", "ip_database": "ready"}
