"""API local que a interface React consulta."""

import threading
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

from .alerts import apply_alerts
from .collector import build_snapshot, read_connections, read_port_owners
from .ipdb import BackgroundIpDb
from .resolver import HostResolver
from .sniffer import CaptureService, TrafficLedger
from .usage import UsageTracker

FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


def create_app(
    read=read_connections,
    resolver=None,
    ipdb=None,
    capture=None,
    read_owners=read_port_owners,
    usage=None,
):
    app = FastAPI(title="WiresharkEasy")
    resolver = resolver or HostResolver()
    ipdb = ipdb or BackgroundIpDb()
    capture = capture or CaptureService(TrafficLedger()).start()
    usage = usage or UsageTracker()
    lock = threading.Lock()  # o UsageTracker nao e seguro para duas requisicoes ao mesmo tempo
    known_paths = {}

    @app.get("/api/snapshot")
    def snapshot(include_this_pc: bool = False):
        try:
            connections = read()
            owners = read_owners() if capture.status == "ready" else {}
        except Exception as exc:  # psutil.AccessDenied e afins
            raise HTTPException(
                status_code=503,
                detail=f"Não foi possível ler as conexões de rede: {exc}",
            ) from exc
        with lock:
            if capture.status == "ready":
                usage.update(capture.ledger.drain(), owners)
            result = build_snapshot(
                connections,
                resolver.get,
                ipdb.lookup,
                include_this_pc=include_this_pc,
                usage=usage if capture.status == "ready" else None,
                site_for=capture.ledger.site_for,
                known_paths=known_paths,
            )
        apply_alerts(result)
        result["ip_database"] = ipdb.status
        result["traffic_capture"] = {"status": capture.status, "detail": capture.detail}
        return result

    @app.get("/api/health")
    def health():
        return {"status": "ok", "ip_database": ipdb.status, "traffic_capture": capture.status}

    if FRONTEND_DIST.is_dir():
        app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")

    return app
