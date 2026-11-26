"""Local history (SQLite) of data volume per program, per hour, and of the alerts seen."""

import sqlite3
import threading
from datetime import datetime, timedelta

from .alerts import LEVELS
from .ipdb import DATA_DIR

DEFAULT_PATH = DATA_DIR / "history.sqlite3"
KEEP_DAYS = 90

_SCHEMA = """
CREATE TABLE IF NOT EXISTS usage (
    hour TEXT NOT NULL,          -- local time, 'YYYY-MM-DD HH'
    app TEXT NOT NULL,
    category TEXT NOT NULL,
    sent INTEGER NOT NULL DEFAULT 0,
    received INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (hour, app)
);
CREATE TABLE IF NOT EXISTS alerts (
    id TEXT PRIMARY KEY,
    level TEXT NOT NULL,
    app TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    first_seen TEXT NOT NULL,   -- 'YYYY-MM-DD HH:MM:SS' local
    last_seen TEXT NOT NULL
);
"""


_OLD_LEVELS = {"atencao": "warning", "perigo": "danger"}
_OLD_CATEGORIES = {
    "Navegador": "Browser",
    "Música": "Music",
    "Conversa": "Chat",
    "Jogos": "Games",
    "Armazenamento na nuvem": "Cloud storage",
    "Programação": "Development",
    "Assistente": "Assistant",
    "Sistema": "System",
    "Antivírus": "Antivirus",
    "Placa de vídeo": "Graphics card",
    "Periféricos": "Peripherals",
    "Outro": "Other",
}


class HistoryStore:
    def __init__(self, path=DEFAULT_PATH, clock=datetime.now):
        if str(path) != ":memory:":
            path.parent.mkdir(parents=True, exist_ok=True)
        self._db = sqlite3.connect(str(path), check_same_thread=False)
        self._db.executescript(_SCHEMA)
        self._migrate_portuguese_values()
        self._lock = threading.Lock()
        self._clock = clock
        self.prune()

    def _migrate_portuguese_values(self):
        """Histories recorded before the English translation used Portuguese levels and categories."""
        with self._db:
            for old, new in _OLD_LEVELS.items():
                self._db.execute("UPDATE alerts SET level = ? WHERE level = ?", (new, old))
            for old, new in _OLD_CATEGORIES.items():
                self._db.execute("UPDATE OR IGNORE usage SET category = ? WHERE category = ?", (new, old))

    def close(self):
        with self._lock:
            self._db.close()

    def record_usage(self, app_deltas):
        """app_deltas: {(name, category): (sent, received)} since the last write."""
        rows = [
            (self._clock().strftime("%Y-%m-%d %H"), name, category, sent, received)
            for (name, category), (sent, received) in app_deltas.items()
            if sent or received
        ]
        if not rows:
            return
        with self._lock, self._db:
            self._db.executemany(
                """INSERT INTO usage (hour, app, category, sent, received) VALUES (?, ?, ?, ?, ?)
                   ON CONFLICT (hour, app) DO UPDATE SET
                     sent = sent + excluded.sent, received = received + excluded.received""",
                rows,
            )

    def record_alerts(self, alerts):
        """Stores each alert once; updates when it was last seen and raises the level if it got worse."""
        if not alerts:
            return
        now = self._clock().strftime("%Y-%m-%d %H:%M:%S")
        with self._lock, self._db:
            for alert in alerts:
                row = self._db.execute("SELECT level FROM alerts WHERE id = ?", (alert["id"],)).fetchone()
                if row is None:
                    self._db.execute(
                        "INSERT INTO alerts VALUES (?, ?, ?, ?, ?, ?, ?)",
                        (alert["id"], alert["level"], alert["app"], alert["title"], alert["message"], now, now),
                    )
                elif LEVELS[alert["level"]] >= LEVELS[row[0]]:
                    self._db.execute(
                        "UPDATE alerts SET level = ?, title = ?, message = ?, last_seen = ? WHERE id = ?",
                        (alert["level"], alert["title"], alert["message"], now, alert["id"]),
                    )
                else:
                    self._db.execute("UPDATE alerts SET last_seen = ? WHERE id = ?", (now, alert["id"]))

    def prune(self, keep_days=KEEP_DAYS):
        limit = self._clock() - timedelta(days=keep_days)
        with self._lock, self._db:
            self._db.execute("DELETE FROM usage WHERE hour < ?", (limit.strftime("%Y-%m-%d %H"),))
            self._db.execute("DELETE FROM alerts WHERE last_seen < ?", (limit.strftime("%Y-%m-%d %H:%M:%S"),))

    def today_totals(self):
        """Bytes sent and received today (since local midnight)."""
        today = self._clock().strftime("%Y-%m-%d")
        with self._lock:
            sent, received = self._db.execute(
                "SELECT COALESCE(SUM(sent), 0), COALESCE(SUM(received), 0) FROM usage WHERE hour >= ?",
                (f"{today} 00",),
            ).fetchone()
        return {"sent": sent, "received": received}

    def summary(self, days=7):
        """Summary of the last `days` days (1 = today only, per hour)."""
        now = self._clock()
        start = (now - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
        start_hour = start.strftime("%Y-%m-%d %H")
        with self._lock:
            by_app = self._db.execute(
                """SELECT app, category, SUM(sent), SUM(received) FROM usage WHERE hour >= ?
                   GROUP BY app, category ORDER BY SUM(sent) + SUM(received) DESC, app""",
                (start_hour,),
            ).fetchall()
            if days == 1:
                series = self._db.execute(
                    """SELECT substr(hour, 12, 2), SUM(sent), SUM(received) FROM usage WHERE hour >= ?
                       GROUP BY hour""",
                    (start_hour,),
                ).fetchall()
            else:
                series = self._db.execute(
                    """SELECT substr(hour, 1, 10), SUM(sent), SUM(received) FROM usage WHERE hour >= ?
                       GROUP BY substr(hour, 1, 10)""",
                    (start_hour,),
                ).fetchall()
            alerts = self._db.execute(
                """SELECT id, level, app, title, message, first_seen, last_seen FROM alerts
                   WHERE last_seen >= ? ORDER BY last_seen DESC""",
                (start.strftime("%Y-%m-%d %H:%M:%S"),),
            ).fetchall()

        # Fill the gaps with zero so the chart does not skip hours/days without usage
        totals = {key: (sent, received) for key, sent, received in series}
        if days == 1:
            keys = [f"{h:02d}" for h in range(now.hour + 1)]
        else:
            keys = [(start + timedelta(days=i)).strftime("%Y-%m-%d") for i in range(days)]
        points = [{"key": key, "sent": totals.get(key, (0, 0))[0], "received": totals.get(key, (0, 0))[1]} for key in keys]

        total_sent = sum(row[2] for row in by_app)
        total_received = sum(row[3] for row in by_app)
        grand_total = total_sent + total_received
        return {
            "days": days,
            "unit": "hour" if days == 1 else "day",
            "start": start.strftime("%Y-%m-%d"),
            "totals": {"sent": total_sent, "received": total_received},
            "series": points,
            "apps": [
                {
                    "name": name,
                    "category": category,
                    "sent": sent,
                    "received": received,
                    "share": (sent + received) / grand_total if grand_total else 0,
                }
                for name, category, sent, received in by_app
            ],
            "alerts": [
                dict(zip(("id", "level", "app", "title", "message", "first_seen", "last_seen"), row))
                for row in alerts
            ],
        }
