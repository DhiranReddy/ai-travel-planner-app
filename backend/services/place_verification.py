"""Check an itinerary's restaurants and sights against OpenStreetMap before showing it.

A place is flagged when OSM says it has shut for good (only a `disused:`/`was:` name is
left, or it is marked disused/vacant/ended), or when its `opening_hours` say it is shut on
the day, or at the time, the plan puts it. A place OSM doesn't know about, or whose hours
are written in a form we don't read, is kept: OSM coverage is patchy and absence isn't
evidence of closure.
"""

import asyncio
import logging
import re
import unicodedata
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, Iterable, List, Optional, Tuple

import httpx

logger = logging.getLogger(__name__)

OVERPASS_URLS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
)
USER_AGENT = "WandrAI-Travel-Planner/1.0"
SEARCH_RADIUS_M = 20_000
OVERPASS_TIMEOUT_S = 8.0
VERIFY_BUDGET_S = 35.0

DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MEAL_MINUTES = {"breakfast": 8 * 60 + 30, "brunch": 11 * 60, "lunch": 13 * 60, "dinner": 20 * 60}
PART_OF_DAY_MINUTES = {"morning": 10 * 60, "afternoon": 14 * 60 + 30, "evening": 18 * 60, "night": 21 * 60}


# ---------------------------------------------------------------- opening_hours

_TIME = r"(\d{1,2}):(\d{2})"
_SPAN = re.compile(rf"^{_TIME}\s*-\s*{_TIME}\+?$|^{_TIME}\+$")
_DAY_PART = re.compile(r"^(Mo|Tu|We|Th|Fr|Sa|Su)(?:\s*-\s*(Mo|Tu|We|Th|Fr|Sa|Su))?$")


def _parse_days(selector: str) -> Optional[set[int]]:
    days: set[int] = set()
    for part in selector.split(","):
        part = part.strip()
        if part == "PH":  # public holidays: not modelled, ignore the token
            continue
        m = _DAY_PART.match(part)
        if not m:
            return None
        a = DAYS.index(m.group(1))
        b = DAYS.index(m.group(2)) if m.group(2) else a
        i = a
        while True:
            days.add(i)
            if i == b:
                break
            i = (i + 1) % 7
    return days


def _parse_spans(text: str) -> Optional[List[Tuple[int, int]]]:
    spans = []
    for part in text.split(","):
        m = _SPAN.match(part.strip())
        if not m:
            return None
        if m.group(5) is not None:  # "18:00+" open end
            spans.append((int(m.group(5)) * 60 + int(m.group(6)), 24 * 60))
            continue
        start = int(m.group(1)) * 60 + int(m.group(2))
        end = int(m.group(3)) * 60 + int(m.group(4))
        spans.append((start, end))
    return spans


def parse_opening_hours(spec: str) -> Optional[Dict[int, List[Tuple[int, int]]]]:
    """Weekday (0=Mon) -> open spans in minutes, for the common subset of the OSM syntax.

    Returns None for anything outside that subset (months, week numbers, dates, comments),
    so callers can treat the hours as unknown rather than guess.
    """
    parsed = _parse_week(spec)
    if parsed is None:
        return None
    own, spill = parsed
    return {d: own[d] + spill[d] for d in range(7)}


