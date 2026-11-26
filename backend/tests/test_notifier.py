import subprocess
import xml.etree.ElementTree as ET

import pytest

from netlens.notifier import AlertNotifier, show_windows_toast, toast_xml


def alert(alert_id="unknown-upload:xyz", level="warning", title="xyz sending", message="already sent 15 MB"):
    return {"id": alert_id, "level": level, "app": "xyz", "title": title, "message": message, "advice": ""}


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def notifier_with(clock=None, show=None, **kwargs):
    shown = []
    notifier = AlertNotifier(
        show=show or (lambda title, message: shown.append((title, message))),
        clock=clock or Clock(),
        background=False,
        **kwargs,
    )
    return notifier, shown


# --- XML and PowerShell ---


def test_toast_xml_is_valid_and_opens_the_app():
    root = ET.fromstring(toast_xml("Perigo: xyz", "Enviou 15 MB"))
    assert root.get("launch") == "http://127.0.0.1:8765/"
    assert root.get("activationType") == "protocol"
    assert [t.text for t in root.iter("text")] == ["Perigo: xyz", "Enviou 15 MB", "NetLens"]


def test_malicious_program_names_stay_plain_text():
    evil = '"><toast/>$(Remove-Item C:\\ -Recurse)\'; & calc.exe <!--'
    root = ET.fromstring(toast_xml(evil, "a & b < c"))
    texts = [t.text for t in root.iter("text")]
    assert texts[:2] == [evil, "a & b < c"]
    assert len(list(root.iter("toast"))) == 1


def test_show_sends_the_text_through_stdin_not_the_command():
    calls = []

    def fake_run(args, **kwargs):
        calls.append((args, kwargs))
        return subprocess.CompletedProcess(args, 0, "", "")

    show_windows_toast("xyz.exe $(calc)", "mensagem", run=fake_run)

    [(args, kwargs)] = calls
    assert args[0] == "powershell.exe"
    assert all("xyz.exe" not in part and "calc" not in part for part in args)
    assert "xyz.exe $(calc)" in kwargs["input"]
    assert kwargs["encoding"] == "utf-8"
    assert kwargs["timeout"] > 0


def test_show_raises_when_powershell_fails():
    def failing_run(args, **kwargs):
        return subprocess.CompletedProcess(args, 1, "", "Acesso negado")

    with pytest.raises(OSError, match="Acesso negado"):
        show_windows_toast("t", "m", run=failing_run)


# --- which alerts notify ---


def test_notifies_warnings_once_and_again_when_worse():
    notifier, shown = notifier_with()

    notifier.notify([alert(), alert("rastreadores:Chrome", level="info")])
    notifier.notify([alert()])
    notifier.notify([alert(level="danger", title="xyz sending a lot")])

    assert shown == [("xyz sending", "already sent 15 MB"), ("xyz sending a lot", "already sent 15 MB")]


def test_info_alerts_never_notify():
    notifier, shown = notifier_with()
    notifier.notify([alert(level="info")])
    assert shown == []


def test_rate_limit_holds_extra_alerts_for_later():
    clock = Clock()
    notifier, shown = notifier_with(clock, max_per_minute=2)
    alerts = [alert(f"a{i}") for i in range(3)]

    assert len(notifier.notify(alerts)) == 2
    assert notifier.notify(alerts) == []  # still within the same minute

    clock.now += 61
    assert [a["id"] for a in notifier.notify(alerts)] == ["a2"]
    assert len(shown) == 3


def test_failure_marks_notifications_unavailable_and_recovers():
    attempts = []

    def flaky(title, message):
        attempts.append(title)
        if len(attempts) == 1:
            raise OSError("no PowerShell")

    notifier, _ = notifier_with(show=flaky)
    notifier.notify([alert("a")])
    assert notifier.status == "unavailable"
    assert "no PowerShell" in notifier.detail

    notifier.notify([alert("b")])
    assert (notifier.status, notifier.detail) == ("ready", None)


def test_background_delivery_does_not_block():
    import threading

    release = threading.Event()
    shown = []

    def slow(title, message):
        release.wait(2)
        shown.append(title)

    notifier = AlertNotifier(show=slow, clock=Clock())
    assert len(notifier.notify([alert()])) == 1  # returned without waiting for PowerShell
    assert shown == []
    release.set()
