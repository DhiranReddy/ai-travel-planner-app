import asyncio
from datetime import date

from backend.services import place_verification as pv

MONDAY = date(2027, 5, 17)
SUNDAY = date(2027, 5, 16)


def test_opening_hours_common_forms():
    spec = "Mo-Fr 12:00-15:00,19:00-23:00; Sa 19:00-23:30; Su off"
    assert pv.closed_reason(spec, MONDAY, 13 * 60) is None
    assert pv.closed_reason(spec, MONDAY, 20 * 60) is None
    assert "only open" in pv.closed_reason(spec, MONDAY, 17 * 60)
    assert pv.closed_reason(spec, SUNDAY, 20 * 60) == "closed on Sundays"
    assert pv.closed_reason("24/7", SUNDAY, 3 * 60) is None


def test_past_midnight_and_later_rules_override():
    assert pv.closed_reason("Mo-Su 18:00-02:00", MONDAY, 60) is None  # Sunday night spill
    assert pv.closed_reason("Mo-Su 10:00-18:00; Mo off", MONDAY, 11 * 60) == "closed on Mondays"


def test_unreadable_hours_are_unknown_not_closed():
    for spec in ("Jan-Mar Mo-Fr 10:00-12:00", "by appointment", "Mo-Fr 09:00-18:00, Sa 10:00-14:00"):
        assert pv.closed_reason(spec, MONDAY, 11 * 60) is None


def test_live_match_beats_closed_branch_and_lifecycle_names_count():
    today = date(2026, 12, 1)
    elements = [
        {"tags": {"name": "Café Uno", "disused": "yes"}},
        {"tags": {"name": "Cafe Uno", "opening_hours": "Mo-Su 08:00-20:00"}},
        {"tags": {"was:name": "Old Tavern", "shop": "vacant"}},
        {"tags": {"name": "Gone Bar", "end_date": "2025-06"}},
    ]
    known = pv.summarize_matches(elements, today)
    assert not known["cafe uno"].permanently_closed
    assert known["old tavern"].permanently_closed
    assert known["gone bar"].permanently_closed


def test_verify_and_drop(monkeypatch):
    async def fake_overpass(lat, lon, names):
        return [
            {"tags": {"name": "Old Tavern", "disused": "yes"}},
            {"tags": {"name": "Museu X", "opening_hours": "Tu-Su 10:00-18:00; Mo off"}},
            {"tags": {"name": "Tasca Y", "opening_hours": "Mo-Su 12:00-23:00"}},
        ]

    async def geocode(query):
        return (38.7, -9.1)

    monkeypatch.setattr(pv, "_overpass", fake_overpass)
    schedule = [{
        "day": 1, "date": MONDAY.isoformat(),
        "restaurants": [{"meal": "Dinner", "name": "Old Tavern"}, {"meal": "Lunch", "name": "Tasca Y"},
                        {"meal": "Dinner", "name": "Unknown Spot"}],
        "attractions": [{"name": "Museu X", "best_time": "Morning"}],
    }]
    check = asyncio.run(pv.verify_schedule(schedule, ["Lisbon"], MONDAY, geocode))
    assert {(f.name, f.reason) for f in check.flags} == {
        ("Old Tavern", "permanently closed"), ("Museu X", "closed on Mondays"),
    }
    assert "Museu X" in check.instructions()
    assert pv.drop_flagged(schedule, check) == 2
    assert [r["name"] for r in schedule[0]["restaurants"]] == ["Tasca Y", "Unknown Spot"]
    assert schedule[0]["attractions"] == []
    assert schedule[0]["restaurants"][0]["opening_hours"] == "Mo-Su 12:00-23:00"


def test_falls_back_to_nominatim_when_overpass_is_busy(monkeypatch):
    async def busy(lat, lon, names):
        raise RuntimeError("502 at capacity")

    async def geocode(query):
        return (38.7, -9.1)

    seen = []

    async def search(params):
        seen.append(params["q"])
        if params["q"] == "Museu Z":
            return [{"name": "Museu Z", "extratags": {"opening_hours": "closed"}}]
        return []

    monkeypatch.setattr(pv, "_overpass", busy)
    schedule = [{"day": 1, "attractions": [{"name": "Museu Z", "best_time": "Morning"}],
                 "restaurants": [{"meal": "Lunch", "name": "Tasca W"}]}]
    check = asyncio.run(pv.verify_schedule(schedule, ["Lisbon"], MONDAY, geocode, search))
    assert sorted(seen) == ["Museu Z", "Tasca W"]
    assert [(f.name, f.reason) for f in check.flags] == [("Museu Z", "permanently closed")]


def test_late_night_tail_does_not_count_as_open_day():
    spec = "Tu-Su 12:00-00:30"
    assert pv.closed_reason(spec, MONDAY, 20 * 60) == "closed on Mondays"
    assert pv.closed_reason(spec, MONDAY, 10) is None  # Sunday's service still running
    assert pv.closed_reason(spec, MONDAY, None) == "closed on Mondays"
