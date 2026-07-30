import json
import shutil
from pathlib import Path
from threading import Lock

DATA_DIR = Path("/app/data")
SETTINGS_FILE = DATA_DIR / "settings.json"
SHORTCUTS_FILE = DATA_DIR / "shortcuts.json"

_lock = Lock()

def load_settings() -> dict:
    with _lock:
        return json.loads(SETTINGS_FILE.read_text())

def save_settings(data: dict) -> None:
    with _lock:
        SETTINGS_FILE.write_text(json.dumps(data, indent=2))

def load_shortcuts() -> list:
    with _lock:
        return json.loads(SHORTCUTS_FILE.read_text())

def save_shortcuts(data: list) -> None:
    with _lock:
        SHORTCUTS_FILE.write_text(json.dumps(data, indent=2))

def export_settings_path() -> Path:
    return SETTINGS_FILE

def import_settings(raw: bytes) -> dict:
    data = json.loads(raw)
    save_settings(data)
    return data
