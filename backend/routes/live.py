from fastapi import APIRouter
import config
import state
from routes.status import proxmox_configured, WARMING_UP

router = APIRouter()


@router.get("/api/live")
def live():
    state.mark_viewer()
    settings = config.load_settings()
    sections = settings.get("sections", {})
    px_cfg = settings.get("proxmox", {})
    result = {}
    if sections.get("proxmox", True) and proxmox_configured(px_cfg):
        result["proxmox"] = state.get("proxmox") or WARMING_UP
    if sections.get("nas", True):
        result["nas"] = state.get("nas") or WARMING_UP
    return result
