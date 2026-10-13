"""Regras simples que transformam o resumo da rede em avisos em portugues claro.

Cada alerta tem um id estavel (regra + programa), para a interface lembrar quais o
usuario ja viu, e um nivel: "info" < "atencao" < "perigo".
"""

from .usage import ENDED_APP

MB = 1024 * 1024
LEVELS = {"info": 0, "atencao": 1, "perigo": 2}

UNKNOWN_UPLOAD_WARN = 10 * MB
UNKNOWN_UPLOAD_DANGER = 100 * MB
UNKNOWN_UPLOAD_RATE = 1 * MB  # por segundo
UNIDENTIFIED_UPLOAD = 1 * MB
KNOWN_HEAVY_UPLOAD = 200 * MB
SUSPICIOUS_FOLDER_UPLOAD = 1 * MB

# Pastas onde programas instalados normalmente nao ficam, mas virus costumam ficar
SUSPICIOUS_FOLDERS = [
    ("\\appdata\\local\\temp\\", "de arquivos temporários"),
    ("\\windows\\temp\\", "de arquivos temporários do Windows"),
    ("\\downloads\\", "Downloads"),
    ("\\$recycle.bin\\", "Lixeira"),
    ("\\users\\public\\", "Pública do Windows"),
]


def apply_alerts(snapshot):
    """Acrescenta snapshot["alerts"] e o nivel de alerta de cada programa."""
    alerts = []
    for app in snapshot["apps"]:
        app_alerts = [alert for rule in RULES if (alert := rule(app))]
        app["alert_level"] = max((a["level"] for a in app_alerts), key=LEVELS.get, default=None)
        alerts.extend(app_alerts)
    alerts.sort(key=lambda a: (-LEVELS[a["level"]], a["app"].lower(), a["id"]))
    snapshot["alerts"] = alerts
    return snapshot


def _alert(rule, app, level, title, message, advice):
    return {
        "id": f"{rule}:{app['name']}",
        "level": level,
        "app": app["name"],
        "title": title,
        "message": message,
        "advice": advice,
    }


def suspicious_folder(app):
    path = (app.get("path") or "").lower()
    folder = next((label for fragment, label in SUSPICIOUS_FOLDERS if fragment in path), None)
    if not folder:
        return None
    sending = app["sent"] >= SUSPICIOUS_FOLDER_UPLOAD
    return _alert(
        "pasta-suspeita",
        app,
        "perigo" if sending else "atencao",
        f"{app['name']} está rodando da pasta {folder}",
        (
            "Programas instalados normalmente ficam em \"Arquivos de Programas\". "
            f"Este roda da pasta {folder} e está usando a internet"
            + (f" (já enviou {human_bytes(app['sent'])})" if sending else "")
            + ". É um lugar comum para vírus se esconderem."
        ),
        f"Se você não reconhece esse programa, feche-o e rode uma verificação com o antivírus. "
        f"Arquivo: {app['path']}",
    )


def unknown_upload(app):
    if app["category"] != "Outro" or app["name"] == ENDED_APP[0]:
        return None
    sent, rate = app["sent"], app["sent_rate"]
    if sent >= UNKNOWN_UPLOAD_DANGER:
        level = "perigo"
    elif sent >= UNKNOWN_UPLOAD_WARN or rate >= UNKNOWN_UPLOAD_RATE:
        level = "atencao"
    else:
        return None
    sending_now = f" e está enviando {human_bytes(rate)}/s agora" if rate >= UNKNOWN_UPLOAD_RATE else ""
    return _alert(
        "envio-desconhecido",
        app,
        level,
        f"Programa desconhecido enviando dados: {app['name']}",
        f"{app['name']} já enviou {human_bytes(sent)} para a internet{sending_now}, "
        f"para {_who(app)}.",
        "Se você não sabe o que é esse programa, pesquise o nome dele ou feche-o. "
        "Programas de backup, jogos online e chamadas de vídeo também enviam bastante dado.",
    )


def unidentified_upload(app):
    sent = sum(
        d["sent"] for d in app["destinations"] if d["network"] == "internet" and d["company"] is None
    )
    if sent < UNIDENTIFIED_UPLOAD:
        return None
    return _alert(
        "servidor-desconhecido",
        app,
        "atencao",
        f"{app['name']} enviou dados para servidores não identificados",
        f"{human_bytes(sent)} foram para servidores sem nome nem empresa conhecida.",
        "Abra o programa na lista para ver os endereços. Se o envio continuar e você não "
        "reconhecer o programa, feche-o e rode o antivírus.",
    )


def known_heavy_upload(app):
    if app["category"] == "Outro" or app["sent"] < KNOWN_HEAVY_UPLOAD or app["sent"] <= app["received"]:
        return None
    return _alert(
        "envio-grande",
        app,
        "info",
        f"{app['name']} enviou bastante dado",
        f"Já foram {human_bytes(app['sent'])} enviados, mais do que recebidos.",
        "É normal em backup, armazenamento na nuvem e chamadas de vídeo. Se não for o caso, "
        "vale conferir as configurações do programa.",
    )


def trackers(app):
    labels = sorted({d["tracker"] for d in app["destinations"] if d.get("tracker")})
    if not labels:
        return None
    count = f"{len(labels)} rastreador" + ("es" if len(labels) > 1 else "")
    return _alert(
        "rastreadores",
        app,
        "info",
        f"{app['name']} conversou com {count}",
        f"Rastreadores de anúncios e de uso: {', '.join(labels)}.",
        "Eles registram o que você faz para mostrar anúncios e medir audiência. "
        "Um bloqueador de anúncios no navegador (como o uBlock Origin) reduz isso.",
    )


RULES = [suspicious_folder, unknown_upload, unidentified_upload, known_heavy_upload, trackers]


def _who(app):
    companies = []
    for d in app["destinations"]:
        name = d["company"] or d.get("site") or d.get("host") or "servidores não identificados"
        if name not in companies:
            companies.append(name)
    if not companies:
        return "destinos desconhecidos"
    if len(companies) > 3:
        return f"{', '.join(companies[:3])} e mais {len(companies) - 3}"
    return ", ".join(companies)


def human_bytes(value):
    """1536 -> '1,5 KB' (mesmo formato do formatBytes da interface)."""
    units = ["B", "KB", "MB", "GB", "TB"]
    unit = 0
    while value >= 1024 and unit < len(units) - 1:
        value /= 1024
        unit += 1
    text = f"{value:.0f}" if unit == 0 or value >= 100 else f"{value:.1f}".rstrip("0").rstrip(".")
    return f"{text.replace('.', ',')} {units[unit]}"
