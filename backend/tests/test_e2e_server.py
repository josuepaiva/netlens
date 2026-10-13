from fastapi.testclient import TestClient

from wiresharkeasy.e2e_server import E2EServer

MB = 1024 * 1024

SUSPICIOUS = {
    "connections": [
        {"pid": 7, "process": "xyz.exe", "ip": "5.9.1.1", "exe": r"C:\Users\ana\AppData\Local\Temp\xyz.exe"}
    ],
    "owners": {"tcp:50000": "xyz.exe"},
    "traffic": [{"local_port": 50000, "ip": "5.9.1.1", "sent": 150 * MB, "received": 1000}],
    "ip_owners": {"5.9.1.1": [24940, "DE", "HETZNER-AS"]},
}


def client(tmp_path):
    return TestClient(E2EServer(data_dir=tmp_path))


def test_scenario_drives_the_real_api(tmp_path):
    c = client(tmp_path)
    assert c.post("/__e2e/reset", json=SUSPICIOUS).json() == {"ok": True}

    body = c.get("/api/snapshot").json()
    [app] = body["apps"]
    assert (app["name"], app["sent"], app["alert_level"]) == ("xyz", 150 * MB, "perigo")
    assert app["destinations"][0]["company"] == "Hetzner (hospedagem de servidores)"
    assert {a["id"] for a in body["alerts"]} >= {"pasta-suspeita:xyz", "envio-desconhecido:xyz"}

    titles = [n["title"] for n in c.get("/__e2e/notifications").json()]
    assert "xyz está rodando da pasta de arquivos temporários" in titles


def test_reset_starts_from_scratch(tmp_path):
    c = client(tmp_path)
    c.post("/__e2e/reset", json=SUSPICIOUS)
    c.get("/api/snapshot")

    c.post("/__e2e/reset", json={})
    body = c.get("/api/snapshot").json()
    assert body["apps"] == []
    assert body["alerts"] == []
    assert c.get("/__e2e/notifications").json() == []
    assert c.get("/api/history?days=7").json()["apps"] == []


def test_more_traffic_and_seeded_history(tmp_path):
    c = client(tmp_path)
    c.post(
        "/__e2e/reset",
        json={
            "owners": {"tcp:1": "chrome.exe"},
            "history": [{"days_ago": 2, "app": "OneDrive", "category": "Armazenamento na nuvem", "sent": 5, "received": 7}],
        },
    )
    c.post("/__e2e/traffic", json=[{"local_port": 1, "ip": "1.1.1.1", "sent": 10, "received": 20}])
    assert c.get("/api/snapshot").json()["totals"]["received"] == 20

    week = c.get("/api/history?days=7").json()
    assert {a["name"] for a in week["apps"]} == {"OneDrive", "Google Chrome"}


def test_sad_path_switches(tmp_path):
    c = client(tmp_path)
    c.post(
        "/__e2e/reset",
        json={**SUSPICIOUS, "capture": "unavailable", "ip_database": "missing", "notifications": "unavailable"},
    )
    body = c.get("/api/snapshot").json()
    assert body["traffic_capture"]["status"] == "unavailable"
    assert body["ip_database"] == "missing"
    assert body["timeline"] == []

    c.post("/__e2e/reset", json={**SUSPICIOUS, "notifications": "unavailable"})
    body = c.get("/api/snapshot").json()
    assert body["windows_notifications"]["status"] == "unavailable"
