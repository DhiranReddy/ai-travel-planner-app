from types import SimpleNamespace

from backend.services import plan_rules as pr


def _q(qid, questions):
    return SimpleNamespace(id=qid, questions=questions)


def _r(qid, answers, notes=None):
    return SimpleNamespace(questionnaire_id=qid, participant_id="p1", answers=answers, additional_notes=notes)


QUESTIONS = [
    {"question_text": "What pace suits you?"},
    {"question_text": "Any dietary needs or food preferences?"},
    {"question_text": "Any places, events or experiences you want included?"},
    {"question_text": "Anything the plan should avoid?"},
]


def _requirements():
    data = pr.answers_for_ai(
        [_r("q1", {"0": "Relaxed, with lots of downtime", "1": "strict vegetarian, no eggs",
                   "2": "Anniversary dinner on 23 Dec", "3": "do not include Amber Fort"})],
        [_q("q1", QUESTIONS)],
    )
    return data, pr.extract_requirements(data)


def test_answers_are_mapped_to_question_text():
    data, _ = _requirements()
    assert data[0]["answers"][1] == {"question": "Any dietary needs or food preferences?", "value": "strict vegetarian, no eggs"}


def test_requirements_extracted():
    _, req = _requirements()
    assert {"vegetarian", "no_egg"} <= req.diet
    assert req.avoid == ["Amber Fort"]
    assert req.pace == "relaxed"
    assert "Anniversary dinner" in req.include[0]
    text = pr.requirements_prompt(req)
    assert "Amber Fort" in text and "vegetarian" in text and "at most 2 activities" in text


def test_violations_found_and_dropped():
    _, req = _requirements()
    schedule = [{
        "day": 1,
        "activities": [{"time": "09:00", "activity": "Elephant ride at Amber Fort"}, {"time": "15:00", "activity": "City Palace"}],
        "restaurants": [
            {"meal": "Lunch", "name": "Spice Court", "specialty": "Laal Maas (mutton)"},
            {"meal": "Dinner", "name": "Peacock Rooftop", "specialty": "Paneer tikka"},
            {"meal": "Breakfast", "name": "Cafe", "specialty": "Eggless banana cake"},
        ],
        "attractions": [],
    }]
    found = pr.find_violations(schedule, req)
    assert {(v.section, v.index) for v in found} == {("activities", 0), ("restaurants", 0)}
    pr.drop_violations(schedule, found)
    assert [a["activity"] for a in schedule[0]["activities"]] == ["City Palace"]
    assert schedule[0]["restaurants"][0]["specialty"] == ""  # meal kept, dish removed
    assert pr.find_violations(schedule, req) == []


def test_nothing_after_departure_and_pace():
    schedule = [{"day": 1, "activities": [{"time": "09:00", "activity": "A"}, {"time": "11:00", "activity": "B"},
                                          {"time": "15:00", "activity": "C"}],
                 "attractions": [{"name": "X", "best_time": "Morning"}, {"name": "Y", "best_time": "Afternoon"}],
                 "restaurants": []},
                {"day": 2, "activities": [{"time": "10:00", "activity": "Museum"},
                                          {"time": "16:00", "activity": "Departure for Airport"}],
                 "restaurants": [{"meal": "Lunch", "name": "L"}, {"meal": "Dinner", "name": "D"}],
                 "attractions": [{"name": "Z", "best_time": "Evening"}]}]
    assert pr.trim_after_departure(schedule) == 2
    assert [r["name"] for r in schedule[1]["restaurants"]] == ["L"]
    pr.apply_pace(schedule, "relaxed")
    assert len(schedule[0]["activities"]) == 2 and len(schedule[0]["attractions"]) == 1


def test_costs_converted_from_usd():
    result = {"daily_schedule": [{"activities": [{"cost": "$15-25 per person"}, {"cost": "Free"}],
                                  "restaurants": [{"cost": 12}], "estimatedBudget": 100}],
              "estimated_cost": {"total": 300}}
    pr.convert_plan_costs(result, 83.0, "INR")
    day = result["daily_schedule"][0]
    assert day["activities"][0]["cost"] == "₹1,250–2,100 per person"
    assert day["activities"][1]["cost"] == "Free"
    assert day["restaurants"][0]["cost"] == "₹1,000"
    assert day["estimatedBudget"] == 8300
    assert result["estimated_cost"] == {"total": 24900, "currency": "INR"}


def test_string_budget_figures_are_converted_and_english_breakfast_is_not_vegetarian():
    plan = {"daily_schedule": [], "estimated_cost": {"food": "85", "total": "$290", "currency": "USD"}}
    pr.convert_plan_costs(plan, 83.0, "INR")
    assert plan["estimated_cost"]["currency"] == "INR"
    assert plan["estimated_cost"]["food"] > 5000 and plan["estimated_cost"]["total"] > 20000

    req = pr.extract_requirements([{"answers": [{"question": "Any dietary needs?", "value": "Strict vegetarian, no eggs"}]}])
    day = {"restaurants": [{"name": "Cafe Mirror View", "meal": "Breakfast", "specialty": "English breakfast"}]}
    assert pr.find_violations([day], req)


def test_roasts_and_regional_fish_dishes_are_not_vegetarian():
    req = pr.extract_requirements([{"answers": [{"question": "Any dietary needs?", "value": "Vegetarian"}]}])
    for dish in ("Wood-fired Roast", "Karimeen Pollichathu", "Meen Curry"):
        assert pr.find_violations([{"restaurants": [{"name": "X", "specialty": dish}]}], req), dish
    assert not pr.find_violations([{"restaurants": [{"name": "X", "specialty": "Veg Roast with Appam"}]}], req)


def test_only_clock_times_can_overlap():
    from backend.routers.itinerary import _collect_overlap_warnings
    day = {"day": 1, "activities": [{"activity": "Check-in", "time": "09:00"}, {"activity": "Church", "time": "09:30"}],
           "attractions": [{"name": "Waterfall", "best_time": "Late Afternoon"}], "restaurants": [{"name": "Cafe", "meal": "Lunch"}]}
    assert _collect_overlap_warnings([day]) == ["Day 1: 'Church' overlaps with 'Check-in'"]


def test_over_budget_plans_get_a_retry_instruction():
    days = [{"estimatedBudget": 106}, {"estimatedBudget": "$117"}, {"estimatedBudget": 87}]
    assert "over the 181 USD budget" in pr.budget_overrun_prompt(days, 180.7, "USD")
    assert pr.budget_overrun_prompt(days, 300, "USD") is None
    assert pr.budget_overrun_prompt(days, None, "USD") is None
