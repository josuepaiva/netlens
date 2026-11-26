"""Simple rules that turn the network summary into plain-English warnings.

Each alert has a stable id (rule + program), so the UI can remember which ones the
user has already seen, and a level: "info" < "warning" < "danger".
"""

from .usage import ENDED_APP

MB = 1024 * 1024
LEVELS = {"info": 0, "warning": 1, "danger": 2}

UNKNOWN_UPLOAD_WARN = 10 * MB
UNKNOWN_UPLOAD_DANGER = 100 * MB
UNKNOWN_UPLOAD_RATE = 1 * MB  # per second
UNIDENTIFIED_UPLOAD = 1 * MB
KNOWN_HEAVY_UPLOAD = 200 * MB
SUSPICIOUS_FOLDER_UPLOAD = 1 * MB

# Folders where installed programs don't normally live, but viruses often do
SUSPICIOUS_FOLDERS = [
    ("\\appdata\\local\\temp\\", "temporary files"),
    ("\\windows\\temp\\", "Windows temporary files"),
    ("\\downloads\\", "Downloads"),
    ("\\$recycle.bin\\", "Recycle Bin"),
    ("\\users\\public\\", "Windows Public"),
]


def apply_alerts(snapshot):
    """Adds snapshot["alerts"] and each program's alert level."""
    alerts = []
    for app in snapshot["apps"]:
        app_alerts = [alert for rule in RULES if (alert := rule(app))]
        app["alert_level"] = max((a["level"] for a in app_alerts), key=LEVELS.get, default=None)
        alerts.extend(app_alerts)
    alerts.sort(key=lambda a: (-LEVELS[a["level"]], a["app"].lower(), a["id"]))
    snapshot["alerts"] = alerts
    return snapshot


def _alert(rule, app, level, title, message, advice):
    return {
        "id": f"{rule}:{app['name']}",
        "level": level,
        "app": app["name"],
        "title": title,
        "message": message,
        "advice": advice,
    }


def suspicious_folder(app):
    path = (app.get("path") or "").lower()
    folder = next((label for fragment, label in SUSPICIOUS_FOLDERS if fragment in path), None)
    if not folder:
        return None
    sending = app["sent"] >= SUSPICIOUS_FOLDER_UPLOAD
    return _alert(
        "suspicious-folder",
        app,
        "danger" if sending else "warning",
        f"{app['name']} is running from the {folder} folder",
        (
            "Installed programs normally live in \"Program Files\". "
            f"This one runs from the {folder} folder and is using the internet"
            + (f" (it has already sent {human_bytes(app['sent'])})" if sending else "")
            + ". It is a common place for viruses to hide."
        ),
        f"If you don't recognize this program, close it and run an antivirus scan. "
        f"File: {app['path']}",
    )


def unknown_upload(app):
    if app["category"] != "Other" or app["name"] == ENDED_APP[0]:
        return None
    sent, rate = app["sent"], app["sent_rate"]
    if sent >= UNKNOWN_UPLOAD_DANGER:
        level = "danger"
    elif sent >= UNKNOWN_UPLOAD_WARN or rate >= UNKNOWN_UPLOAD_RATE:
        level = "warning"
    else:
        return None
    sending_now = f" and is sending {human_bytes(rate)}/s right now" if rate >= UNKNOWN_UPLOAD_RATE else ""
    return _alert(
        "unknown-upload",
        app,
        level,
        f"Unknown program sending data: {app['name']}",
        f"{app['name']} has already sent {human_bytes(sent)} to the internet{sending_now}, "
        f"to {_who(app)}.",
        "If you don't know what this program is, search for its name or close it. "
        "Backup programs, online games and video calls also send a lot of data.",
    )


def unidentified_upload(app):
    sent = sum(
        d["sent"] for d in app["destinations"] if d["network"] == "internet" and d["company"] is None
    )
    if sent < UNIDENTIFIED_UPLOAD:
        return None
    return _alert(
        "unidentified-server",
        app,
        "warning",
        f"{app['name']} sent data to unidentified servers",
        f"{human_bytes(sent)} went to servers with no known name or company.",
        "Open the program in the list to see the addresses. If the uploads continue and you don't "
        "recognize the program, close it and run your antivirus.",
    )


def known_heavy_upload(app):
    if app["category"] == "Other" or app["sent"] < KNOWN_HEAVY_UPLOAD or app["sent"] <= app["received"]:
        return None
    return _alert(
        "heavy-upload",
        app,
        "info",
        f"{app['name']} sent a lot of data",
        f"{human_bytes(app['sent'])} sent so far, more than received.",
        "This is normal for backups, cloud storage and video calls. If that's not the case, "
        "it's worth checking the program's settings.",
    )


def trackers(app):
    labels = sorted({d["tracker"] for d in app["destinations"] if d.get("tracker")})
    if not labels:
        return None
    count = f"{len(labels)} tracker" + ("s" if len(labels) > 1 else "")
    return _alert(
        "trackers",
        app,
        "info",
        f"{app['name']} talked to {count}",
        f"Ad and usage trackers: {', '.join(labels)}.",
        "They record what you do to show ads and measure audiences. "
        "An ad blocker in your browser (such as uBlock Origin) reduces this.",
    )


RULES = [suspicious_folder, unknown_upload, unidentified_upload, known_heavy_upload, trackers]


def _who(app):
    companies = []
    for d in app["destinations"]:
        name = d["company"] or d.get("site") or d.get("host") or "unidentified servers"
        if name not in companies:
            companies.append(name)
    if not companies:
        return "unknown destinations"
    if len(companies) > 3:
        return f"{', '.join(companies[:3])} and {len(companies) - 3} more"
    return ", ".join(companies)


def human_bytes(value):
    """1536 -> '1.5 KB' (same format as the UI's formatBytes)."""
    units = ["B", "KB", "MB", "GB", "TB"]
    unit = 0
    while value >= 1024 and unit < len(units) - 1:
        value /= 1024
        unit += 1
    text = f"{value:.0f}" if unit == 0 or value >= 100 else f"{value:.1f}".rstrip("0").rstrip(".")
    return f"{text} {units[unit]}"
