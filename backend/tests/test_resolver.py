from wiresharkeasy.resolver import HostResolver


def test_first_call_returns_none_then_cached_name():
    calls = []

    def lookup(ip):
        calls.append(ip)
        return "server.example.com"

    resolver = HostResolver(lookup=lookup)
    assert resolver.get("1.2.3.4") is None
    resolver.shutdown()

    assert resolver.get("1.2.3.4") == "server.example.com"
    assert calls == ["1.2.3.4"]


def test_failed_lookup_is_cached_as_none():
    calls = []

    def lookup(ip):
        calls.append(ip)
        raise OSError("sem DNS")

    resolver = HostResolver(lookup=lookup)
    resolver.get("1.2.3.4")
    resolver.shutdown()

    assert resolver.get("1.2.3.4") is None
    assert calls == ["1.2.3.4"]
