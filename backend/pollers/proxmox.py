import httpx

def read(cfg: dict) -> dict:
    host = cfg.get("host")
    node = cfg.get("node")
    token_id = cfg.get("token_id")
    token_secret = cfg.get("token_secret")
    if not all([host, node, token_id, token_secret]):
        return {"ok": False, "error": "proxmox not configured"}

    url = f"https://{host}:8006/api2/json/nodes/{node}/status"
    headers = {"Authorization": f"PVEAPIToken={token_id}={token_secret}"}
    try:
        r = httpx.get(url, headers=headers, verify=cfg.get("verify_tls", False), timeout=5)
        r.raise_for_status()
        d = r.json()["data"]
        mem = d.get("memory", {})
        return {
            "ok": True,
            "cpu_pct": round(d.get("cpu", 0) * 100, 1),
            "mem_used": mem.get("used"),
            "mem_total": mem.get("total"),
            "mem_pct": round(mem.get("used", 0) / mem.get("total", 1) * 100, 1),
            "uptime_sec": d.get("uptime"),
            "loadavg": [float(x) for x in d.get("loadavg", [0, 0, 0])],
        }
    except Exception as e:
        return {"ok": False, "error": str(e)}
