from fastapi import APIRouter, Request

router = APIRouter()

def classify(ip: str) -> str:
    if not ip:
        return "unknown"
    if ip.startswith("100."):
        return "tailscale"
    if ip.startswith("10."):
        return "lan"
    if ip.startswith("192.168.") or ip.startswith("172."):
        return "lan"
    return "other"

@router.get("/api/client")
def client_info(request: Request):
    xff = request.headers.get("x-forwarded-for", "")
    chain = [p.strip() for p in xff.split(",") if p.strip()]
    direct = request.client.host if request.client else ""

    candidates = chain + ([direct] if direct else [])
    source = "unknown"
    matched = ""
    for ip in candidates:
        c = classify(ip)
        if c in ("tailscale", "lan"):
            source = c
            matched = ip
            break
    if source == "unknown" and candidates:
        matched = candidates[0]
        source = classify(matched)

    return {
        "source": source,
        "ip": matched,
        "chain": chain,
        "direct": direct,
    }
