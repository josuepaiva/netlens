"""Starts the e2e test server from any folder (Playwright runs from frontend/)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from netlens.e2e_server import main  # noqa: E402

main()
