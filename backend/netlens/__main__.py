import logging
import sys
from logging.handlers import RotatingFileHandler

import uvicorn

from .ipdb import DATA_DIR

LOG_FILE = DATA_DIR / "collector.log"


def log_to_file(path):
    """Without a window (pythonw) there is no terminal: logs go to a file that does not grow forever."""
    path.parent.mkdir(parents=True, exist_ok=True)
    handler = RotatingFileHandler(path, maxBytes=1_000_000, backupCount=2, encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    root = logging.getLogger()
    root.addHandler(handler)
    root.setLevel(logging.INFO)
    # The page polls the API every 3 s: logging every request just fills the file
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
    return handler


def main(run=uvicorn.run, headless=None):
    if headless is None:
        headless = sys.stderr is None  # pythonw.exe has no terminal
    if headless:
        log_to_file(LOG_FILE)
    # Listen on this PC only: network data must not leave it.
    run(
        "netlens.api:create_app",
        factory=True,
        host="127.0.0.1",
        port=8765,
        log_config=None if headless else uvicorn.config.LOGGING_CONFIG,
    )


if __name__ == "__main__":
    main()
