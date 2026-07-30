import asyncio
import config
import state
from pollers import containers, network

async def _loop(name: str, interval_key: str, default_sec: int, fn):
    while True:
        settings = config.load_settings()
        interval = settings.get("poll_intervals_sec", {}).get(interval_key, default_sec)
        try:
            state.set(name, fn(settings))
        except Exception as e:
            state.set(name, {"ok": False, "error": str(e)})
        await asyncio.sleep(interval)

def start(app):
    @app.on_event("startup")
    async def _start():
        asyncio.create_task(_loop("containers", "containers", 3600,
                                   lambda s: containers.read(s.get("containers", {}).get("hidden", []))))
        asyncio.create_task(_loop("network", "network", 86400, lambda s: network.read()))
