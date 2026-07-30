from fastapi import APIRouter, Request, HTTPException
import config

router = APIRouter()

@router.get("/api/shortcuts")
def list_shortcuts():
    return config.load_shortcuts()

@router.post("/api/shortcuts")
async def add_shortcut(request: Request):
    item = await request.json()
    items = config.load_shortcuts()
    items.append(item)
    config.save_shortcuts(items)
    return items

@router.put("/api/shortcuts/reorder")
async def reorder_shortcuts(request: Request):
    items = await request.json()
    if not isinstance(items, list):
        raise HTTPException(status_code=400, detail="expected a list")
    config.save_shortcuts(items)
    return items

@router.put("/api/shortcuts/{index}")
async def update_shortcut(index: int, request: Request):
    item = await request.json()
    items = config.load_shortcuts()
    if index < 0 or index >= len(items):
        raise HTTPException(status_code=404, detail="not found")
    items[index] = item
    config.save_shortcuts(items)
    return items

@router.delete("/api/shortcuts/{index}")
def delete_shortcut(index: int):
    items = config.load_shortcuts()
    if index < 0 or index >= len(items):
        raise HTTPException(status_code=404, detail="not found")
    items.pop(index)
    config.save_shortcuts(items)
    return items