def _parse_week(spec: str):
    """(own, spill): each day's own spans, and the after-midnight tail of the day before."""
    spec = (spec or "").strip()
    if not spec:
        return None
    if spec == "24/7":
        return {d: [(0, 24 * 60)] for d in range(7)}, {d: [] for d in range(7)}
    week: Dict[int, List[Tuple[int, int]]] = {d: [] for d in range(7)}
    spill: Dict[int, List[Tuple[int, int]]] = {d: [] for d in range(7)}
    for rule in filter(None, (r.strip() for r in spec.split(";"))):
        days: set[int] = set(range(7))
        body = rule
        m = re.match(r"^([A-Za-z ,\-]+?)\s+(?=\d|off|closed|24/7)", rule)
        if m:
            parsed = _parse_days(m.group(1))
            if parsed is None:
                return None
            days, body = parsed, rule[m.end():].strip()
        elif re.match(r"^(Mo|Tu|We|Th|Fr|Sa|Su)", rule):
            return None
        if body in ("off", "closed"):
            spans: List[Tuple[int, int]] = []
        elif body == "24/7":
            spans = [(0, 24 * 60)]
        else:
            spans = _parse_spans(body)
            if spans is None:
                return None
        for d in days:  # a later rule replaces earlier ones for the days it names
            week[d] = []
            spill[(d + 1) % 7] = []
        for start, end in spans:
            for d in days:
                if end <= start:  # past midnight
                    week[d].append((start, 24 * 60))
                    spill[(d + 1) % 7].append((0, end))
                else:
                    week[d].append((start, end))
    return week, spill


def closed_reason(spec: str, day: date, minute: Optional[int]) -> Optional[str]:
    """Why a place with these hours is shut at that day/time, or None if open or unknown."""
    parsed = _parse_week(spec)
    if parsed is None:
        return None
    own, spill = parsed[0][day.weekday()], parsed[1][day.weekday()]
    if minute is not None and any(start <= minute < end for start, end in own + spill):
        return None
    if not own:  # only last night's tail (if anything) falls on this day
        return f"closed on {DAY_NAMES[day.weekday()]}s"
    if minute is None:
        return None
    hours = ", ".join(f"{s // 60:02d}:{s % 60:02d}-{e // 60:02d}:{e % 60:02d}" for s, e in own)
    return f"only open {hours} on {DAY_NAMES[day.weekday()]}s"


# ---------------------------------------------------------------- matching places


def normalize(name: str) -> str:
    text = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode().lower()
    text = re.sub(r"\(.*?\)", " ", text)
    text = re.sub(r"[^a-z0-9]+", " ", text)
    return " ".join(text.split())


_LIFECYCLE = ("disused:", "was:", "abandoned:", "demolished:", "removed:", "razed:")
_NAME_KEYS = ("name", "name:en", "official_name", "alt_name")


def _element_names(tags: Dict[str, str]) -> Tuple[set[str], set[str]]:
    live = {normalize(tags[k]) for k in _NAME_KEYS if tags.get(k)}
    gone = {normalize(v) for k, v in tags.items() if k.startswith(_LIFECYCLE) and k.endswith(":name")}
    return live, gone


def _shut_for_good(tags: Dict[str, str], today: date) -> bool:
    if tags.get("disused") == "yes" or tags.get("abandoned") == "yes":
        return True
    if tags.get("shop") == "vacant" or tags.get("amenity") == "vacant":
        return True
    if (tags.get("opening_hours") or "").strip().lower() in ("closed", "off"):
        return True
    end = tags.get("end_date", "")
    if re.match(r"^\d{4}(-\d{2}(-\d{2})?)?$", end) and end <= today.isoformat():
        return True
    return False


@dataclass
class PlaceStatus:
    permanently_closed: bool = False
    opening_hours: Optional[str] = None


def summarize_matches(elements: Iterable[Dict[str, Any]], today: date) -> Dict[str, PlaceStatus]:
    """Normalized name -> what OSM says, preferring any live match over a closed one."""
    live: Dict[str, PlaceStatus] = {}
    gone: set[str] = set()
    for element in elements:
        tags = element.get("tags") or {}
        names, old_names = _element_names(tags)
        shut = _shut_for_good(tags, today)
        for n in names:
            if shut:
                gone.add(n)
                continue
            status = live.setdefault(n, PlaceStatus())
            status.opening_hours = status.opening_hours or tags.get("opening_hours")
        gone |= old_names
    result = dict(live)
    for n in gone - set(live):
        result[n] = PlaceStatus(permanently_closed=True)
    return result


# ---------------------------------------------------------------- itinerary


