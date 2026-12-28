"""Live progress of plans being written, by trip id: the day themes the model has written so far.

The API reads it through GET /api/progress/{trip_id} so the app can show each day as it is
written instead of a timer. In memory: one process writes and reads it.
"""
import re
import threading
import time
from typing import Dict, List, Optional

_THEME = re.compile(r'"theme"\s*:\s*"((?:[^"\\]|\\.){1,160})"')
_KEEP_S = 15 * 60
_lock = threading.Lock()
_progress: Dict[str, dict] = {}


def themes_in(text: str) -> List[str]:
    """Day themes in a partly written plan, in order."""
    return [t.replace('\\"', '"') for t in _THEME.findall(text)]


def start(trip_id: Optional[str], total_days: int) -> None:
    if not trip_id:
        return
    now = time.time()
    with _lock:
        for key in [k for k, v in _progress.items() if now - v["updated"] > _KEEP_S]:
            del _progress[key]
        # A second pass within minutes is the API asking for a fixed plan: say so, don't just restart.
        previous = _progress.get(trip_id)
        rounds = previous["round"] + 1 if previous and now - previous["updated"] < 300 else 1
        _progress[trip_id] = {"total_days": total_days, "days": [], "round": rounds, "updated": now}


def update(trip_id: Optional[str], text: str) -> None:
    if not trip_id:
        return
    days = themes_in(text)
    with _lock:
        entry = _progress.get(trip_id)
        if entry and len(days) != len(entry["days"]):
            entry["days"] = days
            entry["updated"] = time.time()


def get(trip_id: str) -> Optional[dict]:
    with _lock:
        entry = _progress.get(trip_id)
        return {"total_days": entry["total_days"], "days": list(entry["days"]), "round": entry["round"]} if entry else None


if __name__ == "__main__":
    partial = '{"dailyPlan": [{"day": 1, "theme": "Heritage \\"Walk\\"", "activities": []}, {"day": 2, "theme": "Spice Tr'
    assert themes_in(partial) == ['Heritage "Walk"'], themes_in(partial)
    start("t1", 3); update("t1", partial)
    assert get("t1") == {"total_days": 3, "days": ['Heritage "Walk"'], "round": 1}
    start("t1", 3)
    assert get("t1")["round"] == 2 and get("t1")["days"] == []
    print("progress ok")
