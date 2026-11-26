import pytest

from netlens.alerts import MB, apply_alerts, human_bytes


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


def app(name="Google Chrome", category="Browser", sent=0, received=0, sent_rate=0, path=None, destinations=None):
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


# --- suspicious folder ---


def test_program_running_from_downloads_is_flagged():
    snap = alerts_for(app("installer", "Other", path=r"C:\Users\ana\Downloads\installer.exe"))
    [alert] = snap["alerts"]
    assert alert["id"] == "suspicious-folder:installer"
    assert alert["level"] == "warning"
    assert "Downloads folder" in alert["title"]
    assert r"C:\Users\ana\Downloads\installer.exe" in alert["advice"]


def test_program_in_temp_sending_data_is_danger():
    snap = alerts_for(
        app("x", "Other", sent=2 * MB, path=r"C:\Users\ana\AppData\Local\Temp\x.exe", destinations=[dest(sent=2 * MB)])
    )
    alert = next(a for a in snap["alerts"] if a["id"] == "suspicious-folder:x")
    assert alert["level"] == "danger"
    assert "already sent 2 MB" in alert["message"]
    assert snap["apps"][0]["alert_level"] == "danger"


def test_program_files_is_not_suspicious():
    snap = alerts_for(app(path=r"C:\Program Files\Google\Chrome\Application\chrome.exe"))
    assert snap["alerts"] == []


# --- unknown program uploading ---


@pytest.mark.parametrize(
    ("sent", "rate", "level"),
    [(9 * MB, 0, None), (10 * MB, 0, "warning"), (0, 1 * MB, "warning"), (100 * MB, 0, "danger")],
)
def test_unknown_app_upload_levels(sent, rate, level):
    snap = alerts_for(app("xyz", "Other", sent=sent, sent_rate=rate, destinations=[dest(sent=sent)]))
    found = [a for a in snap["alerts"] if a["id"] == "unknown-upload:xyz"]
    assert [a["level"] for a in found] == ([level] if level else [])


def test_unknown_upload_message_is_plain_english():
    snap = alerts_for(
        app(
            "xyz",
            "Other",
            sent=150 * MB,
            sent_rate=2 * MB,
            destinations=[dest("Hetzner (server hosting)", sent=150 * MB), dest(None, site="evil.example")],
        )
    )
    alert = next(a for a in snap["alerts"] if a["id"] == "unknown-upload:xyz")
    assert alert["message"] == (
        "xyz has already sent 150 MB to the internet and is sending 2 MB/s right now, "
        "to Hetzner (server hosting), evil.example."
    )


def test_known_app_and_ended_bucket_are_not_unknown_uploads():
    snap = alerts_for(
        app("Spotify", "Music", sent=50 * MB, received=500 * MB),
        app("Programs that have exited", "Other", sent=50 * MB, received=500 * MB),
    )
    assert not [a for a in snap["alerts"] if a["id"].startswith("unknown-upload")]


# --- unidentified server ---


def test_upload_to_unidentified_servers():
    snap = alerts_for(
        app(destinations=[dest(None, sent=3 * MB), dest(None, sent=0), dest("Google", sent=50 * MB)], sent=53 * MB, received=100 * MB)
    )
    [alert] = snap["alerts"]
    assert alert["id"] == "unidentified-server:Google Chrome"
    assert alert["message"].startswith("3 MB went")


def test_small_upload_or_local_network_is_ignored():
    snap = alerts_for(
        app(destinations=[dest(None, sent=MB - 1), dest(None, sent=50 * MB, network="local")], received=999 * MB)
    )
    assert snap["alerts"] == []


# --- known program uploading a lot ---


def test_known_heavy_upload_is_info():
    snap = alerts_for(app("OneDrive", "Cloud storage", sent=300 * MB, received=10 * MB))
    [alert] = snap["alerts"]
    assert (alert["id"], alert["level"]) == ("heavy-upload:OneDrive", "info")


def test_known_app_receiving_more_than_sending_is_fine():
    assert alerts_for(app(sent=300 * MB, received=900 * MB))["alerts"] == []


# --- trackers ---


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
    assert alert["title"] == "Google Chrome talked to 2 trackers"
    assert alert["message"] == "Ad and usage trackers: Google Analytics, Meta Pixel."
    assert alert["level"] == "info"


# --- ordering ---


def test_alerts_sorted_by_severity():
    snap = alerts_for(
        app(destinations=[dest(tracker="Hotjar")]),
        app("xyz", "Other", sent=200 * MB, destinations=[dest(sent=200 * MB)]),
    )
    assert [a["level"] for a in snap["alerts"]] == ["danger", "info"]


@pytest.mark.parametrize(
    ("value", "text"),
    [(0, "0 B"), (512, "512 B"), (1536, "1.5 KB"), (5 * MB, "5 MB"), (150 * MB, "150 MB"), (3 * 1024**4, "3 TB")],
)
def test_human_bytes(value, text):
    assert human_bytes(value) == text
