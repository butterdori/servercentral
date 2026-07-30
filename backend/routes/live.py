from fastapi import APIRouter
import config
from pollers import proxmox, omv_local
from routes.status import proxmox_configured

router = APIRouter()

@router.get("/api/live")
def live():
    settings = config.load_settings()
    sections = settings.get("sections", {})
    px_cfg = settings.get("proxmox", {})
    result = {}
    if sections.get("proxmox", True) and proxmox_configured(px_cfg):
        result["proxmox"] = proxmox.read(px_cfg)
    if sections.get("omv", True):
        result["omv"] = omv_local.read()
    return result
