import docker

def read(hidden: list) -> dict:
    try:
        client = docker.from_env()
        items = []
        for c in client.containers.list(all=True):
            if c.name in hidden:
                continue
            health = None
            state = c.attrs.get("State", {})
            if "Health" in state:
                health = state["Health"].get("Status")
            items.append({
                "name": c.name,
                "state": c.status,
                "status_text": state.get("Status"),
                "started_at": state.get("StartedAt"),
                "finished_at": state.get("FinishedAt"),
                "health": health,
            })
        running = [i for i in items if i["state"] == "running"]
        stopped = [i for i in items if i["state"] != "running"]
        return {"ok": True, "running": running, "stopped": stopped}
    except Exception as e:
        return {"ok": False, "error": str(e)}
