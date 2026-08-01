from fastapi import APIRouter
import config
import state
from pollers import system, storage

router = APIRouter()

WARMING_UP = {"ok": False, "error": "warming up"}


def proxmox_configured(cfg: dict) -> bool:
    return all(cfg.get(k) for k in ("host", "node", "token_id", "token_secret"))


def resolve_labels(settings: dict, px_cfg: dict) -> dict:
    labels = dict(settings.get("labels", {}) or {})
    if not labels.get("nas"):
        labels["nas"] = system.host_hostname() or "NAS OS"
    if not labels.get("proxmox"):
        labels["proxmox"] = px_cfg.get("node") or px_cfg.get("host") or "proxmox"
    return labels


@router.get("/api/status")
def status():
    state.mark_viewer()
    settings = config.load_settings()
    sections = dict(settings.get("sections", {}))
    px_cfg = settings.get("proxmox", {})

    # hide proxmox entirely when unconfigured
    if not proxmox_configured(px_cfg):
        sections["proxmox"] = False

    result = {
        "sections": sections,
        "labels": resolve_labels(settings, px_cfg),
        "poll_intervals_sec": settings.get("poll_intervals_sec", {}),
    }

    if sections.get("system", True):
        result["system"] = system.read()
    if sections.get("proxmox"):
        result["proxmox"] = state.get("proxmox") or WARMING_UP
    if sections.get("nas", True):
        result["nas"] = state.get("nas") or WARMING_UP
    if sections.get("containers", True):
        result["containers"] = state.get("containers")
    if sections.get("network", True):
        result["network"] = state.get("network")
    return result


@router.get("/api/storage")
def storage_status():
    settings = config.load_settings()
    return storage.read(settings.get("storage", {}))
