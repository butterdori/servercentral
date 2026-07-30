from fastapi import APIRouter, Request, Response
from fastapi.responses import FileResponse
import config

router = APIRouter()

@router.get("/api/settings")
def get_settings():
    return config.load_settings()

@router.put("/api/settings")
async def put_settings(request: Request):
    data = await request.json()
    config.save_settings(data)
    return data

@router.get("/api/settings/export")
def export_settings():
    return FileResponse(config.export_settings_path(), filename="settings.json")

@router.post("/api/settings/import")
async def import_settings(request: Request):
    raw = await request.body()
    return config.import_settings(raw)
