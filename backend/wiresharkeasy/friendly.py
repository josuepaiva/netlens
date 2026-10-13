"""Traducoes de nomes tecnicos para algo que um usuario leigo entende."""

import ipaddress

# Executavel -> (nome amigavel, categoria)
KNOWN_APPS = {
    "chrome.exe": ("Google Chrome", "Navegador"),
    "msedge.exe": ("Microsoft Edge", "Navegador"),
    "firefox.exe": ("Firefox", "Navegador"),
    "opera.exe": ("Opera", "Navegador"),
    "brave.exe": ("Brave", "Navegador"),
    "avastbrowser.exe": ("Avast Secure Browser", "Navegador"),
    "spotify.exe": ("Spotify", "Música"),
    "discord.exe": ("Discord", "Conversa"),
    "whatsapp.exe": ("WhatsApp", "Conversa"),
    "telegram.exe": ("Telegram", "Conversa"),
    "teams.exe": ("Microsoft Teams", "Conversa"),
    "ms-teams.exe": ("Microsoft Teams", "Conversa"),
    "zoom.exe": ("Zoom", "Conversa"),
    "slack.exe": ("Slack", "Conversa"),
    "steam.exe": ("Steam", "Jogos"),
    "steamwebhelper.exe": ("Steam", "Jogos"),
    "epicgameslauncher.exe": ("Epic Games", "Jogos"),
    "onedrive.exe": ("OneDrive", "Armazenamento na nuvem"),
    "googledrivefs.exe": ("Google Drive", "Armazenamento na nuvem"),
    "dropbox.exe": ("Dropbox", "Armazenamento na nuvem"),
    "code.exe": ("Visual Studio Code", "Programação"),
    "node.exe": ("Node.js", "Programação"),
    "python.exe": ("Python", "Programação"),
    "git.exe": ("Git", "Programação"),
    "docker desktop.exe": ("Docker Desktop", "Programação"),
    "com.docker.backend.exe": ("Docker Desktop", "Programação"),
    "claude.exe": ("Claude", "Assistente"),
    "svchost.exe": ("Serviço do Windows", "Sistema"),
    "system": ("Sistema Windows", "Sistema"),
    "lsass.exe": ("Segurança do Windows", "Sistema"),
    "searchhost.exe": ("Pesquisa do Windows", "Sistema"),
    "explorer.exe": ("Explorador de Arquivos", "Sistema"),
    "searchapp.exe": ("Pesquisa do Windows", "Sistema"),
    "lockapp.exe": ("Tela de bloqueio do Windows", "Sistema"),
    "msedgewebview2.exe": ("Janela web de aplicativos (Edge WebView)", "Sistema"),
    "vpnsvc.exe": ("Avast SecureLine VPN", "VPN"),
    "aswtoolssvc.exe": ("Avast Antivírus", "Antivírus"),
    "aswengsrv.exe": ("Avast Antivírus", "Antivírus"),
    "nvidia overlay.exe": ("NVIDIA Overlay", "Placa de vídeo"),
    "nvidia share.exe": ("NVIDIA Overlay", "Placa de vídeo"),
    "wireshark.exe": ("Wireshark", "Programação"),
    "wsl.exe": ("Linux no Windows (WSL)", "Programação"),
    "wslservice.exe": ("Linux no Windows (WSL)", "Programação"),
    "msmpeng.exe": ("Windows Defender", "Antivírus"),
    "avastsvc.exe": ("Avast Antivírus", "Antivírus"),
    "avastui.exe": ("Avast Antivírus", "Antivírus"),
    "lghub_agent.exe": ("Logitech G HUB", "Periféricos"),
    "lghub_updater.exe": ("Logitech G HUB", "Periféricos"),
    "nvcontainer.exe": ("NVIDIA", "Placa de vídeo"),
    "nvidia app.exe": ("NVIDIA", "Placa de vídeo"),
}

# Trecho do nome do servidor -> empresa. A ordem importa: o primeiro que bate vence.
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
    ("akamai", "Akamai (rede de entrega de conteúdo)"),
    ("cloudflare", "Cloudflare (rede de entrega de conteúdo)"),
    ("fastly", "Fastly (rede de entrega de conteúdo)"),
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
    # Nomes de redes (ASN) que nao parecem com o nome da empresa
    ("as-ssi", "Netflix"),
    ("hetzner", "Hetzner (hospedagem de servidores)"),
    ("ovh", "OVH (hospedagem de servidores)"),
    ("digitalocean", "DigitalOcean (hospedagem de servidores)"),
    ("linode", "Akamai (hospedagem de servidores)"),
    ("oracle", "Oracle (nuvem)"),
    ("telefonica brasil", "Vivo"),
    ("claro", "Claro"),
    ("tim sa", "TIM"),
    ("oi s.a", "Oi"),
]

