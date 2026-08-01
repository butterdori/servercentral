import asyncio
import config
import state
from pollers import containers, network, nas_local, proxmox


async def _loop(name, interval_key, default_sec, fn, viewer_gated=False):
    while True:
        interval = default_sec
        try:
            settings = await asyncio.to_thread(config.load_settings)
            interval = settings.get("poll_intervals_sec", {}).get(interval_key, default_sec)
            # viewer-gated pollers idle unless a dashboard was seen recently
            if viewer_gated and not state.viewer_active(max(interval * 3, 15)):
                await asyncio.sleep(interval)
                continue
            result = await asyncio.to_thread(fn, settings)
            state.set(name, result)
        except asyncio.CancelledError:
            raise
        except Exception as e:
            state.set(name, {"ok": False, "error": str(e)})
        await asyncio.sleep(max(interval, 1))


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
        tasks.append(asyncio.create_task(_loop(
            "nas", "live", 5, lambda s: nas_local.read(), viewer_gated=True,
        )))
        tasks.append(asyncio.create_task(_loop(
            "proxmox", "live", 5, lambda s: proxmox.read(s.get("proxmox", {})), viewer_gated=True,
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
