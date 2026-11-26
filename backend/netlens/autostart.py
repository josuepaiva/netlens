"""Turns starting the collector with Windows on/off (the user's Run key, no administrator needed).

Usage: python -m netlens.autostart install | uninstall | status
"""

import sys
from pathlib import Path

RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
VALUE_NAME = "NetLens"
LAUNCHER = Path(__file__).resolve().parents[1] / "start_collector.pyw"


class WindowsRegistry:
    """Minimal access to HKCU\\...\\Run. Isolated here so tests can use a fake registry."""

    def __init__(self):
        import winreg

        self._winreg = winreg

    def get(self, name):
        w = self._winreg
        try:
            with w.OpenKey(w.HKEY_CURRENT_USER, RUN_KEY) as key:
                return w.QueryValueEx(key, name)[0]
        except FileNotFoundError:
            return None

    def set(self, name, value):
        w = self._winreg
        with w.CreateKey(w.HKEY_CURRENT_USER, RUN_KEY) as key:
            w.SetValueEx(key, name, 0, w.REG_SZ, value)

    def delete(self, name):
        w = self._winreg
        try:
            with w.OpenKey(w.HKEY_CURRENT_USER, RUN_KEY, 0, w.KEY_SET_VALUE) as key:
                w.DeleteValue(key, name)
            return True
        except FileNotFoundError:
            return False


def startup_command(python=Path(sys.executable), launcher=LAUNCHER):
    """pythonw.exe (windowless Python) from the same environment, running the collector launcher."""
    pythonw = Path(python).with_name("pythonw.exe")
    if not pythonw.is_file():
        raise FileNotFoundError(f"pythonw.exe not found next to {python}")
    if not Path(launcher).is_file():
        raise FileNotFoundError(f"Collector launcher not found: {launcher}")
    return f'"{pythonw}" "{launcher}"'


def install(registry, command):
    registry.set(VALUE_NAME, command)


def uninstall(registry):
    return registry.delete(VALUE_NAME)


def status(registry):
    return registry.get(VALUE_NAME)


def main(argv=None, registry=None, command_factory=startup_command, out=print):
    args = sys.argv[1:] if argv is None else argv
    if len(args) != 1 or args[0] not in ("install", "uninstall", "status"):
        out("Usage: python -m netlens.autostart install | uninstall | status")
        return 2
    registry = registry or WindowsRegistry()
    action = args[0]
    if action == "install":
        try:
            command = command_factory()
        except FileNotFoundError as exc:
            out(f"Could not enable: {exc}")
            return 1
        install(registry, command)
        out("The collector will start with Windows (no window).")
        out(f"Registered command: {command}")
        return 0
    if action == "uninstall":
        out("The collector will no longer start with Windows." if uninstall(registry) else "It was already disabled.")
        return 0
    current = status(registry)
    out(f"Enabled: {current}" if current else "Disabled.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
