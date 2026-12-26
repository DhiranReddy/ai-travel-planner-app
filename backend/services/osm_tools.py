"""Free OpenStreetMap stand-ins for the Google place search and distance matrix.

Used when no Google Maps key is configured (or Google refuses): Overpass for "restaurants /
museums / cafes near the destination", Nominatim for anything else, and the FOSSGIS OSRM
servers for road distances. Responses keep the Google shapes the app already renders.
"""

from __future__ import annotations

import logging
import re
from typing import Optional

import httpx

from backend.services.place_verification import OVERPASS_URLS, USER_AGENT

# Keywords in a search -> OpenStreetMap tags to look for.
CATEGORIES: list[tuple[tuple[str, ...], list[str]]] = [
    (("restaurant", "restaurants", "food", "dinner", "lunch", "eat", "thali", "dining"), ['["amenity"="restaurant"]']),
    (("cafe", "cafes", "coffee", "breakfast", "bakery", "brunch"), ['["amenity"="cafe"]', '["shop"="bakery"]']),
    (("museum", "museums", "gallery", "galleries", "art"), ['["tourism"="museum"]', '["tourism"="gallery"]']),
    (("park", "parks", "garden", "gardens", "nature"), ['["leisure"="park"]', '["leisure"="garden"]']),
    (("attraction", "attractions", "sights", "sightseeing", "landmark", "landmarks", "fort", "palace", "temple", "monument"),
     ['["tourism"="attraction"]', '["historic"~"castle|fort|monument|palace|memorial"]', '["tourism"="viewpoint"]']),
    (("nightlife", "bar", "bars", "pub", "pubs", "club", "clubs"), ['["amenity"~"bar|pub|nightclub"]']),
    (("hotel", "hotels", "stay", "hostel", "guesthouse"), ['["tourism"~"hotel|hostel|guest_house"]']),
    (("market", "markets", "shopping", "bazaar", "mall"), ['["amenity"="marketplace"]', '["shop"="mall"]']),
]
_DIET = {"vegetarian": "vegetarian", "vegan": "vegan", "halal": "halal"}

logger = logging.getLogger(__name__)

ROUTING = {
    "driving": "https://routing.openstreetmap.de/routed-car",
    "walking": "https://routing.openstreetmap.de/routed-foot",
    "bicycling": "https://routing.openstreetmap.de/routed-bike",
}


def _filters(query: str) -> tuple[list[str], Optional[str]]:
    words = set(re.findall(r"[a-z]+", query.lower()))
    tags: list[str] = []
    for keys, tag_list in CATEGORIES:
        if words & set(keys):
            tags += tag_list
    diet = next((d for w, d in _DIET.items() if w in words), None)
    return tags, diet


def _address(tags: dict) -> str:
    parts = [
        " ".join(filter(None, [tags.get("addr:housenumber"), tags.get("addr:street")])),
        tags.get("addr:suburb") or tags.get("addr:neighbourhood"),
        tags.get("addr:city"),
    ]
    return ", ".join(p for p in parts if p)


def _place(name: str, lat: float, lon: float, tags: dict, address: str = "") -> dict:
    kind = tags.get("cuisine") or tags.get("amenity") or tags.get("tourism") or tags.get("leisure") or tags.get("historic") or ""
    return {
        "name": name,
        "address": address or _address(tags),
        "formatted_address": address or _address(tags),
        "kind": kind.replace("_", " ").replace(";", ", "),
        "opening_hours": tags.get("opening_hours"),
        "website": tags.get("website") or tags.get("contact:website"),
        "geometry": {"location": {"lat": lat, "lng": lon}},
        "map_url": f"https://www.openstreetmap.org/?mlat={lat}&mlon={lon}#map=18/{lat}/{lon}",
        "source": "OpenStreetMap",
    }


async def _overpass(query: str) -> list[dict]:
    last: Exception = RuntimeError("no Overpass endpoint")
    async with httpx.AsyncClient(timeout=9.0, headers={"User-Agent": USER_AGENT}) as client:
        for url in OVERPASS_URLS:
            try:
                r = await client.post(url, data={"data": query})
                r.raise_for_status()
                return r.json().get("elements", [])
            except Exception as exc:
                last = exc
    raise last


