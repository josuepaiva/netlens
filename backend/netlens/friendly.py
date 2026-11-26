"""Translates technical names into something a non-technical user understands."""

import ipaddress

# Executable -> (friendly name, category)
KNOWN_APPS = {
    "chrome.exe": ("Google Chrome", "Browser"),
    "msedge.exe": ("Microsoft Edge", "Browser"),
    "firefox.exe": ("Firefox", "Browser"),
    "opera.exe": ("Opera", "Browser"),
    "brave.exe": ("Brave", "Browser"),
    "avastbrowser.exe": ("Avast Secure Browser", "Browser"),
    "spotify.exe": ("Spotify", "Music"),
    "discord.exe": ("Discord", "Chat"),
    "whatsapp.exe": ("WhatsApp", "Chat"),
    "telegram.exe": ("Telegram", "Chat"),
    "teams.exe": ("Microsoft Teams", "Chat"),
    "ms-teams.exe": ("Microsoft Teams", "Chat"),
    "zoom.exe": ("Zoom", "Chat"),
    "slack.exe": ("Slack", "Chat"),
    "steam.exe": ("Steam", "Games"),
    "steamwebhelper.exe": ("Steam", "Games"),
    "epicgameslauncher.exe": ("Epic Games", "Games"),
    "onedrive.exe": ("OneDrive", "Cloud storage"),
    "googledrivefs.exe": ("Google Drive", "Cloud storage"),
    "dropbox.exe": ("Dropbox", "Cloud storage"),
    "code.exe": ("Visual Studio Code", "Development"),
    "node.exe": ("Node.js", "Development"),
    "python.exe": ("Python", "Development"),
    "git.exe": ("Git", "Development"),
    "docker desktop.exe": ("Docker Desktop", "Development"),
    "com.docker.backend.exe": ("Docker Desktop", "Development"),
    "claude.exe": ("Claude", "Assistant"),
    "svchost.exe": ("Windows service", "System"),
    "system": ("Windows system", "System"),
    "lsass.exe": ("Windows Security", "System"),
    "searchhost.exe": ("Windows Search", "System"),
    "explorer.exe": ("File Explorer", "System"),
    "searchapp.exe": ("Windows Search", "System"),
    "lockapp.exe": ("Windows lock screen", "System"),
    "msedgewebview2.exe": ("App web window (Edge WebView)", "System"),
    "vpnsvc.exe": ("Avast SecureLine VPN", "VPN"),
    "aswtoolssvc.exe": ("Avast Antivirus", "Antivirus"),
    "aswengsrv.exe": ("Avast Antivirus", "Antivirus"),
    "nvidia overlay.exe": ("NVIDIA Overlay", "Graphics card"),
    "nvidia share.exe": ("NVIDIA Overlay", "Graphics card"),
    "wireshark.exe": ("Wireshark", "Development"),
    "wsl.exe": ("Linux on Windows (WSL)", "Development"),
    "wslservice.exe": ("Linux on Windows (WSL)", "Development"),
    "msmpeng.exe": ("Windows Defender", "Antivirus"),
    "avastsvc.exe": ("Avast Antivirus", "Antivirus"),
    "avastui.exe": ("Avast Antivirus", "Antivirus"),
    "lghub_agent.exe": ("Logitech G HUB", "Peripherals"),
    "lghub_updater.exe": ("Logitech G HUB", "Peripherals"),
    "nvcontainer.exe": ("NVIDIA", "Graphics card"),
    "nvidia app.exe": ("NVIDIA", "Graphics card"),
}

# Server-name fragment -> company. Order matters: the first match wins.
KNOWN_COMPANIES = [
    ("googlevideo.com", "YouTube (Google)"),
    ("youtube", "YouTube (Google)"),
    ("1e100.net", "Google"),
    ("google", "Google"),
    ("gstatic", "Google"),
    ("whatsapp", "WhatsApp (Meta)"),
    ("facebook", "Meta (Facebook)"),
    ("fbcdn", "Meta (Facebook)"),
    ("instagram", "Meta (Instagram)"),
    ("microsoft", "Microsoft"),
    ("msedge", "Microsoft"),
    ("windows", "Microsoft"),
    ("azure", "Microsoft"),
    ("live.com", "Microsoft"),
    ("office", "Microsoft"),
    ("skype", "Microsoft"),
    ("cloudfront.net", "Amazon (AWS)"),
    ("amazonaws", "Amazon (AWS)"),
    ("amazon-0", "Amazon (AWS)"),
    ("amazon-aes", "Amazon (AWS)"),
    ("amazon", "Amazon"),
    ("akamai", "Akamai (content delivery network)"),
    ("cloudflare", "Cloudflare (content delivery network)"),
    ("fastly", "Fastly (content delivery network)"),
    ("spotify", "Spotify"),
    ("discord", "Discord"),
    ("steam", "Valve (Steam)"),
    ("valve", "Valve (Steam)"),
    ("nflxvideo", "Netflix"),
    ("netflix", "Netflix"),
    ("github", "GitHub"),
    ("anthropic", "Anthropic"),
    ("avast", "Avast"),
    ("apple", "Apple"),
    ("icloud", "Apple"),
    ("nvidia", "NVIDIA"),
    ("logitech", "Logitech"),
    # Network (ASN) names that do not look like the company name
    ("as-ssi", "Netflix"),
    ("hetzner", "Hetzner (server hosting)"),
    ("ovh", "OVH (server hosting)"),
    ("digitalocean", "DigitalOcean (server hosting)"),
    ("linode", "Akamai (server hosting)"),
    ("oracle", "Oracle (cloud)"),
    ("telefonica brasil", "Vivo"),
    ("claro", "Claro"),
    ("tim sa", "TIM"),
    ("oi s.a", "Oi"),
]

