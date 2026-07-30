from threading import Lock

_lock = Lock()
_store = {
    "proxmox": None,
    "nas": None,
    "containers": None,
    "network": None,
}

def get(key: str):
    with _lock:
        return _store.get(key)

def set(key: str, value):
    with _lock:
        _store[key] = value

def all():
    with _lock:
        return dict(_store)
