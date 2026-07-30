import time
import psutil

psutil.PROCFS_PATH = "/host/proc"

def read() -> dict:
    try:
        cpu_pct = psutil.cpu_percent(interval=0.3)
        vm = psutil.virtual_memory()
        boot = psutil.boot_time()
        uptime_sec = int(time.time() - boot)
        load1, load5, load15 = psutil.getloadavg()
        return {
            "ok": True,
            "cpu_pct": round(cpu_pct, 1),
            "mem_used": vm.used,
            "mem_total": vm.total,
            "mem_pct": round(vm.percent, 1),
            "uptime_sec": uptime_sec,
            "loadavg": [round(load1, 2), round(load5, 2), round(load15, 2)],
        }
    except Exception as e:
        return {"ok": False, "error": str(e)}
