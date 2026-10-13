"""Inicia o servidor dos testes e2e de qualquer pasta (o Playwright roda a partir de frontend/)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from wiresharkeasy.e2e_server import main  # noqa: E402

main()
