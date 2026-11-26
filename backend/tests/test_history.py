from datetime import datetime, timedelta

import pytest

from netlens.history import HistoryStore

MB = 1024 * 1024


class Clock:
    def __init__(self, when):
        self.now = when

    def __call__(self):
        return self.now


@pytest.fixture
def clock():
    return Clock(datetime(2026, 10, 12, 14, 30))


@pytest.fixture
def store(clock):
    db = HistoryStore(":memory:", clock)
    yield db
    db.close()


def test_usage_is_summed_per_hour_and_app(store, clock):
    store.record_usage({("OneDrive", "Cloud storage"): (80 * MB, 1 * MB)})
    store.record_usage({("OneDrive", "Cloud storage"): (10 * MB, 0), ("Spotify", "Music"): (0, 9 * MB)})
    clock.now += timedelta(hours=1)
    store.record_usage({("Spotify", "Music"): (0, 1 * MB)})

    summary = store.summary(days=1)

    assert summary["unit"] == "hour"
    assert summary["totals"] == {"sent": 90 * MB, "received": 11 * MB}
    assert [(a["name"], a["sent"], a["received"]) for a in summary["apps"]] == [
        ("OneDrive", 90 * MB, 1 * MB),
        ("Spotify", 0, 10 * MB),
    ]
    assert summary["apps"][0]["share"] == pytest.approx(91 / 101)
    by_hour = {p["key"]: p for p in summary["series"]}
    assert by_hour["14"] == {"key": "14", "sent": 90 * MB, "received": 10 * MB}
    assert by_hour["15"]["received"] == 1 * MB


def test_today_series_has_every_hour_until_now(store):
    store.record_usage({("Chrome", "Browser"): (1, 1)})
    keys = [p["key"] for p in store.summary(days=1)["series"]]
    assert keys == [f"{h:02d}" for h in range(15)]  # 00..14, no future hours


def test_week_series_by_day_with_gaps_filled(store, clock):
    clock.now -= timedelta(days=3)
    store.record_usage({("Chrome", "Browser"): (1 * MB, 5 * MB)})
    clock.now += timedelta(days=3)
    store.record_usage({("Chrome", "Browser"): (0, 2 * MB)})

    summary = store.summary(days=7)

    assert summary["unit"] == "day"
    assert summary["start"] == "2026-10-06"
    assert [p["key"] for p in summary["series"]] == [f"2026-10-{d:02d}" for d in range(6, 13)]
    received = {p["key"]: p["received"] for p in summary["series"]}
    assert received["2026-10-09"] == 5 * MB
    assert received["2026-10-12"] == 2 * MB
    assert received["2026-10-10"] == 0


def test_old_usage_is_outside_the_period(store, clock):
    clock.now -= timedelta(days=8)
    store.record_usage({("Chrome", "Browser"): (1, 1)})
    clock.now += timedelta(days=8)
    assert store.summary(days=7)["apps"] == []
    assert store.summary(days=30)["apps"][0]["name"] == "Chrome"


def test_today_totals_ignore_yesterday(store, clock):
    assert store.today_totals() == {"sent": 0, "received": 0}
    clock.now -= timedelta(days=1)
    store.record_usage({("Chrome", "Browser"): (999, 999)})
    clock.now += timedelta(days=1)
    store.record_usage({("Chrome", "Browser"): (5, 7)})
    store.record_usage({("Spotify", "Music"): (0, 3)})
    assert store.today_totals() == {"sent": 5, "received": 10}


def test_zero_deltas_are_not_written(store):
    store.record_usage({("Chrome", "Browser"): (0, 0)})
    store.record_usage({})
    assert store.summary(days=1)["apps"] == []


def test_empty_history(store):
    summary = store.summary(days=7)
    assert summary["totals"] == {"sent": 0, "received": 0}
    assert summary["apps"] == []
    assert summary["alerts"] == []
    assert all(p["sent"] == p["received"] == 0 for p in summary["series"])


def alert(level="warning", alert_id="unknown-upload:xyz", title="xyz sending"):
    return {"id": alert_id, "level": level, "app": "xyz", "title": title, "message": "m", "advice": "a"}


def test_alert_is_logged_once_and_keeps_its_worst_level(store, clock):
    store.record_alerts([alert("warning")])
    clock.now += timedelta(minutes=5)
    store.record_alerts([alert("danger", title="xyz sending a lot")])
    clock.now += timedelta(minutes=5)
    store.record_alerts([alert("warning")])

    [logged] = store.summary(days=1)["alerts"]
    assert logged["level"] == "danger"
    assert logged["title"] == "xyz sending a lot"
    assert logged["first_seen"] == "2026-10-12 14:30:00"
    assert logged["last_seen"] == "2026-10-12 14:40:00"


def test_alerts_newest_first(store, clock):
    store.record_alerts([alert(alert_id="a")])
    clock.now += timedelta(minutes=1)
    store.record_alerts([alert(alert_id="b")])
    assert [a["id"] for a in store.summary(days=1)["alerts"]] == ["b", "a"]


def test_prune_drops_data_older_than_the_limit(store, clock):
    store.record_usage({("Chrome", "Browser"): (1, 1)})
    store.record_alerts([alert()])
    clock.now += timedelta(days=91)
    store.prune()
    clock.now -= timedelta(days=91)
    assert store.summary(days=1)["apps"] == []
    assert store.summary(days=1)["alerts"] == []


def test_history_survives_reopening_the_file(tmp_path, clock):
    path = tmp_path / "data" / "history.sqlite3"
    first = HistoryStore(path, clock)
    first.record_usage({("Chrome", "Browser"): (5, 7)})
    first.close()

    second = HistoryStore(path, clock)
    assert second.summary(days=1)["totals"] == {"sent": 5, "received": 7}
    second.close()


def test_portuguese_values_from_older_versions_are_migrated(tmp_path, clock):
    path = tmp_path / "history.sqlite3"
    old = HistoryStore(path, clock)
    with old._db:
        old._db.execute("INSERT INTO usage VALUES ('2026-10-12 14', 'Spotify', 'Música', 1, 2)")
        old._db.execute(
            "INSERT INTO alerts VALUES ('x', 'perigo', 'xyz', 't', 'm', '2026-10-12 14:00:00', '2026-10-12 14:00:00')"
        )
    old.close()

    store = HistoryStore(path, clock)
    store.record_alerts([{"id": "x", "level": "warning", "app": "xyz", "title": "t", "message": "m"}])
    summary = store.summary(days=1)
    assert summary["apps"][0]["category"] == "Music"
    assert summary["alerts"][0]["level"] == "danger"
    store.close()
