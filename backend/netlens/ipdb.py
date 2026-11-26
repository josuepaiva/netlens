"""Local IP -> network owner (company) and country database, built from iptoasn.com's ip2asn.

It lives entirely on the PC: none of the user's IPs are sent to an external service.
"""

import gzip
import ipaddress
import re
import shutil
import socket
import threading
import urllib.request
from bisect import bisect_right
from dataclasses import dataclass
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parents[1] / "data"
DEFAULT_PATH = DATA_DIR / "ip2asn-combined.tsv.gz"
DOWNLOAD_URL = "https://iptoasn.com/data/ip2asn-combined.tsv.gz"


@dataclass(frozen=True)
class IpOwner:
    asn: int
    country: str | None
    org: str


class _Table:
    """Sorted ranges of one family (IPv4 or IPv6) with binary search."""

    def __init__(self):
        self.starts = []
        self.ends = []
        self.owners = []

    def add(self, start, end, owner):
        self.starts.append(start)
        self.ends.append(end)
        self.owners.append(owner)

    def finish(self):
        order = sorted(range(len(self.starts)), key=self.starts.__getitem__)
        self.starts = [self.starts[i] for i in order]
        self.ends = [self.ends[i] for i in order]
        self.owners = [self.owners[i] for i in order]

    def find(self, value):
        i = bisect_right(self.starts, value) - 1
        if i >= 0 and value <= self.ends[i]:
            return self.owners[i]
        return None


class IpOwnerDb:
    def __init__(self, lines):
        self._v4 = _Table()
        self._v6 = _Table()
        owners = {}  # many ranges share the same owner: reuse the object
        for line in lines:
            parts = line.rstrip("\r\n").split("\t")
            if len(parts) < 5:
                continue
            start_text, end_text, asn_text, country, org = parts[:5]
            if asn_text == "0":  # "Not routed"
                continue
            try:
                asn = int(asn_text)
                v6 = ":" in start_text
                if v6 != (":" in end_text):
                    continue
                start, end = _ip_to_int(start_text, v6), _ip_to_int(end_text, v6)
            except (ValueError, OSError):
                continue
            key = (asn, country, org)
            owner = owners.get(key)
            if owner is None:
                owner = owners[key] = IpOwner(asn, None if country == "None" else country, org)
            (self._v6 if v6 else self._v4).add(start, end, owner)
        self._v4.finish()
        self._v6.finish()

    def __len__(self):
        return len(self._v4.starts) + len(self._v6.starts)

    @classmethod
    def load(cls, path=DEFAULT_PATH):
        with gzip.open(path, "rt", encoding="utf-8", errors="replace") as f:
            return cls(f)

    def lookup(self, ip):
        try:
            addr = ipaddress.ip_address(ip)
        except ValueError:
            return None
        table = self._v4 if addr.version == 4 else self._v6
        return table.find(int(addr))


def _ip_to_int(text, v6):
    # inet_pton is much faster than ipaddress for the ~700k lines of the database
    packed = socket.inet_pton(socket.AF_INET6 if v6 else socket.AF_INET, text)
    return int.from_bytes(packed, "big")


class BackgroundIpDb:
    """Loads the database without blocking the API. While loading (or if missing) it returns None."""

    def __init__(self, path=DEFAULT_PATH, loader=IpOwnerDb.load):
        self.path = Path(path)
        self.status = "loading"
        self._db = None
        self._loader = loader
        self._thread = threading.Thread(target=self._load, daemon=True)
        self._thread.start()

    def _load(self):
        if not self.path.is_file():
            self.status = "missing"
            return
        try:
            self._db = self._loader(self.path)
            self.status = "ready"
        except Exception:
            self.status = "error"

    def wait(self, timeout=None):
        self._thread.join(timeout)

    def lookup(self, ip):
        return self._db.lookup(ip) if self._db else None


_HANDLE_SUFFIX = re.compile(r"(-AS\d*|-ASN\d*|-AS-[A-Z]+|-\d+)$")


def pretty_org(org):
    """'GTELECOM-AS-AP Gtelecom Pty Ltd' -> 'Gtelecom Pty Ltd'; 'HETZNER-AS' -> 'Hetzner'."""
    text = org.strip()
    handle, _, rest = text.partition(" ")
    if rest and handle.isupper() and ("-" in handle or handle.startswith("AS")):
        text = rest.strip()
    if " " not in text:
        text = _HANDLE_SUFFIX.sub("", text)
        text = re.sub(r"^AS-", "", text)
    if text.isupper():
        text = text.title()
    return text or org


def download(url=DOWNLOAD_URL, path=DEFAULT_PATH):
    """Downloads the database to a temporary file and only replaces the old one if it is valid."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".download")
    try:
        with urllib.request.urlopen(url, timeout=60) as response, open(tmp, "wb") as out:
            shutil.copyfileobj(response, out)
        db = IpOwnerDb.load(tmp)
        if len(db) == 0:
            raise ValueError("the downloaded database is empty or in an unexpected format")
        tmp.replace(path)
        return len(db)
    finally:
        tmp.unlink(missing_ok=True)


if __name__ == "__main__":
    print(f"Downloading {DOWNLOAD_URL} ...")
    print(f"{download()} IP ranges saved to {DEFAULT_PATH}")