@dataclass
class Flag:
    day: int
    kind: str  # "restaurants" | "attractions"
    index: int
    name: str
    reason: str


@dataclass
class Verification:
    flags: List[Flag] = field(default_factory=list)
    checked: int = 0
    found: int = 0

    def instructions(self) -> str:
        if not self.flags:
            return ""
        lines = [f"- {f.name} (day {f.day}): {f.reason}" for f in self.flags]
        return (
            "OpenStreetMap shows these recommendations are closed when the plan sends people "
            "there. Replace each with a different place that is open at that time, or move it "
            "to a day and time it is open:\n" + "\n".join(lines)
        )


def _day_date(day: Dict[str, Any], trip_start: date) -> date:
    raw = day.get("date")
    if raw:
        try:
            return date.fromisoformat(str(raw)[:10])
        except ValueError:
            pass
    try:
        return trip_start + timedelta(days=int(day.get("day", 1)) - 1)
    except (TypeError, ValueError):
        return trip_start


def _planned_minute(label: Any) -> Optional[int]:
    text = str(label or "").lower()
    m = re.search(r"(\d{1,2}):(\d{2})", text)
    if m:
        return int(m.group(1)) * 60 + int(m.group(2))
    for word, minute in {**MEAL_MINUTES, **PART_OF_DAY_MINUTES}.items():
        if word in text:
            return minute
    return None


def _stops(schedule: List[Dict[str, Any]]):
    for day in schedule or []:
        if not isinstance(day, dict):
            continue
        for kind, time_key in (("restaurants", "meal"), ("attractions", "best_time")):
            for i, item in enumerate(day.get(kind) or []):
                if isinstance(item, dict) and item.get("name"):
                    yield day, kind, i, item, item.get(time_key)


def _ere_safe(text: str) -> str:
    """Name as an Overpass regex: metacharacters (and quotes) become `.`, so no escaping."""
    return re.sub(r'[.^$*+?()\[\]{}|\\"]', ".", text)


def _overpass_query(lat: float, lon: float, names: List[str]) -> str:
    pattern = "^(" + "|".join(_ere_safe(n) for n in names) + ")$"
    keys = "^(name|name:en|disused:name|was:name|abandoned:name)$"
    return (
        "[out:json][timeout:10];\n"
        f'nwr(around:{SEARCH_RADIUS_M},{lat},{lon})[~"{keys}"~"{pattern}",i];\n'
        "out tags center;"
    )


async def _overpass(lat: float, lon: float, names: List[str]) -> List[Dict[str, Any]]:
    """Ask the main Overpass instance, then a mirror if it is busy or down."""
    query = _overpass_query(lat, lon, names)
    last_error: Exception = RuntimeError("no Overpass endpoint")
    async with httpx.AsyncClient(timeout=OVERPASS_TIMEOUT_S, headers={"User-Agent": USER_AGENT}) as client:
        for url in OVERPASS_URLS:
            try:
                response = await client.post(url, data={"data": query})
                response.raise_for_status()
                return response.json().get("elements", [])
            except Exception as exc:  # busy (429/502/504), HTML error page, timeout
                last_error = exc
    raise last_error


def _search_names(items: List[Dict[str, Any]]) -> List[str]:
    names = set()
    for item in items:
        raw = str(item["name"]).strip()
        names.add(re.sub(r"\s*\(.*?\)\s*", " ", raw).strip())
    return sorted(n for n in names if n)


async def _before(deadline: float, awaitable):
    """Await within what's left of the budget; None if it runs out (the work is cancelled)."""
    left = deadline - asyncio.get_running_loop().time()
    if left <= 0:
        if asyncio.iscoroutine(awaitable):
            awaitable.close()
        return None
    try:
        return await asyncio.wait_for(awaitable, left)
    except asyncio.TimeoutError:
        return None


