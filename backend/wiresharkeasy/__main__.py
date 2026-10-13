import logging
import sys
from logging.handlers import RotatingFileHandler

import uvicorn

from .ipdb import DATA_DIR

LOG_FILE = DATA_DIR / "collector.log"


def log_to_file(path):
    """Sem janela (pythonw) nao ha terminal: os registros vao para um arquivo que nao cresce sem fim."""
    path.parent.mkdir(parents=True, exist_ok=True)
    handler = RotatingFileHandler(path, maxBytes=1_000_000, backupCount=2, encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    root = logging.getLogger()
    root.addHandler(handler)
    root.setLevel(logging.INFO)
    # A pagina consulta a API a cada 3 s: registrar cada acesso so enche o arquivo
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
    return handler


def main(run=uvicorn.run, headless=None):
    if headless is None:
        headless = sys.stderr is None  # pythonw.exe nao tem terminal
    if headless:
        log_to_file(LOG_FILE)
    # So escuta no proprio PC: os dados de rede nao devem sair dele.
    run(
        "wiresharkeasy.api:create_app",
        factory=True,
        host="127.0.0.1",
        port=8765,
        log_config=None if headless else uvicorn.config.LOGGING_CONFIG,
    )


if __name__ == "__main__":
    main()
