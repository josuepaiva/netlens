from collections import namedtuple
from datetime import datetime, timezone

import pytest

from wiresharkeasy.collector import RawConnection, build_snapshot, read_connections
from wiresharkeasy.ipdb import IpOwner

NOW = datetime(2026, 10, 12, 12, 0, tzinfo=timezone.utc)
HOSTS = {"142.250.79.46": "gru14s01-in-f14.1e100.net", "52.1.2.3": None}


def resolve(ip):
    return HOSTS.get(ip)


def conn(pid, name, ip, port=443):
    return RawConnection(pid=pid, process_name=name, remote_ip=ip, remote_port=port, status="ESTABLISHED")


def test_groups_connections_by_app_and_destination():
    snap = build_snapshot(
        [
            conn(10, "chrome.exe", "142.250.79.46"),
            conn(11, "chrome.exe", "142.250.79.46"),
            conn(10, "chrome.exe", "52.1.2.3"),
            conn(20, "spotify.exe", "142.250.79.46"),
        ],
        resolve,
        now=NOW,
    )

    assert snap["generated_at"] == NOW.isoformat()
    assert snap["totals"] == {"apps": 2, "connections": 4}

    chrome = snap["apps"][0]
    assert chrome["name"] == "Google Chrome"
    assert chrome["pids"] == [10, 11]
    assert chrome["connections"] == 3
    assert chrome["unknown_destinations"] == 1

    google, unknown = chrome["destinations"]
    assert google["company"] == "Google"
    assert google["host"] == "gru14s01-in-f14.1e100.net"
    assert google["connections"] == 2
    assert google["service"] == "Conexão segura (HTTPS)"
    assert unknown["company"] is None


def test_ip_database_names_servers_without_reverse_dns():
    owners = {
        "52.1.2.3": IpOwner(16509, "US", "AMAZON-02"),
        "5.9.1.1": IpOwner(24940, "DE", "HETZNER-AS"),
        "142.250.79.46": IpOwner(15169, "US", "GOOGLE"),
    }
    snap = build_snapshot(
        [
            conn(10, "chrome.exe", "52.1.2.3"),
            conn(10, "chrome.exe", "5.9.1.1"),
            conn(10, "chrome.exe", "5.9.1.1", 8080),
            conn(10, "chrome.exe", "142.250.79.46"),
            conn(10, "chrome.exe", "9.9.9.9"),
        ],
        resolve,
        owners.get,
        now=NOW,
    )

    chrome = snap["apps"][0]
    by_ip = {d["ip"]: d for d in chrome["destinations"]}
    assert by_ip["52.1.2.3"]["company"] == "Amazon (AWS)"
    assert by_ip["52.1.2.3"]["country"] == "US"
    assert by_ip["52.1.2.3"]["network_owner"] == "AMAZON-02"
    assert by_ip["5.9.1.1"]["company"] == "Hetzner (hospedagem de servidores)"
    assert by_ip["142.250.79.46"]["company"] == "Google"  # o nome do host tem prioridade
    assert by_ip["9.9.9.9"]["company"] is None
    assert by_ip["9.9.9.9"]["country"] is None
    assert chrome["unknown_destinations"] == 1
    assert chrome["countries"] == ["DE", "US"]


def test_unknown_network_owner_gets_cleaned_name():
    snap = build_snapshot(
        [conn(1, "x.exe", "1.0.4.1")],
        resolve,
        {"1.0.4.1": IpOwner(38803, "AU", "GTELECOM-AS-AP Gtelecom Pty Ltd")}.get,
        now=NOW,
    )
    assert snap["apps"][0]["destinations"][0]["company"] == "Gtelecom Pty Ltd"


def test_loopback_hidden_by_default_and_shown_on_request():
    conns = [conn(1, "node.exe", "127.0.0.1", 5173)]
    assert build_snapshot(conns, resolve, now=NOW)["apps"] == []

    shown = build_snapshot(conns, resolve, include_this_pc=True, now=NOW)
    assert shown["apps"][0]["destinations"][0]["company"] == "Este computador"


def test_local_network_is_labelled_and_not_resolved():
    calls = []

    def spy(ip):
        calls.append(ip)
        return None

    snap = build_snapshot([conn(1, "explorer.exe", "192.168.0.10", 445)], spy, spy, now=NOW)

    dest = snap["apps"][0]["destinations"][0]
    assert dest["network"] == "local"
    assert dest["company"].startswith("Sua rede local")
    assert snap["apps"][0]["unknown_destinations"] == 0
    assert calls == []


def test_empty_input_gives_empty_snapshot():
    snap = build_snapshot([], resolve, now=NOW)
    assert snap["apps"] == []
    assert snap["totals"] == {"apps": 0, "connections": 0}


# --- read_connections com um psutil falso ---

Addr = namedtuple("Addr", "ip port")
Conn = namedtuple("Conn", "pid laddr raddr status")


class FakePsutil:
    class NoSuchProcess(Exception):
        pass

    class AccessDenied(Exception):
        pass

    class ZombieProcess(Exception):
        pass

    def __init__(self, conns, names):
        self._conns = conns
        self._names = names

    def net_connections(self, kind):
        assert kind == "inet"
        return self._conns

    def Process(self, pid):
        names = self._names

        class P:
            def name(self):
                value = names[pid]
                if isinstance(value, Exception):
                    raise value
                return value

        return P()


def test_read_connections_skips_listening_sockets_and_names_processes():
    fake = FakePsutil(
        [
            Conn(10, Addr("0.0.0.0", 80), (), "LISTEN"),
            Conn(10, Addr("10.0.0.2", 5000), Addr("142.250.79.46", 443), "ESTABLISHED"),
            Conn(4, Addr("10.0.0.2", 5001), Addr("52.1.2.3", 443), "ESTABLISHED"),
            Conn(None, Addr("10.0.0.2", 5002), Addr("52.1.2.3", 80), "SYN_SENT"),
            Conn(None, Addr("10.0.0.2", 5003), Addr("52.1.2.3", 80), "TIME_WAIT"),
        ],
        {10: "chrome.exe", 4: FakePsutil.AccessDenied()},
    )

    result = read_connections(fake)

    assert [c.process_name for c in result] == ["chrome.exe", None, None]
    assert result[0] == RawConnection(10, "chrome.exe", "142.250.79.46", 443, "ESTABLISHED")
    assert result[2].pid == 0
    assert all(c.status != "TIME_WAIT" for c in result)


def test_read_connections_propagates_os_errors():
    class Broken(FakePsutil):
        def net_connections(self, kind):
            raise PermissionError("acesso negado")

    with pytest.raises(PermissionError):
        read_connections(Broken([], {}))
