from netlens.friendly import company_for_host, friendly_app, network_kind, service_for_port, tracker_for


def test_tracker_matches_domain_and_subdomains_only():
    assert tracker_for("www.google-analytics.com") == "Google Analytics"
    assert tracker_for(None, "stats.g.doubleclick.net.") == "Google (ads)"
    assert tracker_for("connect.facebook.net") == "Meta Pixel"
    assert tracker_for("notdoubleclick.net") is None
    assert tracker_for("www.facebook.com") is None
    assert tracker_for(None, None) is None


def test_known_app_is_translated_case_insensitive():
    assert friendly_app("Chrome.exe") == ("Google Chrome", "Browser")


def test_unknown_app_drops_exe_suffix():
    assert friendly_app("myprogram.exe") == ("myprogram", "Other")


def test_protected_process_without_name():
    assert friendly_app(None) == ("System process (protected)", "System")


def test_company_from_hostname():
    assert company_for_host("lhr48s09-in-f14.1e100.net") == "Google"
    assert company_for_host("rr3---sn-x.googlevideo.com") == "YouTube (Google)"
    assert company_for_host("server-13-32.cloudfront.net") == "Amazon (AWS)"


def test_company_unknown_or_missing_host():
    assert company_for_host("static.123.45.servidor-obscuro.xyz") is None
    assert company_for_host(None) is None


def test_service_for_port():
    assert service_for_port(443) == "Secure connection (HTTPS)"
    assert service_for_port(54321) == "Port 54321"


def test_network_kind():
    assert network_kind("127.0.0.1") == "this_pc"
    assert network_kind("::1") == "this_pc"
    assert network_kind("192.168.0.1") == "local"
    assert network_kind("fe80::1") == "local"
    assert network_kind("142.250.79.46") == "internet"
    assert network_kind("not-an-ip") == "internet"
