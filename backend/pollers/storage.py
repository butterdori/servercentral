import shutil

def _entry(item: dict) -> dict:
    label = item.get("label")
    path = item.get("path")
    try:
        usage = shutil.disk_usage(path)
        pct = round(usage.used / usage.total * 100, 1)
        return {
            "ok": True,
            "label": label,
            "path": path,
            "total": usage.total,
            "used": usage.used,
            "free": usage.free,
            "pct": pct,
        }
    except Exception as e:
        return {"ok": False, "label": label, "path": path, "error": str(e)}

def read(storage_cfg: dict) -> dict:
    paths = [_entry(p) for p in storage_cfg.get("paths", [])]
    devices = [_entry(d) for d in storage_cfg.get("devices", [])]
    return {"paths": paths, "devices": devices}
