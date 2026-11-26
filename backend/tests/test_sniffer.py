import struct
import time

import pytest
from scapy.layers.dns import DNS, DNSQR, DNSRR
from scapy.layers.inet import IP, TCP, UDP
from scapy.layers.inet6 import IPv6
from scapy.layers.l2 import ARP, Dot1Q, Ether

from netlens.sniffer import (
    CaptureService,
    Flow,
    Packet,
    TrafficLedger,
    parse_dns_answers,
    parse_frame,
    parse_sni,
)

LOCAL = {"192.168.0.6", "2804:14c::6"}


def client_hello(server_name):
    """Minimal TLS ClientHello with the server_name extension."""
    name = server_name.encode()
    sni = struct.pack("!HBH", len(name) + 3, 0, len(name)) + name
    extensions = struct.pack("!HH", 0x000B, 2) + b"\x01\x00"  # ec_point_formats, before the SNI
    extensions += struct.pack("!HH", 0, len(sni)) + sni
    body = b"\x03\x03" + b"\x00" * 32 + b"\x00" + struct.pack("!H", 2) + b"\x13\x01" + b"\x01\x00"
    body += struct.pack("!H", len(extensions)) + extensions
    handshake = b"\x01" + len(body).to_bytes(3, "big") + body
    return b"\x16\x03\x01" + struct.pack("!H", len(handshake)) + handshake


# --- parse_frame ---


def test_parse_ipv4_tcp_over_ethernet():
    frame = bytes(Ether() / IP(src="192.168.0.6", dst="142.250.79.46") / TCP(sport=50000, dport=443) / b"oi")
    packet = parse_frame(frame)
    assert packet == Packet("tcp", "192.168.0.6", 50000, "142.250.79.46", 443, 20 + 20 + 2, b"oi")


def test_parse_ipv6_udp_with_vlan():
    frame = bytes(Ether() / Dot1Q(vlan=10) / IPv6(src="2804:14c::6", dst="2001:4860::1") / UDP(sport=5353, dport=443) / b"quic")
    packet = parse_frame(frame)
    assert (packet.proto, packet.src_ip, packet.dst_ip, packet.dst_port, packet.payload) == (
        "udp",
        "2804:14c::6",
        "2001:4860::1",
        443,
        b"quic",
    )
    assert packet.size == 40 + 8 + 4


def test_parse_raw_ip_and_null_loopback():
    ip = bytes(IP(src="10.0.0.2", dst="1.1.1.1") / UDP(sport=1, dport=53))
    assert parse_frame(ip, "raw").dst_ip == "1.1.1.1"
    assert parse_frame(b"\x02\x00\x00\x00" + ip, "null").dst_ip == "1.1.1.1"


def test_ethernet_padding_is_not_payload():
    frame = bytes(Ether() / IP(src="1.1.1.1", dst="192.168.0.6") / TCP()) + b"\x00" * 6
    assert parse_frame(frame).payload == b""


@pytest.mark.parametrize(
    "frame",
    [
        b"",
        b"\x00" * 10,
        bytes(Ether() / ARP()),
        bytes(Ether() / IP(src="1.1.1.1", dst="2.2.2.2", proto=1) / b"icmp"),
        bytes(Ether() / IP(src="1.1.1.1", dst="2.2.2.2", frag=100) / b"resto"),
        bytes(Ether() / IP(src="1.1.1.1", dst="2.2.2.2") / TCP())[:30],
        bytes(Ether(type=0x0800)) + b"\x70" + b"\x00" * 30,
    ],
    ids=["empty", "short", "arp", "icmp", "fragment", "truncated-tcp", "invalid-ip-version"],
)
def test_parse_frame_ignores_what_it_cannot_use(frame):
    assert parse_frame(frame) is None


# --- parse_sni ---


def test_parse_sni_reads_server_name():
    assert parse_sni(client_hello("www.YouTube.com")) == "www.youtube.com"


@pytest.mark.parametrize(
    "payload",
    [b"", b"GET / HTTP/1.1\r\n", b"\x17\x03\x03" + b"\x00" * 60, client_hello("site.com")[:50]],
    ids=["empty", "http", "tls-data", "truncated"],
)
def test_parse_sni_rejects_other_payloads(payload):
    assert parse_sni(payload) is None


# --- parse_dns_answers ---


def test_dns_answer_maps_ips_to_the_requested_name_through_cname():
    response = DNS(
        id=1,
        qr=1,
        qd=DNSQR(qname="www.youtube.com"),
        an=[
            DNSRR(rrname="www.youtube.com", type="CNAME", rdata="youtube-ui.l.google.com"),
            DNSRR(rrname="youtube-ui.l.google.com", type="A", rdata="142.250.79.46"),
            DNSRR(rrname="youtube-ui.l.google.com", type="AAAA", rdata="2800:3f0:4001::200e"),
        ],
    )
    assert parse_dns_answers(bytes(response)) == [
        ("142.250.79.46", "www.youtube.com"),
        ("2800:3f0:4001::200e", "www.youtube.com"),
    ]


