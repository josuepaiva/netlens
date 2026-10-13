import pytest

from wiresharkeasy.alerts import MB, apply_alerts, human_bytes


def dest(company="Google", sent=0, received=0, tracker=None, network="internet", site=None):
    return {
        "ip": "1.1.1.1",
        "port": 443,
        "company": company,
        "site": site,
        "host": None,
        "tracker": tracker,
        "network": network,
        "sent": sent,
        "received": received,
    }


def app(name="Google Chrome", category="Navegador", sent=0, received=0, sent_rate=0, path=None, destinations=None):
    return {
        "name": name,
        "category": category,
        "path": path,
        "sent": sent,
        "received": received,
        "sent_rate": sent_rate,
        "received_rate": 0,
        "destinations": destinations if destinations is not None else [dest(sent=sent, received=received)],
    }


def alerts_for(*apps):
    return apply_alerts({"apps": list(apps)})


def test_quiet_known_app_has_no_alerts():
    snap = alerts_for(app(sent=5 * MB, received=50 * MB))
    assert snap["alerts"] == []
    assert snap["apps"][0]["alert_level"] is None


# --- pasta suspeita ---


def test_program_running_from_downloads_is_flagged():
    snap = alerts_for(app("instalador", "Outro", path=r"C:\Users\ana\Downloads\instalador.exe"))
    [alert] = snap["alerts"]
    assert alert["id"] == "pasta-suspeita:instalador"
    assert alert["level"] == "atencao"
    assert "pasta Downloads" in alert["title"]
    assert r"C:\Users\ana\Downloads\instalador.exe" in alert["advice"]


def test_program_in_temp_sending_data_is_danger():
    snap = alerts_for(
        app("x", "Outro", sent=2 * MB, path=r"C:\Users\ana\AppData\Local\Temp\x.exe", destinations=[dest(sent=2 * MB)])
    )
    alert = next(a for a in snap["alerts"] if a["id"] == "pasta-suspeita:x")
    assert alert["level"] == "perigo"
    assert "já enviou 2 MB" in alert["message"]
    assert snap["apps"][0]["alert_level"] == "perigo"


def test_program_files_is_not_suspicious():
    snap = alerts_for(app(path=r"C:\Program Files\Google\Chrome\Application\chrome.exe"))
    assert snap["alerts"] == []


# --- programa desconhecido enviando ---


@pytest.mark.parametrize(
    ("sent", "rate", "level"),
    [(9 * MB, 0, None), (10 * MB, 0, "atencao"), (0, 1 * MB, "atencao"), (100 * MB, 0, "perigo")],
)
def test_unknown_app_upload_levels(sent, rate, level):
    snap = alerts_for(app("xyz", "Outro", sent=sent, sent_rate=rate, destinations=[dest(sent=sent)]))
    found = [a for a in snap["alerts"] if a["id"] == "envio-desconhecido:xyz"]
    assert [a["level"] for a in found] == ([level] if level else [])


def test_unknown_upload_message_is_plain_portuguese():
    snap = alerts_for(
        app(
            "xyz",
            "Outro",
            sent=150 * MB,
            sent_rate=2 * MB,
            destinations=[dest("Hetzner (hospedagem de servidores)", sent=150 * MB), dest(None, site="evil.example")],
        )
    )
    alert = next(a for a in snap["alerts"] if a["id"] == "envio-desconhecido:xyz")
    assert alert["message"] == (
        "xyz já enviou 150 MB para a internet e está enviando 2 MB/s agora, "
        "para Hetzner (hospedagem de servidores), evil.example."
    )


def test_known_app_and_ended_bucket_are_not_unknown_uploads():
    snap = alerts_for(
        app("Spotify", "Música", sent=50 * MB, received=500 * MB),
        app("Programas já encerrados", "Outro", sent=50 * MB, received=500 * MB),
    )
    assert not [a for a in snap["alerts"] if a["id"].startswith("envio-desconhecido")]


# --- servidor nao identificado ---


def test_upload_to_unidentified_servers():
    snap = alerts_for(
        app(destinations=[dest(None, sent=3 * MB), dest(None, sent=0), dest("Google", sent=50 * MB)], sent=53 * MB, received=100 * MB)
    )
    [alert] = snap["alerts"]
    assert alert["id"] == "servidor-desconhecido:Google Chrome"
    assert alert["message"].startswith("3 MB foram")


def test_small_upload_or_local_network_is_ignored():
    snap = alerts_for(
        app(destinations=[dest(None, sent=MB - 1), dest(None, sent=50 * MB, network="local")], received=999 * MB)
    )
    assert snap["alerts"] == []


# --- programa conhecido enviando muito ---


def test_known_heavy_upload_is_info():
    snap = alerts_for(app("OneDrive", "Armazenamento na nuvem", sent=300 * MB, received=10 * MB))
    [alert] = snap["alerts"]
    assert (alert["id"], alert["level"]) == ("envio-grande:OneDrive", "info")


def test_known_app_receiving_more_than_sending_is_fine():
    assert alerts_for(app(sent=300 * MB, received=900 * MB))["alerts"] == []


# --- rastreadores ---


def test_trackers_are_listed_once_each():
    snap = alerts_for(
        app(
            destinations=[
                dest(tracker="Google Analytics"),
                dest(tracker="Meta Pixel"),
                dest(tracker="Google Analytics"),
                dest(),
            ]
        )
    )
    [alert] = snap["alerts"]
    assert alert["title"] == "Google Chrome conversou com 2 rastreadores"
    assert alert["message"] == "Rastreadores de anúncios e de uso: Google Analytics, Meta Pixel."
    assert alert["level"] == "info"


# --- ordem ---


def test_alerts_sorted_by_severity():
    snap = alerts_for(
        app(destinations=[dest(tracker="Hotjar")]),
        app("xyz", "Outro", sent=200 * MB, destinations=[dest(sent=200 * MB)]),
    )
    assert [a["level"] for a in snap["alerts"]] == ["perigo", "info"]


@pytest.mark.parametrize(
    ("value", "text"),
    [(0, "0 B"), (512, "512 B"), (1536, "1,5 KB"), (5 * MB, "5 MB"), (150 * MB, "150 MB"), (3 * 1024**4, "3 TB")],
)
def test_human_bytes(value, text):
    assert human_bytes(value) == text
