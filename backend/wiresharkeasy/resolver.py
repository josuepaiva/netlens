"""Descobre o nome do servidor por tras de um IP (DNS reverso) sem travar a API."""

import socket
import threading
from concurrent.futures import ThreadPoolExecutor

_PENDING = object()


class HostResolver:
    def __init__(self, lookup=None, max_workers=8):
        self._lookup = lookup or _reverse_dns
        self._cache = {}
        self._lock = threading.Lock()
        self._pool = ThreadPoolExecutor(max_workers=max_workers)

    def get(self, ip):
        """Nome ja conhecido do IP, ou None. Na primeira vez agenda a busca em segundo plano."""
        with self._lock:
            cached = self._cache.get(ip, _PENDING)
            if ip not in self._cache:
                self._cache[ip] = _PENDING
                self._pool.submit(self._resolve, ip)
        return None if cached is _PENDING else cached

    def _resolve(self, ip):
        try:
            host = self._lookup(ip)
        except Exception:
            host = None
        with self._lock:
            self._cache[ip] = host

    def shutdown(self):
        self._pool.shutdown(wait=True)


def _reverse_dns(ip):
    try:
        return socket.gethostbyaddr(ip)[0]
    except (socket.herror, socket.gaierror, OSError):
        return None