def test_dns_query_or_garbage_gives_nothing():
    assert parse_dns_answers(bytes(DNS(id=1, qr=0, qd=DNSQR(qname="a.com")))) == []
    assert parse_dns_answers(b"\xff\x00lixo") == []


# --- TrafficLedger ---


def test_ledger_counts_sent_and_received_per_flow_and_drains():
    ledger = TrafficLedger()
    ledger.observe(Packet("tcp", "192.168.0.6", 50000, "8.8.8.8", 443, 100, b""), LOCAL)
    ledger.observe(Packet("tcp", "8.8.8.8", 443, "192.168.0.6", 50000, 1500, b""), LOCAL)
    ledger.observe(Packet("tcp", "8.8.8.8", 443, "192.168.0.6", 50000, 1500, b""), LOCAL)
    ledger.observe(Packet("udp", "10.9.9.9", 1, "10.9.9.8", 2, 999, b""), LOCAL)  # not from this PC

    assert ledger.drain() == {Flow("tcp", 50000, "8.8.8.8", 443): (100, 3000)}
    assert ledger.drain() == {}


def test_ledger_learns_site_names_from_sni_and_dns():
    ledger = TrafficLedger()
    ledger.observe(Packet("tcp", "192.168.0.6", 50000, "104.16.1.1", 443, 300, client_hello("chat.example.com")), LOCAL)
    dns = DNS(id=1, qr=1, qd=DNSQR(qname="cdn.example.org"), an=DNSRR(rrname="cdn.example.org", type="A", rdata="5.5.5.5"))
    ledger.observe(Packet("udp", "177.37.220.17", 53, "192.168.0.6", 6000, 90, bytes(dns)), LOCAL)

    assert ledger.site_for("104.16.1.1") == "chat.example.com"
    assert ledger.site_for("5.5.5.5") == "cdn.example.org"
    assert ledger.site_for("9.9.9.9") is None


def test_ledger_ignores_sni_from_received_packets():
    ledger = TrafficLedger()
    ledger.observe(Packet("tcp", "104.16.1.1", 443, "192.168.0.6", 50000, 300, client_hello("fake.com")), LOCAL)
    assert ledger.site_for("104.16.1.1") is None


def test_ledger_caps_site_names(monkeypatch):
    monkeypatch.setattr("netlens.sniffer.MAX_SITE_NAMES", 2)
    ledger = TrafficLedger()
    for i in range(3):
        ledger.observe(Packet("tcp", "192.168.0.6", 1, f"1.1.1.{i}", 443, 1, client_hello(f"s{i}.com")), LOCAL)
    assert ledger.site_for("1.1.1.0") is None
    assert ledger.site_for("1.1.1.2") == "s2.com"


# --- CaptureService ---


class FakeSocket:
    def __init__(self, frames, error=None):
        self.frames = list(frames)
        self.error = error
        self.closed = False

    def recv_frame(self):
        if self.frames:
            return self.frames.pop(0)
        if self.error:
            raise self.error
        time.sleep(0.01)
        return None

    def close(self):
        self.closed = True


def wait_for(condition, timeout=2):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if condition():
            return True
        time.sleep(0.01)
    return False


def test_capture_feeds_the_ledger():
    frame = bytes(Ether() / IP(src="1.1.1.1", dst="192.168.0.6") / TCP(sport=443, dport=50000) / (b"x" * 10))
    sock = FakeSocket([frame, b"lixo", None])
    ledger = TrafficLedger()
    capture = CaptureService(ledger, open_sockets=lambda: [(sock, "ether")], get_local_ips=lambda: LOCAL).start()

    assert capture.status == "ready"
    drained = {}
    assert wait_for(lambda: drained.update(ledger.drain()) or drained)
    assert drained == {Flow("tcp", 50000, "1.1.1.1", 443): (0, 50)}
    capture.stop()
    assert sock.closed


def test_capture_unavailable_without_npcap():
    def no_npcap():
        raise RuntimeError("Npcap not found")

    capture = CaptureService(TrafficLedger(), open_sockets=no_npcap).start()
    assert capture.status == "unavailable"
    assert "Install it" in capture.detail


def test_capture_unavailable_without_interfaces():
    capture = CaptureService(TrafficLedger(), open_sockets=lambda: []).start()
    assert capture.status == "unavailable"
    assert "No network adapter" in capture.detail


def test_capture_reports_a_broken_socket():
    sock = FakeSocket([], error=OSError("adapter removed"))
    capture = CaptureService(TrafficLedger(), open_sockets=lambda: [(sock, "ether")], get_local_ips=lambda: LOCAL).start()
    assert wait_for(lambda: capture.status == "unavailable")
    assert "adapter removed" in capture.detail
    assert sock.closed