async def search_places(query: str, near: Optional[str], geocode, nominatim_search, radius_m: int = 5000) -> dict:
    """Places matching `query` around the trip destination `near` (a place name)."""
    center = await geocode(near) if near else None
    tags, diet = _filters(query)
    results: list[dict] = []
    if center and center[0] is not None and tags:
        lat, lon = center
        radius = max(1000, min(radius_m, 15000))
        diet_filter = f'["diet:{diet}"~"yes|only"]' if diet else ""
        lines = [f'nwr(around:{radius},{lat},{lon}){t}["name"]{diet_filter};' for t in tags]
        if diet:  # cuisine=vegetarian is the other common tagging
            lines += [f'nwr(around:{radius},{lat},{lon}){t}["name"]["cuisine"~"{diet}",i];' for t in tags]
        q = "[out:json][timeout:8];(\n" + "\n".join(lines) + "\n);out tags center 40;"
        try:
            elements = await _overpass(q)
        except Exception as exc:
            logger.warning("[SEARCH_PLACES] Overpass unavailable (%r); trying a text search", exc)
            elements = []  # Overpass is often busy; the text search below still answers.
        for el in elements:
            t = el.get("tags") or {}
            plat = el.get("lat") or (el.get("center") or {}).get("lat")
            plon = el.get("lon") or (el.get("center") or {}).get("lon")
            if t.get("name") and plat is not None:
                results.append(_place(t.get("name:en") or t["name"], plat, plon, t))
    if not results:
        texts = [query if not near or near.lower() in query.lower() else f"{query} in {near}"]
        if diet:  # "vegetarian restaurants in Jaipur" often finds nothing; "restaurants in Jaipur" does
            plain = re.sub(rf"\b{diet}\b", "", query, flags=re.I).strip()
            if plain:
                texts.append(plain if not near or near.lower() in plain.lower() else f"{plain} in {near}")
        rows: list = []
        for text in texts:
            rows = await nominatim_search({"q": text, "format": "jsonv2", "limit": 15, "addressdetails": 1, "extratags": 1}) or []
            if rows:
                break
        for row in rows:
            name = row.get("name") or (row.get("display_name") or "").split(",")[0]
            if not name:
                continue
            addr = ", ".join((row.get("display_name") or "").split(", ")[1:4])
            results.append(_place(name, float(row["lat"]), float(row["lon"]), row.get("extratags") or {}, addr))
    # One entry per name; Overpass returns a node and a building for many places.
    seen, unique = set(), []
    for p in results:
        key = p["name"].lower()
        if key not in seen:
            seen.add(key)
            unique.append(p)
    return {"status": "OK" if unique else "ZERO_RESULTS", "results": unique[:20], "source": "OpenStreetMap"}


def _km_text(meters: float) -> str:
    return f"{meters / 1000:.1f} km" if meters >= 1000 else f"{round(meters / 10) * 10:.0f} m"


def _duration_text(seconds: float) -> str:
    minutes = max(1, round(seconds / 60))
    if minutes < 60:
        return f"{minutes} min"
    h, m = divmod(minutes, 60)
    return f"{h} h {m} min" if m else f"{h} h"


async def distance_matrix(origins: list[str], destinations: list[str], mode: str, geocode) -> dict:
    """Road distance and time between every origin and destination, Google's response shape."""
    names = list(dict.fromkeys(origins + destinations))
    coords: dict[str, Optional[tuple[float, float]]] = {}
    for name in names:
        c = await geocode(name)
        coords[name] = c if c and c[0] is not None else None

    note = None
    profile = mode
    if mode not in ROUTING:
        profile = "driving"
        note = "Public transport times aren't available. Showing road distance and driving time instead."

    found = [n for n in names if coords[n]]
    table: dict[tuple[str, str], tuple[float, float]] = {}
    if found:
        idx = {n: i for i, n in enumerate(found)}
        path = ";".join(f"{coords[n][1]},{coords[n][0]}" for n in found)
        src = ";".join(str(idx[o]) for o in origins if o in idx)
        dst = ";".join(str(idx[d]) for d in destinations if d in idx)
        if src and dst:
            async with httpx.AsyncClient(timeout=15.0, headers={"User-Agent": USER_AGENT}) as client:
                r = await client.get(
                    f"{ROUTING[profile]}/table/v1/driving/{path}",
                    params={"sources": src, "destinations": dst, "annotations": "distance,duration"},
                )
                r.raise_for_status()
                data = r.json()
            src_names = [o for o in origins if o in idx]
            dst_names = [d for d in destinations if d in idx]
            for i, o in enumerate(src_names):
                for j, d in enumerate(dst_names):
                    dist = (data.get("distances") or [[None]])[i][j]
                    dur = (data.get("durations") or [[None]])[i][j]
                    if dist is not None and dur is not None:
                        table[(o, d)] = (dist, dur)

    rows = []
    for o in origins:
        elements = []
        for d in destinations:
            hit = table.get((o, d))
            if hit:
                dist, dur = hit
                elements.append({
                    "status": "OK",
                    "distance": {"text": _km_text(dist), "value": round(dist)},
                    "duration": {"text": _duration_text(dur), "value": round(dur)},
                })
            else:
                elements.append({"status": "NOT_FOUND" if not (coords.get(o) and coords.get(d)) else "ZERO_RESULTS"})
        rows.append({"elements": elements})
    return {
        "status": "OK",
        "origin_addresses": origins,
        "destination_addresses": destinations,
        "rows": rows,
        "note": note,
        "source": "OpenStreetMap",
    }
