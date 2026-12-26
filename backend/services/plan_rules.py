"""What the group asked for, and checking an AI plan against it.

Questionnaire answers are stored as {question_id_or_index: answer}. The planner needs them as
readable "question: answer" lines, and a few of them (diet, places to avoid, things to include,
pace) are hard requirements the plan is checked against before it is saved.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Iterable, Optional

SECTIONS = ("activities", "attractions", "restaurants")

# ---------------------------------------------------------------------------
# Answers -> readable preferences
# ---------------------------------------------------------------------------


def _answer_text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, (list, tuple, set)):
        return ", ".join(str(v).strip() for v in value if str(v).strip())
    return str(value).strip()


def answers_for_ai(responses: Iterable[Any], questionnaires: Iterable[Any]) -> list[dict]:
    """One entry per response, its answers as [{question, value}] the AI service can read."""
    questions_by_qid: dict[str, dict[str, str]] = {}
    for q in questionnaires:
        lookup: dict[str, str] = {}
        for idx, question in enumerate(getattr(q, "questions", None) or []):
            text = str(question.get("question_text") or question.get("text") or "").strip()
            if not text:
                continue
            lookup[str(idx)] = text
            if question.get("id"):
                lookup[str(question["id"])] = text
        questions_by_qid[str(q.id)] = lookup

    out = []
    for r in responses:
        lookup = questions_by_qid.get(str(r.questionnaire_id), {})
        answers = []
        for key, value in (r.answers or {}).items():
            text = _answer_text(value)
            if not text:
                continue
            answers.append({"question": lookup.get(str(key), f"Question {key}"), "value": text})
        out.append({
            "participantId": str(r.participant_id),
            "answers": answers,
            "additionalNotes": getattr(r, "additional_notes", None),
        })
    return out


# ---------------------------------------------------------------------------
# Hard requirements
# ---------------------------------------------------------------------------

MEAT = (
    "chicken", "mutton", "lamb", "beef", "pork", "bacon", "ham", "sausage", "steak", "veal", "venison",
    "turkey", "duck", "goat", "keema", "kheema", "laal maas", "lal maas", "rogan josh", "nihari", "haleem",
    "galouti", "seekh", "meat", "fish", "salmon", "tuna", "anchovy", "anchovies", "prawn", "prawns", "shrimp",
    "crab", "lobster", "oyster", "oysters", "squid", "octopus", "calamari", "seafood", "pepperoni",
    "prosciutto", "chorizo", "salami", "foie gras", "brisket", "ribs", "wings",
    # dishes that are meat without saying so
    "english breakfast", "full breakfast", "fry-up", "fry up", "biryani dum gosht", "kebab", "kebabs",
    "roast", "gosht", "murgh", "machli", "macher", "jhinga", "karimeen", "meen", "kozhi",
)
EGG = (
    "egg", "eggs", "omelette", "omelet", "frittata", "anda", "english breakfast", "full breakfast",
    "shakshuka", "benedict", "quiche", "carbonara", "mayonnaise", "mayo", "meringue",
)
DAIRY = ("paneer", "cheese", "ghee", "milk", "lassi", "cream", "yogurt", "yoghurt", "curd", "butter", "kulfi", "rabri")
PORK = ("pork", "bacon", "ham", "prosciutto", "chorizo", "salami", "pepperoni", "lard")
BEEF = ("beef", "steak", "veal", "brisket")

_NOTHING = {"no", "none", "nothing", "n/a", "na", "nope", "nil", "-", "no thanks", "not really", "all good"}
_LEAD = re.compile(
    r"^(?:please\s+)?(?:do\s+not|don'?t|dont|no|avoid|skip|exclude|not|never|without)\s+"
    r"(?:include|including|go\s+to|going\s+to|visit|visiting|take\s+us\s+to|have|plan|add)?\s*",
    re.I,
)


@dataclass
class Requirements:
    diet: set[str] = field(default_factory=set)  # vegetarian, vegan, no_egg, no_pork, no_beef
    avoid: list[str] = field(default_factory=list)
    include: list[str] = field(default_factory=list)
    pace: Optional[str] = None  # relaxed, balanced, fast
    diet_text: list[str] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)

    def empty(self) -> bool:
        return not (self.diet or self.avoid or self.include or self.pace or self.notes)


def _split_phrases(text: str) -> list[str]:
    parts = re.split(r"[,;\n]|\band\b|\bor\b|\.\s", text, flags=re.I)
    phrases = []
    for part in parts:
        p = _LEAD.sub("", part.strip()).strip(" .!\"'")
        p = re.sub(r"\s+please$", "", p, flags=re.I)
        if 3 <= len(p) <= 60 and p.lower() not in _NOTHING:
            phrases.append(p)
    return phrases


def _diet_flags(text: str) -> set[str]:
    t = text.lower()
    flags: set[str] = set()
    if re.search(r"\bvegan\b", t):
        flags |= {"vegan", "vegetarian", "no_egg"}
    if re.search(r"\b(vegetarian|veggie|veg only|pure veg|no meat|jain)\b", t):
        flags.add("vegetarian")
    if re.search(r"\b(no|without|not?\s+eat(?:ing)?|avoid)\s+eggs?\b|\beggless\b|\begg[- ]free\b", t):
        flags.add("no_egg")
    if re.search(r"\bjain\b", t):
        flags.add("no_egg")
    if re.search(r"\b(no|without|avoid)\s+pork\b|\bhalal\b|\bkosher\b", t):
        flags.add("no_pork")
    if re.search(r"\b(no|without|avoid)\s+beef\b", t):
        flags.add("no_beef")
    return flags


def extract_requirements(responses_data: list[dict]) -> Requirements:
    req = Requirements()
    paces = []
    for response in responses_data:
        for answer in response.get("answers", []):
            q = answer.get("question", "").lower()
            v = answer.get("value", "")
            if not v or v.strip().lower() in _NOTHING:
                continue
            if "diet" in q or "food preference" in q:
                req.diet |= _diet_flags(v)
                req.diet_text.append(v)
            elif "avoid" in q:
                req.avoid += _split_phrases(v)
                req.diet |= _diet_flags(v)
            elif "include" in q or "must" in q:
                req.include.append(v)
            elif "pace" in q:
                paces.append(v.lower())
        notes = (response.get("additionalNotes") or "").strip()
        if notes:
            req.notes.append(notes)
            req.diet |= _diet_flags(notes)
    # Strictest pace wins for a group: one relaxed traveller shouldn't be run ragged.
    if any("relax" in p or "slow" in p for p in paces):
        req.pace = "relaxed"
    elif any("balanc" in p or "moderate" in p for p in paces):
        req.pace = "balanced"
    elif any("fast" in p or "as much" in p for p in paces):
        req.pace = "fast"
    req.avoid = list(dict.fromkeys(req.avoid))
    return req


PACE_LIMITS = {"relaxed": (2, 1), "balanced": (3, 2), "fast": (3, 2)}  # (activities, attractions) a day


def requirements_prompt(req: Requirements) -> str:
    """The hard rules, spelled out for the model."""
    if req.empty():
        return ""
    lines = ["NON-NEGOTIABLE GROUP REQUIREMENTS (a plan that breaks any of these is rejected):"]
    if "vegan" in req.diet:
        lines.append("- Every meal must be vegan: no meat, fish, seafood, eggs or dairy. Recommend dishes that are vegan.")
    elif "vegetarian" in req.diet:
        egg = " and no eggs" if "no_egg" in req.diet else ""
        lines.append(f"- Strictly vegetarian food only: no meat, fish or seafood{egg}. Every specialty dish must be vegetarian.")
    elif "no_egg" in req.diet:
        lines.append("- No eggs in any recommended dish.")
    if "no_pork" in req.diet:
        lines.append("- No pork dishes.")
    if "no_beef" in req.diet:
        lines.append("- No beef dishes.")
    for text in req.diet_text:
        lines.append(f"- Food needs in their words: {text}")
    if req.avoid:
        lines.append("- Do NOT include, visit or mention any of these: " + "; ".join(req.avoid))
    for text in req.include:
        lines.append(f"- Must be in the plan, on the date given if one is given: {text}")
    if req.pace in PACE_LIMITS:
        acts, sights = PACE_LIMITS[req.pace]
        lines.append(f"- Pace is {req.pace}: at most {acts} activities and {sights} attractions a day, plus meals.")
    for note in req.notes:
        lines.append(f"- Note from a traveller: {note}")
    lines.append("- On the last day, schedule nothing after the departure to the airport or station.")
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# Checking a plan
# ---------------------------------------------------------------------------


@dataclass
class Violation:
    day: int
    section: str
    index: int
    label: str
    reason: str


def _label(section: str, item: dict) -> str:
    if section == "activities":
        return str(item.get("activity") or item.get("name") or "")
    return str(item.get("name") or "")


def _has_word(text: str, words: Iterable[str]) -> Optional[str]:
    t = text.lower()
    for w in words:
        if re.search(rf"(?<![a-z]){re.escape(w)}(?![a-z])", t):
            # "veg seekh kebab", "eggless cake", "egg-free": the dish says it is fine.
            if re.search(rf"\b(veg|vegetarian|vegan|soy|plant[- ]based|mock|eggless|egg[- ]free|no)\s+{re.escape(w)}", t):
                continue
            return w
    return None


def _banned_food(req: Requirements) -> list[str]:
    words: list[str] = []
    if "vegetarian" in req.diet or "vegan" in req.diet:
        words += MEAT
    if "no_egg" in req.diet:
        words += EGG
    if "vegan" in req.diet:
        words += DAIRY
    if "no_pork" in req.diet:
        words += PORK
    if "no_beef" in req.diet:
        words += BEEF
    return list(dict.fromkeys(words))


def find_violations(schedule: list[dict], req: Requirements) -> list[Violation]:
    banned = _banned_food(req)
    avoid = [a.lower() for a in req.avoid]
    found: list[Violation] = []
    for day_idx, day in enumerate(schedule or []):
        if not isinstance(day, dict):
            continue
        day_no = int(day.get("day") or day_idx + 1)
        for section in SECTIONS:
            for i, item in enumerate(day.get(section) or []):
                if not isinstance(item, dict):
                    continue
                label = _label(section, item)
                hay = " ".join(str(item.get(k) or "") for k in ("name", "activity", "location", "address")).lower()
                hit = next((a for a in avoid if a in hay), None)
                if hit:
                    found.append(Violation(day_no, section, i, label, f"the group asked to avoid “{hit}”"))
                    continue
                if banned:
                    food = " ".join(str(item.get(k) or "") for k in ("specialty", "name", "activity", "cuisine"))
                    word = _has_word(food, banned)
                    if word:
                        found.append(Violation(day_no, section, i, label, f"“{word}” breaks the group's diet"))
    return found


def budget_overrun_prompt(schedule: list[dict], budget: Any, currency: str) -> Optional[str]:
    """A retry instruction when the days' estimates add up to well over the trip budget."""
    try:
        budget = float(budget or 0)
    except (TypeError, ValueError):
        return None
    total = 0.0
    for day in schedule or []:
        value = day.get("estimatedBudget", day.get("estimated_budget")) if isinstance(day, dict) else None
        if isinstance(value, str):
            nums = _NUMBER.findall(value)
            value = float(nums[0].replace(",", "")) if nums else None
        if isinstance(value, (int, float)):
            total += float(value)
    if budget <= 0 or total <= budget * 1.15:
        return None
    return (f"Your previous plan cost about {total:,.0f} {currency}, over the {budget:,.0f} {currency} budget. "
            f"Keep the whole trip within {budget:,.0f} {currency}: cheaper stays and places to eat, free sights, fewer paid tickets.")


