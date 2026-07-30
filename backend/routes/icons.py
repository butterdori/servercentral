import re
from pathlib import Path
from fastapi import APIRouter, UploadFile, File, HTTPException

router = APIRouter()

ICON_DIR = Path("/app/data/icons")
ALLOWED = {".png", ".ico", ".svg", ".jpg", ".jpeg", ".webp"}
MAX_BYTES = 2 * 1024 * 1024

def _safe_name(name: str) -> str:
    name = Path(name).name
    name = re.sub(r"[^A-Za-z0-9._-]", "_", name)
    return name or "icon.png"

@router.get("/api/icons")
def list_icons():
    if not ICON_DIR.exists():
        return []
    return sorted(
        f"/icons/{p.name}" for p in ICON_DIR.iterdir()
        if p.is_file() and p.suffix.lower() in ALLOWED
    )

@router.post("/api/icons")
async def upload_icon(file: UploadFile = File(...)):
    name = _safe_name(file.filename or "icon.png")
    if Path(name).suffix.lower() not in ALLOWED:
        raise HTTPException(status_code=400, detail="allowed: png, ico, svg, jpg, webp")
    raw = await file.read()
    if len(raw) > MAX_BYTES:
        raise HTTPException(status_code=400, detail="max size 2MB")
    try:
        ICON_DIR.mkdir(parents=True, exist_ok=True)
        (ICON_DIR / name).write_bytes(raw)
    except OSError as e:
        raise HTTPException(status_code=500, detail=f"cannot write icon: {e}")
    return {"path": f"/icons/{name}"}

@router.delete("/api/icons/{name}")
def delete_icon(name: str):
    target = ICON_DIR / _safe_name(name)
    if not target.exists():
        raise HTTPException(status_code=404, detail="not found")
    try:
        target.unlink()
    except OSError as e:
        raise HTTPException(status_code=500, detail=f"cannot delete: {e}")
    return {"deleted": f"/icons/{name}"}
