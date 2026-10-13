import logging

import pytest

from wiresharkeasy import __main__ as entry
from wiresharkeasy.autostart import VALUE_NAME, main, startup_command


class FakeRegistry:
    def __init__(self):
        self.values = {}

    def get(self, name):
        return self.values.get(name)

    def set(self, name, value):
        self.values[name] = value

    def delete(self, name):
        return self.values.pop(name, None) is not None


def run(args, registry, command_factory=lambda: '"pythonw.exe" "start_collector.pyw"'):
    lines = []
    code = main(args, registry=registry, command_factory=command_factory, out=lines.append)
    return code, lines


def test_install_status_uninstall_cycle():
    registry = FakeRegistry()

    assert run(["status"], registry) == (0, ["Desativado."])

    code, lines = run(["install"], registry)
    assert code == 0
    assert registry.values[VALUE_NAME] == '"pythonw.exe" "start_collector.pyw"'
    assert "iniciar junto com o Windows" in lines[0]

    assert run(["status"], registry) == (0, ['Ativado: "pythonw.exe" "start_collector.pyw"'])

    assert run(["uninstall"], registry) == (0, ["O coletor não vai mais iniciar com o Windows."])
    assert VALUE_NAME not in registry.values


def test_uninstall_when_not_installed():
    assert run(["uninstall"], FakeRegistry()) == (0, ["Já estava desativado."])


@pytest.mark.parametrize("args", [[], ["ligar"], ["install", "extra"]])
def test_invalid_usage(args):
    code, lines = run(args, FakeRegistry())
    assert code == 2
    assert lines[0].startswith("Uso:")


def test_install_fails_cleanly_without_pythonw():
    def missing():
        raise FileNotFoundError("pythonw.exe não encontrado")

    registry = FakeRegistry()
    code, lines = run(["install"], registry, command_factory=missing)
    assert code == 1
    assert "pythonw.exe não encontrado" in lines[0]
    assert registry.values == {}


def test_startup_command_points_to_pythonw_and_launcher(tmp_path):
    (tmp_path / "python.exe").touch()
    (tmp_path / "pythonw.exe").touch()
    launcher = tmp_path / "start_collector.pyw"
    launcher.touch()

    command = startup_command(tmp_path / "python.exe", launcher)
    assert command == f'"{tmp_path / "pythonw.exe"}" "{launcher}"'


def test_startup_command_requires_both_files(tmp_path):
    (tmp_path / "pythonw.exe").touch()
    with pytest.raises(FileNotFoundError, match="Lançador"):
        startup_command(tmp_path / "python.exe", tmp_path / "nao-existe.pyw")
    with pytest.raises(FileNotFoundError, match="pythonw"):
        startup_command(tmp_path / "outra" / "python.exe", tmp_path / "x.pyw")


def test_launcher_file_exists_next_to_the_package():
    assert startup_command().endswith('start_collector.pyw"')


# --- entrada do coletor ---


def test_headless_run_logs_to_a_file(tmp_path, monkeypatch):
    monkeypatch.setattr(entry, "LOG_FILE", tmp_path / "data" / "collector.log")
    calls = []
    root = logging.getLogger()
    before = list(root.handlers)
    try:
        entry.main(run=lambda *a, **kw: calls.append(kw), headless=True)
        logging.getLogger("teste").info("coletor iniciado")
        logging.getLogger("uvicorn.access").info("GET /api/snapshot 200")
        for handler in root.handlers:
            handler.flush()
    finally:
        for handler in root.handlers[len(before):]:
            handler.close()
            root.removeHandler(handler)
        logging.getLogger("uvicorn.access").setLevel(logging.NOTSET)

    assert calls[0]["log_config"] is None
    assert (calls[0]["host"], calls[0]["port"]) == ("127.0.0.1", 8765)
    log = (tmp_path / "data" / "collector.log").read_text(encoding="utf-8")
    assert "coletor iniciado" in log
    assert "GET /api/snapshot" not in log


def test_terminal_run_keeps_uvicorn_logging():
    calls = []
    entry.main(run=lambda *a, **kw: calls.append(kw), headless=False)
    assert calls[0]["log_config"] is not None
    assert calls[0]["factory"] is True
