"""API local que a interface React consulta."""

import threading
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles

from .alerts import apply_alerts
from .collector import build_snapshot, read_connections, read_port_owners
from .history import HistoryStore
from .ipdb import BackgroundIpDb
from .notifier import AlertNotifier
from .resolver import HostResolver
from .sniffer import CaptureService, TrafficLedger
from .usage import UsageTracker

FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
TICK_SECONDS = 2


def create_app(
    read=read_connections,
    resolver=None,
    ipdb=None,
    capture=None,
    read_owners=read_port_owners,
    usage=None,
    history=None,
    notifier=None,
    background=True,
):
    resolver = resolver or HostResolver()
    ipdb = ipdb or BackgroundIpDb()
    capture = capture or CaptureService(TrafficLedger()).start()
    usage = usage or UsageTracker()
    history = history or HistoryStore()
    notifier = notifier or AlertNotifier()
    lock = threading.Lock()  # o UsageTracker nao e seguro para duas leituras ao mesmo tempo
    known_paths = {}
    stop = threading.Event()

    def snapshot(connections, include_this_pc):
        result = build_snapshot(
            connections,
            resolver.get,
            ipdb.lookup,
            include_this_pc=include_this_pc,
            usage=usage if capture.status == "ready" else None,
            site_for=capture.ledger.site_for,
            known_paths=known_paths,
        )
        return apply_alerts(result)

    def tick(include_this_pc=False):
        """Le a rede, contabiliza o trafego, grava o historico e devolve o resumo."""
        connections = read()
        owners = read_owners() if capture.status == "ready" else {}
        with lock:
            if capture.status == "ready":
                history.record_usage(usage.update(capture.ledger.drain(), owners))
            result = snapshot(connections, include_this_pc=False)
            history.record_alerts(result["alerts"])
            notifier.notify(result["alerts"])
            if include_this_pc:
                result = snapshot(connections, include_this_pc=True)
        return result

    def run_in_background():
        # Sem isso, nada seria contado nem gravado com a pagina fechada
        while not stop.wait(TICK_SECONDS):
            try:
                tick()
            except Exception:
                pass  # uma leitura que falhou nao pode derrubar o coletor

    @asynccontextmanager
    async def lifespan(_app):
        thread = threading.Thread(target=run_in_background, daemon=True) if background else None
        if thread:
            thread.start()
        yield
        stop.set()
        if thread:
            thread.join(timeout=TICK_SECONDS + 1)

    app = FastAPI(title="WiresharkEasy", lifespan=lifespan)

    @app.get("/api/snapshot")
    def get_snapshot(include_this_pc: bool = False):
        try:
            result = tick(include_this_pc)
        except Exception as exc:  # psutil.AccessDenied e afins
            raise HTTPException(
                status_code=503,
                detail=f"Não foi possível ler as conexões de rede: {exc}",
            ) from exc
        result["ip_database"] = ipdb.status
        result["traffic_capture"] = {"status": capture.status, "detail": capture.detail}
        result["windows_notifications"] = {"status": notifier.status, "detail": notifier.detail}
        return result

    @app.get("/api/history")
    def get_history(days: int = Query(7, ge=1, le=90)):
        return history.summary(days)

    @app.get("/api/health")
    def health():
        return {"status": "ok", "ip_database": ipdb.status, "traffic_capture": capture.status}

    if FRONTEND_DIST.is_dir():
        app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")

    return app
