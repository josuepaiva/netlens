from wiresharkeasy.sniffer import Flow
from wiresharkeasy.usage import UsageTracker


class Clock:
    def __init__(self):
        self.now = 100.0

    def __call__(self):
        return self.now


OWNERS = {("tcp", 50000): "chrome.exe", ("udp", 60000): "chrome.exe", ("tcp", 50001): "spotify.exe"}


def test_accumulates_per_app_and_destination_and_computes_rates():
    clock = Clock()
    usage = UsageTracker(clock)

    usage.update({Flow("tcp", 50000, "1.1.1.1", 443): (100, 1000)}, OWNERS)
    first = usage.app_usage("Google Chrome")
    assert (first["sent"], first["received"]) == (100, 1000)
    assert first["received_rate"] == 0  # sem intervalo anterior nao ha velocidade

    clock.now += 2
    usage.update(
        {
            Flow("tcp", 50000, "1.1.1.1", 443): (0, 4000),
            Flow("udp", 60000, "2.2.2.2", 443): (200, 0),
            Flow("tcp", 50001, "3.3.3.3", 443): (10, 10),
        },
        OWNERS,
    )

    chrome = usage.app_usage("Google Chrome")
    assert (chrome["sent"], chrome["received"]) == (300, 5000)
    assert (chrome["sent_rate"], chrome["received_rate"]) == (100, 2000)
    assert usage.destination_usage("Google Chrome", "1.1.1.1", 443)["received"] == 5000
    assert usage.destination_usage("Google Chrome", "2.2.2.2", 443)["proto"] == "udp"
    assert usage.app_usage("Spotify")["sent"] == 10


def test_rates_drop_to_zero_when_idle_but_totals_stay():
    clock = Clock()
    usage = UsageTracker(clock)
    usage.update({Flow("tcp", 50000, "1.1.1.1", 443): (0, 0)}, OWNERS)
    clock.now += 1
    usage.update({Flow("tcp", 50000, "1.1.1.1", 443): (0, 500)}, OWNERS)
    clock.now += 1
    usage.update({}, OWNERS)

    chrome = usage.app_usage("Google Chrome")
    assert chrome["received"] == 500
    assert chrome["received_rate"] == 0
    [(key, dest)] = usage.all_destinations()
    assert key == ("Google Chrome", "1.1.1.1", 443)
    assert (dest["received"], dest["received_rate"]) == (500, 0)


def test_update_returns_what_each_app_exchanged():
    usage = UsageTracker(Clock())
    per_app = usage.update(
        {
            Flow("tcp", 50000, "1.1.1.1", 443): (10, 100),
            Flow("udp", 60000, "2.2.2.2", 443): (5, 50),
            Flow("tcp", 50001, "3.3.3.3", 443): (1, 1),
        },
        OWNERS,
    )
    assert per_app == {("Google Chrome", "Navegador"): (15, 150), ("Spotify", "Música"): (1, 1)}
    assert usage.update({}, OWNERS) == {}


def test_traffic_from_closed_ports_goes_to_ended_programs():
    usage = UsageTracker(Clock())
    usage.update({Flow("tcp", 40000, "6.6.6.6", 443): (50, 0)}, OWNERS)
    assert usage.app_usage("Programas já encerrados")["sent"] == 50


def test_protected_process_keeps_its_own_name():
    usage = UsageTracker(Clock())
    usage.update({Flow("tcp", 445, "6.6.6.6", 1000): (5, 5)}, {("tcp", 445): None})
    assert usage.app_usage("Processo do sistema (protegido)")["sent"] == 5


def test_unknown_app_and_destination():
    usage = UsageTracker(Clock())
    assert usage.app_usage("Nada")["sent"] == 0
    assert usage.destination_usage("Nada", "1.1.1.1", 1) is None
