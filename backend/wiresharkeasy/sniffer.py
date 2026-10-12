"""Captura de pacotes (via Npcap) para medir o volume de dados e descobrir o nome real dos sites.

Nao guarda o conteudo dos pacotes: so conta bytes por conexao e le dois nomes que
trafegam em texto aberto - a resposta do DNS e o SNI do inicio de uma conexao HTTPS.
"""

import socket
import struct
import threading
import time
from collections import OrderedDict
from dataclasses import dataclass

import psutil

MAX_SITE_NAMES = 50_000
LOCAL_IPS_REFRESH_S = 30
TLS_PORTS = {443, 8443, 993, 995, 465, 853}


@dataclass(frozen=True)
class Flow:
    proto: str  # "tcp" | "udp"
    local_port: int
    remote_ip: str
    remote_port: int


@dataclass(frozen=True)
class Packet:
    proto: str
    src_ip: str
    src_port: int
    dst_ip: str
    dst_port: int
    size: int
    payload: bytes


# --- decodificacao dos cabecalhos (sem scapy, para aguentar muitos pacotes por segundo) ---

_ETH_IPV4, _ETH_IPV6, _ETH_VLAN = 0x0800, 0x86DD, 0x8100
_TCP, _UDP = 6, 17


def parse_frame(frame, link="ether"):
    """Bytes capturados -> Packet, ou None se nao for TCP/UDP sobre IP."""
    if link == "ether":
        if len(frame) < 14:
            return None
        offset = 12
        ethertype = struct.unpack_from("!H", frame, offset)[0]
        while ethertype == _ETH_VLAN and len(frame) >= offset + 6:
            offset += 4
            ethertype = struct.unpack_from("!H", frame, offset)[0]
        if ethertype not in (_ETH_IPV4, _ETH_IPV6):
            return None
        return _parse_ip(frame, offset + 2)
    if link == "null":  # loopback do Windows: 4 bytes de cabecalho
        return _parse_ip(frame, 4)
    return _parse_ip(frame, 0)  # IP puro (adaptadores de VPN)


def _parse_ip(frame, offset):
    if len(frame) < offset + 1:
        return None
    version = frame[offset] >> 4
    if version == 4:
        if len(frame) < offset + 20:
            return None
        ihl = (frame[offset] & 0x0F) * 4
        total_len = struct.unpack_from("!H", frame, offset + 2)[0]
        proto = frame[offset + 9]
        src = socket.inet_ntop(socket.AF_INET, frame[offset + 12 : offset + 16])
        dst = socket.inet_ntop(socket.AF_INET, frame[offset + 16 : offset + 20])
        # Pacote fragmentado (offset != 0) nao traz cabecalho TCP/UDP
        if struct.unpack_from("!H", frame, offset + 6)[0] & 0x1FFF:
            return None
        l4 = offset + ihl
        size = total_len or len(frame) - offset
    elif version == 6:
        if len(frame) < offset + 40:
            return None
        payload_len = struct.unpack_from("!H", frame, offset + 4)[0]
        proto = frame[offset + 6]
        src = socket.inet_ntop(socket.AF_INET6, frame[offset + 8 : offset + 24])
        dst = socket.inet_ntop(socket.AF_INET6, frame[offset + 24 : offset + 40])
        l4 = offset + 40
        size = payload_len + 40
    else:
        return None

    end = min(len(frame), offset + size)
    if proto == _TCP:
        if end < l4 + 20:
            return None
        sport, dport = struct.unpack_from("!HH", frame, l4)
        data_offset = (frame[l4 + 12] >> 4) * 4
        return Packet("tcp", src, sport, dst, dport, size, frame[l4 + data_offset : end])
    if proto == _UDP:
        if end < l4 + 8:
            return None
        sport, dport = struct.unpack_from("!HH", frame, l4)
        return Packet("udp", src, sport, dst, dport, size, frame[l4 + 8 : end])
    return None


