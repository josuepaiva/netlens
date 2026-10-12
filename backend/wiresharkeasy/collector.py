"""Le as conexoes de rede abertas e agrupa por programa."""

from dataclasses import dataclass
from datetime import datetime, timezone

import psutil

from .friendly import company_for_host, friendly_app, network_kind, service_for_port
from .ipdb import pretty_org


@dataclass(frozen=True)
class RawConnection:
    pid: int
    process_name: str | None
    remote_ip: str
    remote_port: int
    status: str


# Conexoes ja encerradas que o Windows so mantem na tabela por alguns segundos.
CLOSED_STATUSES = {"TIME_WAIT", "CLOSE"}


def read_connections(ps=psutil):
    """Conexoes ativas com destino remoto, ja com o nome do processo dono."""
    names = {}
    result = []
    for conn in ps.net_connections(kind="inet"):
        if not conn.raddr or conn.status in CLOSED_STATUSES:
            continue
        pid = conn.pid or 0
        if pid not in names:
            names[pid] = _process_name(ps, pid)
        result.append(
            RawConnection(
                pid=pid,
                process_name=names[pid],
                remote_ip=conn.raddr.ip,
                remote_port=conn.raddr.port,
                status=conn.status,
            )
        )
    return result


def _process_name(ps, pid):
    if pid == 0:
        return None
    try:
        return ps.Process(pid).name()
    except (ps.NoSuchProcess, ps.AccessDenied, ps.ZombieProcess):
        return None


def _no_owner(ip):
    return None


def build_snapshot(connections, resolve_host, lookup_owner=_no_owner, include_this_pc=False, now=None):
    """Transforma conexoes cruas no resumo que a interface mostra."""
    apps = {}
    for conn in connections:
        kind = network_kind(conn.remote_ip)
        if kind == "este_pc" and not include_this_pc:
            continue

        name, category = friendly_app(conn.process_name)
        app = apps.setdefault(
            name,
            {
                "name": name,
                "category": category,
                "process": conn.process_name,
                "pids": set(),
                "destinations": {},
            },
        )
        app["pids"].add(conn.pid)

        key = (conn.remote_ip, conn.remote_port)
        dest = app["destinations"].get(key)
        if dest is None:
            internet = kind == "internet"
            host = resolve_host(conn.remote_ip) if internet else None
            owner = lookup_owner(conn.remote_ip) if internet else None
            dest = {
                "ip": conn.remote_ip,
                "port": conn.remote_port,
                "host": host,
                "company": _describe_owner(kind, host, owner),
                "country": owner.country if owner else None,
                "network_owner": owner.org if owner else None,
                "service": service_for_port(conn.remote_port),
                "network": kind,
                "connections": 0,
            }
            app["destinations"][key] = dest
        dest["connections"] += 1

    result = []
    for app in apps.values():
        destinations = sorted(
            app["destinations"].values(),
            key=lambda d: (-d["connections"], d["company"] or "~", d["ip"]),
        )
        result.append(
            {
                "name": app["name"],
                "category": app["category"],
                "process": app["process"],
                "pids": sorted(app["pids"]),
                "connections": sum(d["connections"] for d in destinations),
                "unknown_destinations": sum(
                    1 for d in destinations if d["network"] == "internet" and d["company"] is None
                ),
                "countries": _countries_by_weight(destinations),
                "destinations": destinations,
            }
        )
    result.sort(key=lambda a: (-a["connections"], a["name"].lower()))

    return {
        "generated_at": (now or datetime.now(timezone.utc)).isoformat(),
        "totals": {
            "apps": len(result),
            "connections": sum(a["connections"] for a in result),
        },
        "apps": result,
    }


def _describe_owner(kind, host, owner):
    if kind == "local":
        return "Sua rede local (roteador, outros aparelhos da casa)"
    if kind == "este_pc":
        return "Este computador"
    company = company_for_host(host)
    if company or owner is None:
        return company
    return company_for_host(owner.org) or pretty_org(owner.org)


def _countries_by_weight(destinations):
    """Paises dos destinos, do que tem mais conexoes para o que tem menos."""
    weight = {}
    for d in destinations:
        if d["country"]:
            weight[d["country"]] = weight.get(d["country"], 0) + d["connections"]
    return sorted(weight, key=lambda c: (-weight[c], c))
