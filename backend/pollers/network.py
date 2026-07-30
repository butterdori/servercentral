import httpx

ENDPOINTS = [
    "https://api.ipify.org",
    "https://ifconfig.me/ip",
    "https://icanhazip.com",
]

def read() -> dict:
    last_err = None
    for url in ENDPOINTS:
        try:
            r = httpx.get(url, headers={"User-Agent": "curl/8.0"}, timeout=5)
            r.raise_for_status()
            ip = r.text.strip()
            if ip and len(ip) <= 45 and "<" not in ip:
                return {"ok": True, "public_ip": ip}
            last_err = "unexpected response"
        except Exception as e:
            last_err = str(e)
    return {"ok": False, "error": last_err or "no endpoint reachable"}
