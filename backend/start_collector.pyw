"""Lancador sem janela usado na inicializacao do Windows (pythonw.exe start_collector.pyw)."""

import sys
from pathlib import Path

# O Windows inicia este arquivo de qualquer pasta: garante que o pacote seja encontrado
sys.path.insert(0, str(Path(__file__).resolve().parent))

from wiresharkeasy.__main__ import main  # noqa: E402

main()
