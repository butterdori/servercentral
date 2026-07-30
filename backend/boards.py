import asyncio
from collections import defaultdict

DEFAULT_BOARD = "main"
MAX_CHARS = 200_000

_texts = defaultdict(str)
_conns = defaultdict(set)
_lock = asyncio.Lock()


def get_text(name: str) -> str:
    return _texts[name]


def set_text(name: str, text: str) -> str:
    if len(text) > MAX_CHARS:
        text = text[:MAX_CHARS]
    _texts[name] = text
    return text


def board_names() -> list:
    return sorted(n for n in _texts if _texts[n])


def client_count(name: str) -> int:
    return len(_conns[name])


async def register(name: str, ws) -> None:
    async with _lock:
        _conns[name].add(ws)


async def unregister(name: str, ws) -> None:
    async with _lock:
        _conns[name].discard(ws)


async def broadcast(name: str, text: str, exclude=None) -> None:
    async with _lock:
        targets = [ws for ws in _conns[name] if ws is not exclude]
    dead = []
    for ws in targets:
        try:
            await ws.send_json({"type": "text", "text": text})
        except Exception:
            dead.append(ws)
    if dead:
        async with _lock:
            for ws in dead:
                _conns[name].discard(ws)
