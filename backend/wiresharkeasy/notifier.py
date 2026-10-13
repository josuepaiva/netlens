"""Notificacoes nativas do Windows enviadas pelo proprio coletor (funcionam com o navegador fechado).

Usa a API de notificacoes do Windows pelo PowerShell, sem dependencias. O texto do alerta
traz o nome do programa - que um malware controla -, entao ele NUNCA entra no comando:
vai escapado como XML pela entrada padrao de um script fixo.
"""

import logging
import subprocess
import threading
import time
from collections import deque
from xml.sax.saxutils import escape, quoteattr

from .alerts import LEVELS

APP_URL = "http://127.0.0.1:8765/"
# AppUserModelID do Windows PowerShell, ja registrado em todo Windows 10/11
POWERSHELL_APP_ID = r"{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe"

_SCRIPT = f"""
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
$xml = [Console]::In.ReadToEnd()
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
$doc = New-Object Windows.Data.Xml.Dom.XmlDocument
$doc.LoadXml($xml)
$toast = [Windows.UI.Notifications.ToastNotification]::new($doc)
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{POWERSHELL_APP_ID}').Show($toast)
"""

log = logging.getLogger(__name__)


def toast_xml(title, message, url=APP_URL):
    """XML da notificacao; clicar nela abre o app no navegador."""
    return (
        f"<toast launch={quoteattr(url)} activationType=\"protocol\">"
        "<visual><binding template=\"ToastGeneric\">"
        f"<text>{escape(title)}</text>"
        f"<text>{escape(message)}</text>"
        "<text placement=\"attribution\">WiresharkEasy</text>"
        "</binding></visual></toast>"
    )


def show_windows_toast(title, message, run=subprocess.run):
    result = run(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", _SCRIPT],
        input=toast_xml(title, message),
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=20,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    if result.returncode != 0:
        raise OSError(result.stderr.strip() or f"PowerShell saiu com código {result.returncode}")


class AlertNotifier:
    """Decide quais alertas viram notificacao e as mostra em segundo plano."""

    def __init__(
        self,
        show=show_windows_toast,
        min_level="atencao",
        max_per_minute=5,
        clock=time.monotonic,
        background=True,
    ):
        self.status = "ready"
        self.detail = None
        self._show = show
        self._min = LEVELS[min_level]
        self._max_per_minute = max_per_minute
        self._clock = clock
        self._background = background
        self._notified = {}
        self._sent_at = deque()
        self._lock = threading.Lock()

    def notify(self, alerts):
        """Escolhe os alertas novos (ou que pioraram) e dispara as notificacoes; devolve os escolhidos."""
        with self._lock:
            now = self._clock()
            while self._sent_at and now - self._sent_at[0] >= 60:
                self._sent_at.popleft()
            chosen = []
            for alert in alerts:
                level = LEVELS[alert["level"]]
                previous = self._notified.get(alert["id"])
                if level < self._min or (previous is not None and level <= LEVELS[previous]):
                    continue
                if len(self._sent_at) >= self._max_per_minute:
                    break  # o resto fica para a proxima leitura, sem perder nada
                self._notified[alert["id"]] = alert["level"]
                self._sent_at.append(now)
                chosen.append(alert)
        if chosen:
            if self._background:
                threading.Thread(target=self._deliver, args=(chosen,), daemon=True).start()
            else:
                self._deliver(chosen)
        return chosen

    def _deliver(self, alerts):
        for alert in alerts:
            try:
                self._show(alert["title"], alert["message"])
                self.status, self.detail = "ready", None
            except Exception as exc:
                self.status = "unavailable"
                self.detail = f"Não foi possível mostrar a notificação do Windows: {exc}"
                log.warning(self.detail)