def violations_prompt(violations: list[Violation]) -> str:
    lines = ["Your previous plan broke the group's requirements. Replace these with compliant alternatives:"]
    for v in violations[:20]:
        lines.append(f"- Day {v.day}: {v.label} ({v.reason})")
    return "\n".join(lines)


def drop_violations(schedule: list[dict], violations: list[Violation]) -> int:
    """Remove offending entries that survived a retry; restaurants lose only the dish, not the meal."""
    by_key = {(v.day, v.section, v.index): v for v in violations}
    removed = 0
    for day_idx, day in enumerate(schedule or []):
        if not isinstance(day, dict):
            continue
        day_no = int(day.get("day") or day_idx + 1)
        for section in SECTIONS:
            items = day.get(section) or []
            kept = []
            for i, item in enumerate(items):
                v = by_key.get((day_no, section, i))
                if v is None:
                    kept.append(item)
                    continue
                removed += 1
                if section == "restaurants" and "diet" in v.reason:
                    # Keep the meal slot but don't recommend the dish that breaks the diet.
                    item = dict(item)
                    item["specialty"] = ""
                    item["tip"] = "Ask staff which dishes fit your diet."
                    if _has_word(str(item.get("name") or ""), MEAT + EGG):
                        continue
                    kept.append(item)
            day[section] = kept
    return removed


