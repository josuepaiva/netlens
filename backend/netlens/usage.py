"""Sums captured bytes per program and per destination, and computes the current speed."""

import time

from .friendly import friendly_app

# Bytes from a port that closed before we found its owner
ENDED_APP = ("Programs that have exited", "Other", None)


def _empty():
    return {"sent": 0, "received": 0, "sent_rate": 0.0, "received_rate": 0.0}


class UsageTracker:
    def __init__(self, clock=time.monotonic):
        self._clock = clock
        self._last = None
        self.apps = {}  # name -> {category, process, sent, received, sent_rate, received_rate}
        self.destinations = {}  # (name, ip, port) -> {proto, sent, ..., active}

    def update(self, deltas, port_owners):
        """deltas: {Flow: (sent, received)}; port_owners: {(proto, local port): process name}.

        Returns what each program exchanged in this update: {(name, category): (sent, received)}.
        """
        now = self._clock()
        per_app = {}
        elapsed = max(now - self._last, 0.001) if self._last is not None else None
        self._last = now

        for stats in (*self.apps.values(), *self.destinations.values()):
            stats["sent_rate"] = stats["received_rate"] = 0.0

        for flow, (sent, received) in deltas.items():
            key = (flow.proto, flow.local_port)
            if key in port_owners:
                process = port_owners[key]
                name, category = friendly_app(process)
            else:
                name, category, process = ENDED_APP

            app = self.apps.get(name)
            if app is None:
                app = self.apps[name] = {"category": category, "process": process, **_empty()}
            dest_key = (name, flow.remote_ip, flow.remote_port)
            dest = self.destinations.get(dest_key)
            if dest is None:
                dest = self.destinations[dest_key] = {"proto": flow.proto, **_empty()}

            for stats in (app, dest):
                stats["sent"] += sent
                stats["received"] += received
                if elapsed:
                    stats["sent_rate"] += sent / elapsed
                    stats["received_rate"] += received / elapsed

            app_sent, app_received = per_app.get((name, app["category"]), (0, 0))
            per_app[(name, app["category"])] = (app_sent + sent, app_received + received)

        return per_app

    def app_usage(self, name):
        return self.apps.get(name) or _empty()

    def destination_usage(self, name, ip, port):
        return self.destinations.get((name, ip, port))

    def all_destinations(self):
        """Every destination that has exchanged data, including UDP/QUIC (which Windows does not list
        as connections) and those of programs that have exited: the total used stays visible."""
        return list(self.destinations.items())
