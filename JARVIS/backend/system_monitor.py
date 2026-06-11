import json
import os
import platform
import time

try:
    import psutil

    PSUTIL_AVAILABLE = True
except ImportError:
    PSUTIL_AVAILABLE = False


class SystemMonitor:
    def __init__(self):
        self._cache = {}
        self._last_update = 0

    def get_full_report(self) -> dict:
        if not PSUTIL_AVAILABLE:
            return self._simulate_report()

        try:
            cpu_percent = psutil.cpu_percent(interval=0.5)
            cpu_count = psutil.cpu_count()
            memory = psutil.virtual_memory()
            disk = psutil.disk_usage("/")
            net = psutil.net_io_counters()
            boot_time = psutil.boot_time()

            processes = []
            for proc in sorted(
                psutil.process_iter(["name", "cpu_percent", "memory_percent"]),
                key=lambda p: p.info["cpu_percent"] or 0,
                reverse=True,
            )[:8]:
                try:
                    if proc.info["cpu_percent"] and proc.info["cpu_percent"] > 0:
                        processes.append(
                            {
                                "name": proc.info["name"] or "unknown",
                                "cpu": round(proc.info["cpu_percent"] or 0, 1),
                                "memory": round(proc.info["memory_percent"] or 0, 1),
                            }
                        )
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    pass

            return {
                "type": "system_report",
                "cpu": {
                    "percent": cpu_percent,
                    "count": cpu_count,
                    "model": platform.processor() or "Unknown",
                },
                "memory": {
                    "total": memory.total,
                    "available": memory.available,
                    "used": memory.used,
                    "percent": memory.percent,
                },
                "disk": {
                    "total": disk.total,
                    "used": disk.used,
                    "free": disk.free,
                    "percent": disk.percent,
                },
                "network": {
                    "bytes_sent": net.bytes_sent,
                    "bytes_recv": net.bytes_recv,
                },
                "system": {
                    "platform": platform.system(),
                    "release": platform.release(),
                    "hostname": platform.node(),
                    "boot_time": boot_time,
                    "uptime": int(time.time() - boot_time),
                },
                "processes": processes,
            }
        except Exception:
            return self._simulate_report()

    def _simulate_report(self) -> dict:
        import random

        return {
            "type": "system_report",
            "cpu": {
                "percent": round(random.uniform(10, 50), 1),
                "count": os.cpu_count() or 4,
                "model": platform.processor() or "Simulated CPU",
            },
            "memory": {
                "total": 16 * 1024**3,
                "available": 8 * 1024**3,
                "used": 8 * 1024**3,
                "percent": round(random.uniform(30, 60), 1),
            },
            "disk": {
                "total": 512 * 1024**3,
                "used": 215 * 1024**3,
                "free": 297 * 1024**3,
                "percent": 42,
            },
            "network": {
                "bytes_sent": random.randint(1000000, 100000000),
                "bytes_recv": random.randint(1000000, 100000000),
            },
            "system": {
                "platform": platform.system(),
                "release": platform.release(),
                "hostname": platform.node(),
                "boot_time": time.time() - 86400,
                "uptime": 86400,
            },
            "processes": [
                {"name": "System", "cpu": round(random.uniform(1, 5), 1), "memory": 0.5},
                {"name": "V.I.E.R.N.E.S.", "cpu": round(random.uniform(3, 8), 1), "memory": 2.1},
                {"name": "chrome.exe", "cpu": round(random.uniform(5, 15), 1), "memory": 4.3},
                {"name": "code.exe", "cpu": round(random.uniform(2, 6), 1), "memory": 3.8},
                {"name": "explorer.exe", "cpu": round(random.uniform(1, 3), 1), "memory": 1.2},
            ],
        }

    def get_cpu_usage(self) -> float:
        if PSUTIL_AVAILABLE:
            return psutil.cpu_percent(interval=0.1)
        import random
        return random.uniform(10, 50)

    def get_memory_usage(self) -> dict:
        if PSUTIL_AVAILABLE:
            mem = psutil.virtual_memory()
            return {"total": mem.total, "used": mem.used, "percent": mem.percent}
        import random
        return {"total": 16 * 1024**3, "used": 8 * 1024**3, "percent": round(random.uniform(30, 60), 1)}

    def get_process_list(self) -> list:
        if not PSUTIL_AVAILABLE:
            return []

        processes = []
        for proc in sorted(
            psutil.process_iter(["name", "cpu_percent", "memory_percent"]),
            key=lambda p: p.info["cpu_percent"] or 0,
            reverse=True,
        )[:8]:
            try:
                if proc.info["cpu_percent"] and proc.info["cpu_percent"] > 0:
                    processes.append(
                        {
                            "name": proc.info["name"] or "unknown",
                            "cpu": round(proc.info["cpu_percent"] or 0, 1),
                            "memory": round(proc.info["memory_percent"] or 0, 1),
                        }
                    )
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                pass
        return processes