# ---------------------------------------------------------------------------
# Shape fixes: pace and the last day
# ---------------------------------------------------------------------------

_DEPARTURE = re.compile(r"\b(depart|departure|airport|flight|check[- ]?out|head(?:ing)? home|train home|transfer to)\b", re.I)
_MEAL_START = {"breakfast": 8 * 60, "lunch": 12 * 60 + 30, "dinner": 19 * 60}
_SIGHT_START = {"morning": 9 * 60 + 30, "afternoon": 14 * 60, "evening": 18 * 60}


def _minutes(text: Any) -> Optional[int]:
    m = re.match(r"^\s*(\d{1,2}):(\d{2})", str(text or ""))
    if not m:
        return None
    h, mi = int(m.group(1)), int(m.group(2))
    return h * 60 + mi if h < 24 and mi < 60 else None


def _start(section: str, item: dict) -> Optional[int]:
    if section == "activities":
        return _minutes(item.get("time"))
    if section == "restaurants":
        return _MEAL_START.get(str(item.get("meal") or "").lower())
    return _SIGHT_START.get(str(item.get("best_time") or "").lower())


def trim_after_departure(schedule: list[dict]) -> int:
    """On the last day, drop anything that starts after the trip's departure."""
    if not schedule or not isinstance(schedule[-1], dict):
        return 0
    last = schedule[-1]
    leave = None
    for item in last.get("activities") or []:
        if isinstance(item, dict) and _DEPARTURE.search(_label("activities", item)):
            t = _minutes(item.get("time"))
            if t is not None:
                leave = t if leave is None else min(leave, t)
    if leave is None:
        return 0
    removed = 0
    for section in SECTIONS:
        kept = []
        for item in last.get(section) or []:
            start = _start(section, item) if isinstance(item, dict) else None
            is_departure = section == "activities" and isinstance(item, dict) and _DEPARTURE.search(_label(section, item))
            if start is not None and start > leave and not is_departure:
                removed += 1
                continue
            kept.append(item)
        last[section] = kept
    return removed


