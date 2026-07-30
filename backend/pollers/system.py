import re
import time
from pathlib import Path

HOST_PROC = Path("/host/proc")
HOST_ETC = Path("/host/etc")

def _looks_like_container_id(v: str) -> bool:
    return len(v) == 12 and all(c in "0123456789abcdef" for c in v.lower())

def host_hostname() -> str:
    # /proc/sys/kernel/hostname is UTS-namespaced: reading it from inside the
    # container returns the container ID even when host /proc is bind-mounted.
    # /etc/hostname is a real file on the host, so it is checked first.
    for p in [HOST_ETC / "hostname", HOST_PROC / "sys/kernel/hostname"]:
        try:
            v = p.read_text().strip()
        except OSError:
            continue
        if v and not _looks_like_container_id(v):
            return v
    return ""

def _os_release() -> str:
    try:
        txt = (HOST_ETC / "os-release").read_text()
        m = re.search(r'^PRETTY_NAME="?([^"\n]+)"?', txt, re.M)
        if m:
            return m.group(1)
    except OSError:
        pass
    return ""

def _kernel() -> str:
    try:
        parts = (HOST_PROC / "version").read_text().split()
        return parts[2] if len(parts) > 2 else ""
    except OSError:
        return ""

def _cpu() -> tuple:
    model, cores = "", 0
    try:
        txt = (HOST_PROC / "cpuinfo").read_text()
        m = re.search(r"^model name\s*:\s*(.+)$", txt, re.M)
        if m:
            model = m.group(1).strip()
        cores = len(re.findall(r"^processor\s*:", txt, re.M))
    except OSError:
        pass
    return model, cores

def _mem_total() -> int:
    try:
        txt = (HOST_PROC / "meminfo").read_text()
        m = re.search(r"^MemTotal:\s+(\d+) kB", txt, re.M)
        if m:
            return int(m.group(1)) * 1024
    except OSError:
        pass
    return 0

def _uptime() -> int:
    try:
        return int(float((HOST_PROC / "uptime").read_text().split()[0]))
    except (OSError, ValueError, IndexError):
        return 0

def _docker_version() -> str:
    try:
        import docker
        return docker.from_env().version().get("Version", "")
    except Exception:
        return ""

def read() -> dict:
    model, cores = _cpu()
    data = {
        "ok": True,
        "hostname": host_hostname(),
        "os": _os_release(),
        "kernel": _kernel(),
        "cpu_model": model,
        "cores": cores,
        "mem_total": _mem_total(),
        "uptime_sec": _uptime(),
        "docker_version": _docker_version(),
    }
    if not any([data["hostname"], data["kernel"], data["cpu_model"]]):
        return {"ok": False, "error": "host /proc not mounted"}
    return data
