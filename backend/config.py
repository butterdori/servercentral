import json
from pathlib import Path
from threading import Lock

DATA_DIR = Path("/app/data")
SETTINGS_FILE = DATA_DIR / "settings.json"
SHORTCUTS_FILE = DATA_DIR / "shortcuts.json"
SETTINGS_EXAMPLE = DATA_DIR / "settings.example.json"
SHORTCUTS_EXAMPLE = DATA_DIR / "shortcuts.example.json"

_lock = Lock()

DEFAULT_SETTINGS = {
    "theme": "nord-light",
    "labels": {"proxmox": "", "nas": ""},
    "sections": {
        "system": True, "board": True, "proxmox": True,
        "nas": True, "storage": True, "containers": True, "network": True,
    },
    "storage": {"paths": [], "devices": []},
    "containers": {"hidden": []},
    "poll_intervals_sec": {"containers": 3600, "network": 86400, "live": 5},
    "proxmox": {"host": "", "node": "", "token_id": "", "token_secret": "", "verify_tls": False},
}
DEFAULT_SHORTCUTS = []


def _ensure(path: Path, example: Path, default):
    if path.exists():
        return
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if example.exists():
        path.write_text(example.read_text())
    else:
        path.write_text(json.dumps(default, indent=2))


def load_settings() -> dict:
    with _lock:
        _ensure(SETTINGS_FILE, SETTINGS_EXAMPLE, DEFAULT_SETTINGS)
        return json.loads(SETTINGS_FILE.read_text())


def save_settings(data: dict) -> None:
    with _lock:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        SETTINGS_FILE.write_text(json.dumps(data, indent=2))


def load_shortcuts() -> list:
    with _lock:
        _ensure(SHORTCUTS_FILE, SHORTCUTS_EXAMPLE, DEFAULT_SHORTCUTS)
        return json.loads(SHORTCUTS_FILE.read_text())


def save_shortcuts(data: list) -> None:
    with _lock:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        SHORTCUTS_FILE.write_text(json.dumps(data, indent=2))


def export_settings_path() -> Path:
    load_settings()  # ensures file exists before it's downloaded
    return SETTINGS_FILE


def import_settings(raw: bytes) -> dict:
    data = json.loads(raw)
    save_settings(data)
    return data
