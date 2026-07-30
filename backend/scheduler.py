import asyncio
import config
import state
from pollers import containers, network


async def _loop(name: str, interval_key: str, default_sec: int, fn):
    while True:
        interval = default_sec
        try:
            settings = await asyncio.to_thread(config.load_settings)
            interval = settings.get("poll_intervals_sec", {}).get(interval_key, default_sec)
            # pollers block (http, docker socket): keep them off the event loop
            result = await asyncio.to_thread(fn, settings)
            state.set(name, result)
        except asyncio.CancelledError:
            raise
        except Exception as e:
            state.set(name, {"ok": False, "error": str(e)})
        await asyncio.sleep(max(interval, 5))


def start(app):
    tasks = []

    @app.on_event("startup")
    async def _start():
        tasks.append(asyncio.create_task(_loop(
            "containers", "containers", 3600,
            lambda s: containers.read(s.get("containers", {}).get("hidden", [])),
        )))
        tasks.append(asyncio.create_task(_loop(
            "network", "network", 86400, lambda s: network.read(),
        )))

    @app.on_event("shutdown")
    async def _stop():
        for t in tasks:
            t.cancel()
        for t in tasks:
            try:
                await t
            except BaseException:
                pass
        tasks.clear()