def apply_pace(schedule: list[dict], pace: Optional[str]) -> int:
    limits = PACE_LIMITS.get(pace or "")
    if not limits:
        return 0
    removed = 0
    for day in schedule or []:
        if not isinstance(day, dict):
            continue
        for section, cap in zip(("activities", "attractions"), limits):
            items = day.get(section) or []
            if len(items) > cap:
                # Keep departures and the earliest items; the end of a relaxed day stays free.
                keep_first = [x for x in items if isinstance(x, dict) and _DEPARTURE.search(_label(section, x))]
                rest = [x for x in items if x not in keep_first]
                day[section] = (rest[: max(cap - len(keep_first), 0)] + keep_first)
                removed += len(items) - len(day[section])
    return removed


# ---------------------------------------------------------------------------
# Money: the model prices in USD, the plan is shown in the trip's currency
# ---------------------------------------------------------------------------

SYMBOLS = {
    "USD": "$", "EUR": "€", "GBP": "£", "INR": "₹", "JPY": "¥", "CNY": "¥", "KRW": "₩", "AUD": "A$",
    "CAD": "C$", "NZD": "NZ$", "SGD": "S$", "HKD": "HK$", "CHF": "CHF ", "AED": "AED ", "THB": "฿",
    "NGN": "₦", "PHP": "₱", "TRY": "₺", "ZAR": "R", "BRL": "R$", "MXN": "MX$", "SEK": "kr ", "IDR": "Rp ",
}
_NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?")


