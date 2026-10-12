"""Le as conexoes de rede abertas e agrupa por programa."""

from dataclasses import dataclass
from datetime import datetime, timezone
from socket import SOCK_DGRAM

import psutil

from .friendly import company_for_host, friendly_app, network_kind, service_for_port, tracker_for
from .ipdb import pretty_org

TRAFFIC_FIELDS = ("sent", "received", "sent_rate", "received_rate")


@dataclass(frozen=True)
class RawConnection:
    pid: int
    process_name: str | None
    remote_ip: str
    remote_port: int
    status: str
    exe: str | None = None


# Conexoes ja encerradas que o Windows so mantem na tabela por alguns segundos.
CLOSED_STATUSES = {"TIME_WAIT", "CLOSE"}


def read_connections(ps=psutil):
    """Conexoes ativas com destino remoto, ja com o nome do processo dono."""
    names = {}
    exes = {}
    result = []
    for conn in ps.net_connections(kind="inet"):
        if not conn.raddr or conn.status in CLOSED_STATUSES:
            continue
        pid = conn.pid or 0
        if pid not in names:
            names[pid] = _process_name(ps, pid)
            exes[pid] = _process_exe(ps, pid)
        result.append(
            RawConnection(
                pid=pid,
                process_name=names[pid],
                remote_ip=conn.raddr.ip,
                remote_port=conn.raddr.port,
                status=conn.status,
                exe=exes[pid],
            )
        )
    return result


def read_port_owners(ps=psutil):
    """{("tcp"|"udp", porta local): nome do processo} de todos os sockets abertos, inclusive UDP."""
    names = {}
    owners = {}
    for conn in ps.net_connections(kind="inet"):
        if not conn.laddr or conn.status in CLOSED_STATUSES:
            continue
        pid = conn.pid or 0
        if pid not in names:
            names[pid] = _process_name(ps, pid)
        proto = "udp" if conn.type == SOCK_DGRAM else "tcp"
        owners[(proto, conn.laddr.port)] = names[pid]
    return owners


def _process_name(ps, pid):
    if pid == 0:
        return None
    try:
        return ps.Process(pid).name()
    except (ps.NoSuchProcess, ps.AccessDenied, ps.ZombieProcess):
        return None


def _process_exe(ps, pid):
    if pid == 0:
        return None
    try:
        return ps.Process(pid).exe() or None
    except (ps.NoSuchProcess, ps.AccessDenied, ps.ZombieProcess, OSError):
        return None


def _nothing(ip):
    return None


def build_snapshot(
    connections,
    resolve_host,
    lookup_owner=_nothing,
    include_this_pc=False,
    now=None,
    usage=None,
    site_for=_nothing,
    known_paths=None,
):
    """Transforma conexoes cruas (e, se houver, o trafego capturado) no resumo que a interface mostra.

    known_paths ({nome do programa: caminho do executavel}) e atualizado aqui e guarda o
    caminho entre leituras: um programa que ja fechou continua com o caminho conhecido.
    """
    known_paths = {} if known_paths is None else known_paths
    apps = {}

    def get_app(name, category, process):
        return apps.setdefault(
            name,
            {
                "name": name,
                "category": category,
                "process": process,
                "pids": set(),
                "destinations": {},
            },
        )

    def get_destination(app, ip, port, kind, proto="tcp"):
        key = (ip, port)
        dest = app["destinations"].get(key)
        if dest is None:
            internet = kind == "internet"
            host = resolve_host(ip) if internet else None
            site = site_for(ip) if internet else None
            owner = lookup_owner(ip) if internet else None
            dest = {
                "ip": ip,
                "port": port,
                "site": site,
                "host": host,
                "company": _describe_owner(kind, site, host, owner),
                "country": owner.country if owner else None,
                "network_owner": owner.org if owner else None,
                "service": service_for_port(port, proto),
                "tracker": tracker_for(site, host),
                "network": kind,
                "connections": 0,
            }
            app["destinations"][key] = dest
        return dest

    for conn in connections:
        kind = network_kind(conn.remote_ip)
        if kind == "este_pc" and not include_this_pc:
            continue
        name, category = friendly_app(conn.process_name)
        app = get_app(name, category, conn.process_name)
        app["pids"].add(conn.pid)
        if conn.exe:
            known_paths[name] = conn.exe
        get_destination(app, conn.remote_ip, conn.remote_port, kind)["connections"] += 1

    if usage is not None:
        # Trafego sem conexao listada pelo Windows (UDP, QUIC) ou de programas que ja fecharam
        for (name, ip, port), stats in usage.all_destinations():
            kind = network_kind(ip)
            if kind == "este_pc" and not include_this_pc:
                continue
            info = usage.apps[name]
            app = get_app(name, info["category"], info["process"])
            get_destination(app, ip, port, kind, stats["proto"])

    result = []
    for app in apps.values():
        app_traffic = usage.app_usage(app["name"]) if usage else None
        for dest in app["destinations"].values():
            dest_traffic = usage.destination_usage(app["name"], dest["ip"], dest["port"]) if usage else None
            dest.update(_traffic(dest_traffic))
        destinations = sorted(
            app["destinations"].values(),
            key=lambda d: (-(d["sent"] + d["received"]), -d["connections"], d["company"] or "~", d["ip"]),
        )
        result.append(
            {
                "name": app["name"],
                "category": app["category"],
                "process": app["process"],
                "path": known_paths.get(app["name"]),
                "pids": sorted(app["pids"]),
                "connections": sum(d["connections"] for d in destinations),
                **_traffic(app_traffic),
                "unknown_destinations": sum(
                    1 for d in destinations if d["network"] == "internet" and d["company"] is None
                ),
                "countries": _countries_by_weight(destinations),
                "destinations": destinations,
            }
        )
    result.sort(key=lambda a: (-(a["sent"] + a["received"]), -a["connections"], a["name"].lower()))

    return {
        "generated_at": (now or datetime.now(timezone.utc)).isoformat(),
        "totals": {
            "apps": len(result),
            "connections": sum(a["connections"] for a in result),
            **{field: sum(a[field] for a in result) for field in TRAFFIC_FIELDS},
        },
        "apps": result,
    }


def _traffic(stats):
    return {field: (stats or {}).get(field, 0) for field in TRAFFIC_FIELDS}


def _describe_owner(kind, site, host, owner):
    if kind == "local":
        return "Sua rede local (roteador, outros aparelhos da casa)"
    if kind == "este_pc":
        return "Este computador"
    company = company_for_host(site) or company_for_host(host)
    if company or owner is None:
        return company
    return company_for_host(owner.org) or pretty_org(owner.org)


def _countries_by_weight(destinations):
    """Paises dos destinos, do que mais trafega (ou tem mais conexoes) para o que menos."""
    weight = {}
    for d in destinations:
        if d["country"]:
            weight[d["country"]] = weight.get(d["country"], 0) + d["sent"] + d["received"] + d["connections"]
    return sorted(weight, key=lambda c: (-weight[c], c))
