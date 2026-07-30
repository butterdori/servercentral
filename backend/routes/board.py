import re
from fastapi import APIRouter, Request, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.responses import PlainTextResponse

import boards

router = APIRouter()

NAME_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


def _valid(name: str) -> str:
    if not NAME_RE.match(name):
        raise HTTPException(status_code=400, detail="board name: letters, digits, . _ - only")
    return name


@router.get("/api/board/{name}", response_class=PlainTextResponse)
def read_board(name: str):
    return boards.get_text(_valid(name))


@router.post("/api/board/{name}", response_class=PlainTextResponse)
async def write_board(name: str, request: Request):
    _valid(name)
    ctype = request.headers.get("content-type", "")
    raw = await request.body()

    if ctype.startswith("application/x-www-form-urlencoded"):
        form = await request.form()
        text = form.get("text", "")
    elif ctype.startswith("application/json"):
        data = await request.json()
        text = data.get("text", "") if isinstance(data, dict) else str(data)
    else:
        text = raw.decode("utf-8", errors="replace")

    text = boards.set_text(name, text)
    await boards.broadcast(name, text)
    return text


@router.delete("/api/board/{name}")
def delete_board(name: str):
    boards.delete_text(_valid(name))
    return {"deleted": name}


@router.post("/api/board/{name}/rename")
async def rename_board(name: str, request: Request):
    _valid(name)
    data = await request.json()
    new_name = _valid(str(data.get("new_name", "")))
    if not boards.rename(name, new_name):
        raise HTTPException(status_code=409, detail="a board with that name already has content")
    return {"name": new_name, "text": boards.get_text(new_name)}


@router.get("/api/boards")
def list_boards():
    return [
        {"name": n, "chars": len(boards.get_text(n)), "clients": boards.client_count(n)}
        for n in boards.board_names()
    ]


@router.websocket("/ws/board/{name}")
async def board_socket(websocket: WebSocket, name: str):
    if not NAME_RE.match(name):
        await websocket.close(code=1008)
        return

    await websocket.accept()
    await boards.register(name, websocket)
    try:
        await websocket.send_json({"type": "text", "text": boards.get_text(name)})
        while True:
            msg = await websocket.receive_json()
            if msg.get("type") == "text":
                text = boards.set_text(name, msg.get("text", ""))
                await boards.broadcast(name, text, exclude=websocket)
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        await boards.unregister(name, websocket)