# Porta remota -> o que normalmente acontece nela
KNOWN_SERVICES = {
    80: "Site sem criptografia",
    443: "Conexão segura (HTTPS)",
    53: "Busca de endereço (DNS)",
    853: "Busca de endereço segura (DNS)",
    22: "Acesso remoto (SSH)",
    25: "Envio de e-mail",
    587: "Envio de e-mail",
    465: "Envio de e-mail",
    993: "Leitura de e-mail",
    995: "Leitura de e-mail",
    3389: "Área de trabalho remota",
    3478: "Chamada de voz/vídeo",
    5222: "Mensagens instantâneas",
    5228: "Notificações do Google",
    27017: "Banco de dados",
    5432: "Banco de dados",
}


# Dominios de rastreamento e anuncios bem conhecidos (um nome bate se for o dominio ou um subdominio dele).
TRACKER_DOMAINS = {
    "doubleclick.net": "Google (anúncios)",
    "googlesyndication.com": "Google (anúncios)",
    "googleadservices.com": "Google (anúncios)",
    "google-analytics.com": "Google Analytics",
    "googletagmanager.com": "Google Tag Manager",
    "app-measurement.com": "Google (medição de apps)",
    "connect.facebook.net": "Meta Pixel",
    "graph.facebook.com": "Meta (rastreamento)",
    "analytics.tiktok.com": "TikTok Pixel",
    "ads.linkedin.com": "LinkedIn (anúncios)",
    "px.ads.linkedin.com": "LinkedIn Insight",
    "bat.bing.com": "Microsoft (anúncios)",
    "clarity.ms": "Microsoft Clarity",
    "scorecardresearch.com": "Comscore",
    "hotjar.com": "Hotjar",
    "hotjar.io": "Hotjar",
    "criteo.com": "Criteo (anúncios)",
    "criteo.net": "Criteo (anúncios)",
    "taboola.com": "Taboola (anúncios)",
    "outbrain.com": "Outbrain (anúncios)",
    "adnxs.com": "Xandr (anúncios)",
    "amazon-adsystem.com": "Amazon (anúncios)",
    "adsrvr.org": "The Trade Desk (anúncios)",
    "rubiconproject.com": "Magnite (anúncios)",
    "pubmatic.com": "PubMatic (anúncios)",
    "openx.net": "OpenX (anúncios)",
    "casalemedia.com": "Index Exchange (anúncios)",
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
    "sentry.io": "Sentry (relatórios de erro)",
    "omtrdc.net": "Adobe Analytics",
    "demdex.net": "Adobe Audience Manager",
    "mc.yandex.ru": "Yandex Metrica",
}


def tracker_for(*names):
    """Nome do rastreador se algum dos nomes de servidor for de um dominio de rastreamento."""
    for name in names:
        if not name:
            continue
        lowered = name.lower().rstrip(".")
        for domain, label in TRACKER_DOMAINS.items():
            if lowered == domain or lowered.endswith("." + domain):
                return label
    return None


def friendly_app(process_name):
    """Devolve (nome amigavel, categoria) para o executavel."""
    if not process_name:
        return ("Processo do sistema (protegido)", "Sistema")
    known = KNOWN_APPS.get(process_name.lower())
    if known:
        return known
    base = process_name[:-4] if process_name.lower().endswith(".exe") else process_name
    return (base, "Outro")


def company_for_host(host):
    """Descobre a empresa dona do servidor a partir do nome dele."""
    if not host:
        return None
    lowered = host.lower()
    for fragment, company in KNOWN_COMPANIES:
        if fragment in lowered:
            return company
    return None


def service_for_port(port, proto="tcp"):
    if proto == "udp" and port == 443:
        return "Conexão segura (QUIC)"
    return KNOWN_SERVICES.get(port, f"Porta {port}")


def network_kind(ip):
    """'local' para a casa/escritorio, 'este_pc' para o proprio PC, 'internet' para o resto."""
    try:
        addr = ipaddress.ip_address(ip)
    except ValueError:
        return "internet"
    if addr.is_loopback:
        return "este_pc"
    if addr.is_private or addr.is_link_local:
        return "local"
    return "internet"
