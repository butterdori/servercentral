import os

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
import scheduler
from routes import status, live, settings, shortcuts, client, icons, board

os.makedirs("/app/data/icons", exist_ok=True)

app = FastAPI(title="servercentral")

app.include_router(status.router)
app.include_router(live.router)
app.include_router(settings.router)
app.include_router(shortcuts.router)
app.include_router(client.router)
app.include_router(icons.router)
app.include_router(board.router)

scheduler.start(app)

app.mount("/icons", StaticFiles(directory="/app/data/icons"), name="icons")
app.mount("/", StaticFiles(directory="/app/frontend", html=True), name="frontend")
