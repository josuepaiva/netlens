"""Soma os bytes capturados por programa e por destino, e calcula a velocidade atual."""

import time

from .friendly import friendly_app

# Bytes de uma porta que ja fechou antes de descobrirmos o dono
ENDED_APP = ("Programas já encerrados", "Outro", None)


def _empty():
    return {"sent": 0, "received": 0, "sent_rate": 0.0, "received_rate": 0.0}


class UsageTracker:
    def __init__(self, clock=time.monotonic):
        self._clock = clock
        self._last = None
        self.apps = {}  # nome -> {category, process, sent, received, sent_rate, received_rate}
        self.destinations = {}  # (nome, ip, porta) -> {proto, sent, ..., active}

    def update(self, deltas, port_owners):
        """deltas: {Flow: (enviados, recebidos)}; port_owners: {(proto, porta local): nome do processo}.

        Devolve o que cada programa trocou nesta atualizacao: {(nome, categoria): (enviados, recebidos)}.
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
        """Todo destino que ja trocou dados, inclusive UDP/QUIC (que o Windows nao lista como
        conexao) e os de programas ja fechados: o total gasto continua visivel."""
        return list(self.destinations.items())
