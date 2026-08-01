import time
from threading import Lock

_lock = Lock()
_store = {
    "proxmox": None,
    "nas": None,
    "containers": None,
    "network": None,
}
_last_seen = 0.0


def get(key: str):
    with _lock:
        return _store.get(key)


def set(key: str, value):
    with _lock:
        _store[key] = value


def all():
    with _lock:
        return dict(_store)


def mark_viewer():
    global _last_seen
    with _lock:
        _last_seen = time.time()


def viewer_active(window_sec: float) -> bool:
    with _lock:
        return (time.time() - _last_seen) <= window_sec
