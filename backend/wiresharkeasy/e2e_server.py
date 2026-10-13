"""Servidor para os testes e2e: o app de verdade (API, alertas, historico, notificador e
interface compilada), mas com as fontes de dados trocadas por um cenario controlado.

Nada aqui toca a rede do PC, o Npcap, a base de IPs real, o historico real ou as
notificacoes do Windows. Rotas /__e2e/* (so neste servidor) trocam o cenario.

Uso: python e2e_server.py  (porta 8799; o coletor de verdade fica na 8765)
"""

import tempfile
from datetime import datetime, timedelta
from pathlib import Path

import uvicorn
from fastapi import FastAPI

from .api import create_app
from .collector import RawConnection
from .history import HistoryStore
from .ipdb import IpOwner
from .notifier import AlertNotifier
from .sniffer import Flow

E2E_PORT = 8799


class Scenario:
    """Estado que as fontes falsas leem. Recriado a cada /__e2e/reset."""

    def __init__(self, spec, data_dir):
        self.connections = [
            RawConnection(
                c.get("pid", 1),
                c["process"],
                c["ip"],
                c.get("port", 443),
                c.get("status", "ESTABLISHED"),
                c.get("exe"),
            )
            for c in spec.get("connections", [])
        ]
        self.owners = {
            (key.split(":")[0], int(key.split(":")[1])): name for key, name in spec.get("owners", {}).items()
        }
        self.pending = {}
        self.add_traffic(spec.get("traffic", []))
        self.sites = spec.get("sites", {})
        self.hosts = spec.get("hosts", {})
        self.ip_owners = {ip: IpOwner(*owner) for ip, owner in spec.get("ip_owners", {}).items()}
        self.capture_status = spec.get("capture", "ready")
        self.ip_database = spec.get("ip_database", "ready")
        self.notifications = []
        self.notifications_fail = spec.get("notifications") == "unavailable"
        self.history = HistoryStore(Path(data_dir) / f"history-{id(self)}.sqlite3")
        self._seed_history(spec.get("history", []))

    def add_traffic(self, items):
        for t in items:
            flow = Flow(t.get("proto", "tcp"), t["local_port"], t["ip"], t.get("port", 443))
            sent, received = self.pending.get(flow, (0, 0))
            self.pending[flow] = (sent + t.get("sent", 0), received + t.get("received", 0))

    def _seed_history(self, rows):
        real_clock = self.history._clock
        now = datetime.now()
        for row in rows:
            when = now - timedelta(days=row.get("days_ago", 0), hours=row.get("hours_ago", 0))
            self.history._clock = lambda when=when: when
            self.history.record_usage({(row["app"], row.get("category", "Outro")): (row["sent"], row["received"])})
        self.history._clock = real_clock

    # --- fontes falsas no formato que create_app espera ---

    def read(self):
        return list(self.connections)

    def read_owners(self):
        return dict(self.owners)

    def show_notification(self, title, message):
        if self.notifications_fail:
            raise OSError("PowerShell indisponível (cenário de teste)")
        self.notifications.append({"title": title, "message": message})


class _Capture:
    def __init__(self, scenario):
        self._s = scenario
        self.ledger = self
        self.detail = None if scenario.capture_status == "ready" else "O Npcap não está instalado."

    @property
    def status(self):
        return self._s.capture_status

    def drain(self):
        pending, self._s.pending = self._s.pending, {}
        return pending

    def site_for(self, ip):
        return self._s.sites.get(ip)


class _IpDb:
    def __init__(self, scenario):
        self._s = scenario

    @property
    def status(self):
        return self._s.ip_database

    def lookup(self, ip):
        return self._s.ip_owners.get(ip)


class _Resolver:
    def __init__(self, scenario):
        self._s = scenario

    def get(self, ip):
        return self._s.hosts.get(ip)


class E2EServer:
    """App ASGI que encaminha para o app do cenario atual; /__e2e/* controla o cenario."""

    def __init__(self, data_dir=None):
        self._data_dir = data_dir or tempfile.mkdtemp(prefix="wiresharkeasy-e2e-")
        self.scenario = None
        self.app = None
        self.control = self._build_control()
        self.reset({})

    def reset(self, spec):
        if self.scenario:
            self.scenario.history.close()
        scenario = Scenario(spec, self._data_dir)
        self.scenario = scenario
        self.app = create_app(
            read=scenario.read,
            resolver=_Resolver(scenario),
            ipdb=_IpDb(scenario),
            capture=_Capture(scenario),
            read_owners=scenario.read_owners,
            history=scenario.history,
            notifier=AlertNotifier(show=scenario.show_notification, background=False),
            background=False,  # o teste decide quando ler: cada /api/snapshot faz uma leitura
        )

    def _build_control(self):
        control = FastAPI()

        @control.post("/__e2e/reset")
        def reset(spec: dict):
            self.reset(spec)
            return {"ok": True}

        @control.post("/__e2e/traffic")
        def traffic(items: list[dict]):
            self.scenario.add_traffic(items)
            return {"ok": True}

        @control.get("/__e2e/notifications")
        def notifications():
            return self.scenario.notifications

        return control

    async def __call__(self, scope, receive, send):
        if scope["type"] == "lifespan" or scope.get("path", "").startswith("/__e2e/"):
            await self.control(scope, receive, send)
        else:
            await self.app(scope, receive, send)


def main():
    uvicorn.run(E2EServer(), host="127.0.0.1", port=E2E_PORT, log_level="warning")


if __name__ == "__main__":
    main()