# Remote port -> what usually happens on it
KNOWN_SERVICES = {
    80: "Unencrypted website",
    443: "Secure connection (HTTPS)",
    53: "Address lookup (DNS)",
    853: "Secure address lookup (DNS)",
    22: "Remote access (SSH)",
    25: "Sending email",
    587: "Sending email",
    465: "Sending email",
    993: "Reading email",
    995: "Reading email",
    3389: "Remote desktop",
    3478: "Voice/video call",
    5222: "Instant messaging",
    5228: "Google notifications",
    27017: "Database",
    5432: "Database",
}


# Well-known tracking and ad domains (a name matches if it is the domain or one of its subdomains).
TRACKER_DOMAINS = {
    "doubleclick.net": "Google (ads)",
    "googlesyndication.com": "Google (ads)",
    "googleadservices.com": "Google (ads)",
    "google-analytics.com": "Google Analytics",
    "googletagmanager.com": "Google Tag Manager",
    "app-measurement.com": "Google (app measurement)",
    "connect.facebook.net": "Meta Pixel",
    "graph.facebook.com": "Meta (tracking)",
    "analytics.tiktok.com": "TikTok Pixel",
    "ads.linkedin.com": "LinkedIn (ads)",
    "px.ads.linkedin.com": "LinkedIn Insight",
    "bat.bing.com": "Microsoft (ads)",
    "clarity.ms": "Microsoft Clarity",
    "scorecardresearch.com": "Comscore",
    "hotjar.com": "Hotjar",
    "hotjar.io": "Hotjar",
    "criteo.com": "Criteo (ads)",
    "criteo.net": "Criteo (ads)",
    "taboola.com": "Taboola (ads)",
    "outbrain.com": "Outbrain (ads)",
    "adnxs.com": "Xandr (ads)",
    "amazon-adsystem.com": "Amazon (ads)",
    "adsrvr.org": "The Trade Desk (ads)",
    "rubiconproject.com": "Magnite (ads)",
    "pubmatic.com": "PubMatic (ads)",
    "openx.net": "OpenX (ads)",
    "casalemedia.com": "Index Exchange (ads)",
    "quantserve.com": "Quantcast",
    "chartbeat.com": "Chartbeat",
    "segment.io": "Segment",
    "segment.com": "Segment",
    "mixpanel.com": "Mixpanel",
    "amplitude.com": "Amplitude",
    "branch.io": "Branch",
    "appsflyer.com": "AppsFlyer",
    "adjust.com": "Adjust",
    "newrelic.com": "New Relic",
    "nr-data.net": "New Relic",
    "sentry.io": "Sentry (error reports)",
    "omtrdc.net": "Adobe Analytics",
    "demdex.net": "Adobe Audience Manager",
    "mc.yandex.ru": "Yandex Metrica",
}


def tracker_for(*names):
    """Tracker name if any of the server names belongs to a tracking domain."""
    for name in names:
        if not name:
            continue
        lowered = name.lower().rstrip(".")
        for domain, label in TRACKER_DOMAINS.items():
            if lowered == domain or lowered.endswith("." + domain):
                return label
    return None


def friendly_app(process_name):
    """Returns (friendly name, category) for the executable."""
    if not process_name:
        return ("System process (protected)", "System")
    known = KNOWN_APPS.get(process_name.lower())
    if known:
        return known
    base = process_name[:-4] if process_name.lower().endswith(".exe") else process_name
    return (base, "Other")


def company_for_host(host):
    """Finds the company that owns the server from its name."""
    if not host:
        return None
    lowered = host.lower()
    for fragment, company in KNOWN_COMPANIES:
        if fragment in lowered:
            return company
    return None


def service_for_port(port, proto="tcp"):
    if proto == "udp" and port == 443:
        return "Secure connection (QUIC)"
    return KNOWN_SERVICES.get(port, f"Port {port}")


def network_kind(ip):
    """'local' for home/office, 'this_pc' for this PC itself, 'internet' for everything else."""
    try:
        addr = ipaddress.ip_address(ip)
    except ValueError:
        return "internet"
    if addr.is_loopback:
        return "this_pc"
    if addr.is_private or addr.is_link_local:
        return "local"
    return "internet"