def _round_money(value: float, currency: str) -> float:
    if value <= 0:
        return 0
    step = 1
    if currency in {"INR", "JPY", "KRW", "IDR", "NGN", "PHP", "THB", "TRY", "HUF"}:
        step = 10 if value < 1000 else 50 if value < 10000 else 100
    elif value >= 100:
        step = 5
    return round(value / step) * step


def format_money(value: float, currency: str) -> str:
    v = _round_money(value, currency)
    text = f"{v:,.0f}" if v >= 10 or float(v).is_integer() else f"{v:,.2f}"
    sym = SYMBOLS.get(currency, f"{currency} ")
    return f"{sym}{text}"


def convert_cost_text(text: Any, rate: float, currency: str) -> Any:
    """'$15-25' -> '₹1,250–2,100'; 'Free' stays; numbers become formatted strings."""
    if isinstance(text, (int, float)):
        return format_money(float(text) * rate, currency) if text else "Free"
    if not isinstance(text, str) or not text.strip():
        return text
    s = text.strip()
    if re.search(r"\bfree\b", s, re.I) and not _NUMBER.search(s):
        return "Free"
    nums = [float(n.replace(",", "")) for n in _NUMBER.findall(s)]
    if not nums:
        return s
    tail = ""
    m = re.search(r"\b(per person|pp|each|for two|per couple|per night|per day)\b", s, re.I)
    if m:
        tail = " " + m.group(1).lower()
    if len(nums) >= 2 and re.search(r"\d\s*(?:-|–|to)\s*[$€£₹]?\s*\d", s):
        lo, hi = nums[0] * rate, nums[1] * rate
        sym = SYMBOLS.get(currency, f"{currency} ")
        return f"{sym}{_round_money(lo, currency):,.0f}–{_round_money(hi, currency):,.0f}{tail}"
    return format_money(nums[0] * rate, currency) + tail


def convert_plan_costs(result: dict, rate: float, currency: str) -> None:
    """Convert every USD cost in a generated plan into the trip currency, in place."""
    for day in result.get("daily_schedule") or []:
        if not isinstance(day, dict):
            continue
        for section in SECTIONS:
            for item in day.get(section) or []:
                if isinstance(item, dict) and "cost" in item:
                    item["cost"] = convert_cost_text(item.get("cost"), rate, currency)
        for key in ("estimatedBudget", "estimated_budget"):
            if isinstance(day.get(key), (int, float)):
                day[key] = _round_money(float(day[key]) * rate, currency)
            elif isinstance(day.get(key), str):
                nums = _NUMBER.findall(day[key])
                if nums:
                    day[key] = _round_money(float(nums[0].replace(",", "")) * rate, currency)
    est = result.get("estimated_cost")
    if isinstance(est, dict):
        for k, v in list(est.items()):
            if isinstance(v, bool):
                continue
            if isinstance(v, (int, float)):
                est[k] = _round_money(float(v) * rate, currency)
            elif isinstance(v, str) and k != "currency":
                nums = _NUMBER.findall(v)  # the model often sends "120" or "$120"
                if nums:
                    est[k] = _round_money(float(nums[0].replace(",", "")) * rate, currency)
        est["currency"] = currency
