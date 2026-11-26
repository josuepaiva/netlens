"""Windowless launcher used at Windows startup (pythonw.exe start_collector.pyw)."""

import sys
from pathlib import Path

# Windows starts this file from any folder: make sure the package can be found
sys.path.insert(0, str(Path(__file__).resolve().parent))

from netlens.__main__ import main  # noqa: E402

main()