async def _nominatim_elements(search, names: List[str], points, deadline: float) -> List[Dict[str, Any]]:
    """Fallback when Overpass is busy: look names up one by one (Nominatim allows 1/s)
    inside a box around the destinations, until the time runs out."""
    pad = 0.3
    lats, lons = [p[0] for p in points], [p[1] for p in points]
    viewbox = f"{min(lons) - pad},{max(lats) + pad},{max(lons) + pad},{min(lats) - pad}"
    elements: List[Dict[str, Any]] = []
    loop = asyncio.get_running_loop()
    for name in names:
        if loop.time() > deadline:
            break
        rows = await _before(deadline, search({
            "q": name, "format": "jsonv2", "extratags": 1, "limit": 3,
            "viewbox": viewbox, "bounded": 1,
        }))
        for row in rows or []:
            if normalize(row.get("name") or "") == normalize(name):
                elements.append({"tags": {**(row.get("extratags") or {}), "name": row["name"]}})
    return elements


async def verify_schedule(
    schedule: List[Dict[str, Any]],
    destinations: List[str],
    trip_start: date,
    geocode,
    search=None,
    today: Optional[date] = None,
    budget_s: float = VERIFY_BUDGET_S,
) -> Verification:
    """Flag restaurants/attractions OSM says are shut.

    `geocode(query)` -> (lat, lon) | (None, None) | None; `search(params)` -> Nominatim rows,
    used one name at a time when Overpass can't answer.
    """
    loop = asyncio.get_running_loop()
    deadline = loop.time() + budget_s - 2
    today = today or datetime.now(timezone.utc).date()
    stops = list(_stops(schedule))
    result = Verification(checked=len(stops))
    if not stops:
        return result
    names = _search_names([s[3] for s in stops])
    points = []
    for destination in [d for d in destinations if d][:3]:
        point = await _before(deadline, geocode(destination))
        if point and point[0] is not None:
            points.append(point)
    elements: List[Dict[str, Any]] = []
    try:
        for lat, lon in points:
            found = await _before(deadline, _overpass(lat, lon, names))
            if found is None:
                raise TimeoutError("Overpass took too long")
            elements += found
    except Exception as exc:
        logger.info(f"[PLACE_VERIFY] Overpass unavailable ({exc!r}); checking names one by one")
        if search is None or not points:
            raise
        elements = await _nominatim_elements(search, names, points, deadline)
    known = summarize_matches(elements, today)
    for day, kind, index, item, when in stops:
        status = known.get(normalize(item["name"]))
        if status is None:
            continue
        result.found += 1
        if status.permanently_closed:
            reason = "permanently closed"
        elif status.opening_hours:
            item["opening_hours"] = status.opening_hours
            reason = closed_reason(status.opening_hours, _day_date(day, trip_start), _planned_minute(when))
        else:
            reason = None
        if reason:
            result.flags.append(Flag(int(day.get("day") or 0), kind, index, item["name"], reason))
    return result


def drop_flagged(schedule: List[Dict[str, Any]], verification: Verification) -> int:
    """Remove flagged stops in place; returns how many went."""
    doomed: Dict[Tuple[int, str], set[int]] = {}
    for f in verification.flags:
        doomed.setdefault((f.day, f.kind), set()).add(f.index)
    removed = 0
    for day in schedule or []:
        for kind in ("restaurants", "attractions"):
            gone = doomed.get((int(day.get("day") or 0), kind))
            if gone and isinstance(day.get(kind), list):
                before = len(day[kind])
                day[kind] = [item for i, item in enumerate(day[kind]) if i not in gone]
                removed += before - len(day[kind])
    return removed


async def safe_verify(schedule, destinations, trip_start, geocode, search=None) -> Optional[Verification]:
    """verify_schedule within VERIFY_BUDGET_S; None if OSM couldn't be reached in time."""
    try:
        return await asyncio.wait_for(
            verify_schedule(schedule, destinations, trip_start, geocode, search), VERIFY_BUDGET_S + 3
        )
    except Exception as exc:
        logger.warning(f"[PLACE_VERIFY] skipped: {exc!r}")
        return None