def parse_sni(payload):
    """Nome do site no ClientHello do TLS (o inicio de toda conexao HTTPS), ou None."""
    try:
        # Registro TLS: tipo 22 (handshake); mensagem: tipo 1 (ClientHello)
        if len(payload) < 43 or payload[0] != 0x16 or payload[5] != 0x01:
            return None
        pos = 9 + 2 + 32  # cabecalhos + versao + random
        pos += 1 + payload[pos]  # session id
        pos += 2 + struct.unpack_from("!H", payload, pos)[0]  # cipher suites
        pos += 1 + payload[pos]  # compression
        ext_end = pos + 2 + struct.unpack_from("!H", payload, pos)[0]
        pos += 2
        while pos + 4 <= min(ext_end, len(payload)):
            ext_type, ext_len = struct.unpack_from("!HH", payload, pos)
            pos += 4
            if ext_type == 0:  # server_name
                name_len = struct.unpack_from("!H", payload, pos + 3)[0]
                name = payload[pos + 5 : pos + 5 + name_len]
                if len(name) != name_len:
                    return None
                return name.decode("ascii").lower() or None
            pos += ext_len
    except (IndexError, struct.error, UnicodeDecodeError):
        return None
    return None


def parse_dns_answers(payload):
    """Resposta de DNS -> [(ip, nome pedido)]. O nome e o que o programa pediu, nao o CNAME final."""
    try:
        from scapy.layers.dns import DNS

        dns = DNS(payload)
    except Exception:
        return []
    if not dns.qr or not dns.qd or not dns.an:
        return []
    try:
        question = dns.qd[0].qname.decode("ascii", "replace").rstrip(".").lower()
        return [(str(a.rdata), question) for a in dns.an if getattr(a, "type", None) in (1, 28)]  # A, AAAA
    except Exception:
        return []


# --- contabilidade ---


class TrafficLedger:
    """Acumula bytes por conexao e nomes de sites vistos, de forma segura entre threads."""

    def __init__(self):
        self._lock = threading.Lock()
        self._flows = {}
        self._sites = OrderedDict()

    def observe(self, packet, local_ips):
        if packet.src_ip in local_ips:
            flow = Flow(packet.proto, packet.src_port, packet.dst_ip, packet.dst_port)
            sent, received = packet.size, 0
        elif packet.dst_ip in local_ips:
            flow = Flow(packet.proto, packet.dst_port, packet.src_ip, packet.src_port)
            sent, received = 0, packet.size
        else:
            return

        names = []
        if packet.proto == "udp" and packet.src_port == 53 and received:
            names = parse_dns_answers(packet.payload)
        elif packet.proto == "tcp" and sent and packet.dst_port in TLS_PORTS and packet.payload[:1] == b"\x16":
            sni = parse_sni(packet.payload)
            if sni:
                names = [(packet.dst_ip, sni)]

        with self._lock:
            counts = self._flows.get(flow)
            if counts is None:
                counts = self._flows[flow] = [0, 0]
            counts[0] += sent
            counts[1] += received
            for ip, name in names:
                self._sites[ip] = name
                self._sites.move_to_end(ip)
            while len(self._sites) > MAX_SITE_NAMES:
                self._sites.popitem(last=False)

    def drain(self):
        """Bytes de cada conexao desde a ultima chamada: {Flow: (enviados, recebidos)}."""
        with self._lock:
            flows, self._flows = self._flows, {}
        return {flow: tuple(counts) for flow, counts in flows.items()}

    def site_for(self, ip):
        with self._lock:
            return self._sites.get(ip)


def local_ips(ps=psutil):
    return {
        addr.address.split("%")[0]
        for addrs in ps.net_if_addrs().values()
        for addr in addrs
        if addr.family in (socket.AF_INET, socket.AF_INET6)
    }


# --- captura de verdade ---


