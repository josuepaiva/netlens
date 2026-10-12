"""API local que a interface React consulta."""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

from .collector import build_snapshot, read_connections
from .ipdb import BackgroundIpDb
from .resolver import HostResolver

FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


def create_app(read=read_connections, resolver=None, ipdb=None):
    app = FastAPI(title="WiresharkEasy")
    resolver = resolver or HostResolver()
    ipdb = ipdb or BackgroundIpDb()

    @app.get("/api/snapshot")
    def snapshot(include_this_pc: bool = False):
        try:
            connections = read()
        except Exception as exc:  # psutil.AccessDenied e afins
            raise HTTPException(
                status_code=503,
                detail=f"Não foi possível ler as conexões de rede: {exc}",
            ) from exc
        result = build_snapshot(
            connections, resolver.get, ipdb.lookup, include_this_pc=include_this_pc
        )
        result["ip_database"] = ipdb.status
        return result

    @app.get("/api/health")
    def health():
        return {"status": "ok", "ip_database": ipdb.status}

    if FRONTEND_DIST.is_dir():
        app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")

    return app


app = create_app()