class CaptureService:
    """Le os pacotes de todas as placas de rede em threads de fundo e alimenta o TrafficLedger."""

    def __init__(self, ledger, open_sockets=None, get_local_ips=local_ips):
        self.ledger = ledger
        self.status = "starting"
        self.detail = None
        self._open_sockets = open_sockets or _open_npcap_sockets
        self._get_local_ips = get_local_ips
        self._local_ips = set()
        self._ips_at = 0.0
        self._stop = threading.Event()
        self._threads = []

    def start(self):
        try:
            sockets = self._open_sockets()
        except Exception as exc:
            self.status = "unavailable"
            self.detail = _explain(exc)
            return self
        if not sockets:
            self.status = "unavailable"
            self.detail = "Nenhuma placa de rede disponível para captura."
            return self
        self._refresh_ips(force=True)
        # Antes de iniciar as threads: se uma falhar logo, o erro dela nao pode ser sobrescrito
        self.status = "ready"
        for sock, link in sockets:
            thread = threading.Thread(target=self._run, args=(sock, link), daemon=True)
            thread.start()
            self._threads.append(thread)
        return self

    def stop(self):
        self._stop.set()
        for thread in self._threads:
            thread.join(timeout=2)

    def _refresh_ips(self, force=False):
        now = time.monotonic()
        if force or now - self._ips_at > LOCAL_IPS_REFRESH_S:
            self._local_ips = self._get_local_ips()
            self._ips_at = now

    def _run(self, sock, link):
        try:
            while not self._stop.is_set():
                frame = sock.recv_frame()
                if frame is None:
                    continue
                packet = parse_frame(frame, link)
                if packet is not None:
                    self._refresh_ips()
                    self.ledger.observe(packet, self._local_ips)
        except Exception as exc:
            self.status = "unavailable"
            self.detail = _explain(exc)
        finally:
            sock.close()


# Le o Npcap direto: a leitura pelo scapy (recv_raw) perdia ~55% dos pacotes em downloads rapidos.
# So os primeiros bytes de cada pacote sao copiados (o tamanho real vem do cabecalho IP);
# 2048 bastam para o ClientHello do TLS. O buffer fica na memoria do kernel: nao exagerar.
SNAPLEN = 2048
KERNEL_BUFFER = 8 * 1024 * 1024
_DLT_LINKS = {1: "ether", 0: "null", 12: "raw", 101: "raw"}


class _NpcapHandle:
    def __init__(self, network_name):
        import ctypes

        from scapy.libs import winpcapy as w

        self._c = ctypes
        self._w = w
        errbuf = ctypes.create_string_buffer(256)
        self._p = w.pcap_create(network_name.encode(), errbuf)
        if not self._p:
            raise OSError(errbuf.value.decode(errors="replace"))
        w.pcap_set_snaplen(self._p, SNAPLEN)
        w.pcap_set_promisc(self._p, 0)
        w.pcap_set_timeout(self._p, 200)
        w.pcap_set_buffer_size(self._p, KERNEL_BUFFER)
        if w.pcap_activate(self._p) < 0:
            error = w.pcap_geterr(self._p)
            w.pcap_close(self._p)
            raise OSError(error.decode(errors="replace") if isinstance(error, bytes) else str(error))
        program = w.bpf_program()
        if w.pcap_compile(self._p, ctypes.byref(program), b"ip or ip6", 1, 0xFFFFFFFF) == 0:
            w.pcap_setfilter(self._p, ctypes.byref(program))
            w.pcap_freecode(ctypes.byref(program))
        self.link = _DLT_LINKS.get(w.pcap_datalink(self._p), "unknown")
        self._hdr = ctypes.POINTER(w.pcap_pkthdr)()
        self._data = ctypes.POINTER(ctypes.c_ubyte)()

    def recv_frame(self):
        result = self._w.pcap_next_ex(self._p, self._c.byref(self._hdr), self._c.byref(self._data))
        if result == 1:
            return self._c.string_at(self._data, self._hdr.contents.caplen)
        if result < 0:
            raise OSError(self._w.pcap_geterr(self._p))
        return None  # tempo esgotado sem pacotes

    def close(self):
        self._w.pcap_close(self._p)


def _open_npcap_sockets():
    from scapy.all import conf, get_working_ifaces

    if not conf.use_pcap:
        raise RuntimeError("Npcap não encontrado")
    result = []
    for iface in get_working_ifaces():
        if not iface.ip or iface.ip.startswith("127.") or "loopback" in iface.description.lower():
            continue
        try:
            handle = _NpcapHandle(iface.network_name)
        except Exception:
            continue
        if handle.link == "unknown":
            handle.close()
            continue
        result.append((handle, handle.link))
    return result


def _explain(exc):
    text = str(exc) or exc.__class__.__name__
    if "npcap" in text.lower() or "winpcap" in text.lower():
        return "O Npcap não está instalado. Instale-o (vem junto com o Wireshark) para ver o volume de dados."
    return f"Não foi possível capturar o tráfego: {text}"
