"""
Itinerary router - handles all itinerary-related endpoints (MongoDB/Beanie)
"""

from fastapi import APIRouter, Depends, HTTPException, status, Body, Request

from backend.utils.rate_limiter import limiter, get_rate_limit
from typing import List, Optional, Dict, Any
from bson import ObjectId
from bson.errors import InvalidId
from pydantic import BaseModel
from datetime import datetime
import asyncio
import re
import time

from backend.models.itinerary import Itinerary
from backend.models.trip import Trip
from backend.models.participant import Participant, ParticipantStatus
from backend.models.group_vote import GroupVote
from backend.models.questionnaire import QuestionnaireResponse, Questionnaire
from backend.schemas.itinerary import ItineraryResponse
from backend.services.ai_client import ai_client
from backend.services.place_verification import VERIFY_BUDGET_S, drop_flagged, safe_verify
from backend.services import plan_rules
from backend.services.currency_service import currency_service
from backend.routers.trip import _owner_currency
from backend.dependencies.auth import get_current_user
from backend.models.user import User
from backend.utils.logging_config import logger

router = APIRouter()

MAX_ITINERARY_VERSIONS_PER_DAY = 2
# Trips are unlimited, so the AI budget is also capped per trip owner across all their trips.
MAX_ITINERARY_VERSIONS_PER_OWNER_PER_DAY = 10


async def _get_trip_with_access(trip_id: str, user: User, owner_only: bool = False) -> Trip:
    """Load the trip after checking owner or accepted collaborator access."""
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid trip ID format") from exc
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.owner_id == str(user.id):
        return trip
    if not owner_only:
        participant = await Participant.find_one({
            "trip_id": str(trip.id),
            "user_id": str(user.id),
            "status": ParticipantStatus.ACCEPTED.value,
        })
        if participant:
            return trip
    raise HTTPException(status_code=403, detail="You do not have access to this trip")


async def _get_itinerary_with_access(itinerary_id: str, user: User, owner_only: bool = False):
    try:
        itinerary = await Itinerary.get(ObjectId(itinerary_id))
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid itinerary ID format") from exc
    if not itinerary:
        raise HTTPException(status_code=404, detail="Itinerary not found")
    trip = await _get_trip_with_access(itinerary.trip_id, user, owner_only=owner_only)
    return itinerary, trip


async def _enforce_daily_itinerary_version_limit(trip: Trip) -> None:
    """Limit new itinerary versions per trip, and per trip owner, each UTC day."""
    day_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    count_today = await Itinerary.find(
        {"trip_id": str(trip.id), "created_at": {"$gte": day_start}},
    ).count()
    if count_today >= MAX_ITINERARY_VERSIONS_PER_DAY:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Daily itinerary version limit reached. You can create up to {MAX_ITINERARY_VERSIONS_PER_DAY} versions per day.",
        )

    owner_trip_ids = [str(t.id) for t in await Trip.find({"owner_id": trip.owner_id}).to_list()]
    owner_count = await Itinerary.find(
        {"trip_id": {"$in": owner_trip_ids}, "created_at": {"$gte": day_start}},
    ).count()
    if owner_count >= MAX_ITINERARY_VERSIONS_PER_OWNER_PER_DAY:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Daily AI limit reached: up to {MAX_ITINERARY_VERSIONS_PER_OWNER_PER_DAY} itinerary versions a day across your trips. Try again tomorrow.",
        )


async def _build_group_voting_context(trip_id: str) -> Dict[str, Any]:
    """Collect poll winners and poll breakdown to guide AI itinerary generation."""
    polls = await GroupVote.find({"trip_id": trip_id}).sort("-created_at").to_list()

    winners_by_category: Dict[str, Dict[str, Any]] = {}
    poll_summaries: List[Dict[str, Any]] = []

    for poll in polls:
        options = [
            {
                "optionId": option.option_id,
                "label": option.label,
                "voteCount": len(option.voter_ids),
            }
            for option in poll.options
        ]

        poll_summaries.append(
            {
                "pollId": str(poll.id),
                "title": poll.title,
                "category": poll.category.value if hasattr(poll.category, "value") else str(poll.category),
                "isClosed": poll.is_closed,
                "winnerOptionId": poll.winner_option_id,
                "winnerLabel": poll.winner_label,
                "totalVotes": poll.total_votes(),
                "options": options,
            }
        )

        category_key = poll.category.value if hasattr(poll.category, "value") else str(poll.category)
        if poll.is_closed and poll.winner_label and category_key not in winners_by_category:
            winners_by_category[category_key] = {
                "winnerOptionId": poll.winner_option_id,
                "winnerLabel": poll.winner_label,
            }

    return {
        "winnersByCategory": winners_by_category,
        "polls": poll_summaries,
    }


class GenerateItineraryRequest(BaseModel):
    """Request schema for generating itinerary"""
    optimization_criteria: Optional[str] = None
    additional_instructions: Optional[str] = None


class OptimizeItineraryRequest(BaseModel):
    """Request schema for optimizing itinerary"""
    feedback: str
    optimization_type: str  # 'cheaper', 'faster', 'child-friendly', etc.


class PackingListRequest(BaseModel):
    """Request schema for generating a packing list"""
    itinerary_id: Optional[str] = None  # optional: include itinerary context


class UpdateScheduleRequest(BaseModel):
    """Request schema for updating an itinerary daily schedule"""
    daily_schedule: List[Dict[str, Any]]


class UpdateScheduleResponse(BaseModel):
    """Response schema for itinerary schedule updates"""
    message: str
    overlap_warnings: List[str]
    itinerary: ItineraryResponse


def _time_to_minutes(time_text: str) -> Optional[int]:
    """Parse HH:MM into minutes from midnight."""
    if not time_text or not isinstance(time_text, str):
        return None
    try:
        hours, minutes = time_text.strip().split(":", 1)
        h = int(hours)
        m = int(minutes)
        if h < 0 or h > 23 or m < 0 or m > 59:
            return None
        return h * 60 + m
    except Exception:
        return None


def _duration_to_minutes(duration_text: Optional[str], default_minutes: int) -> int:
    """Best-effort parsing for durations such as '2h', '90 min', '1.5 hours'."""
    if not duration_text or not isinstance(duration_text, str):
        return default_minutes

    text = duration_text.lower()
    hour_match = re.search(r"(\d+(?:\.\d+)?)\s*(h|hr|hour)", text)
    minute_match = re.search(r"(\d+)\s*(m|min|minute)", text)

    total = 0
    if hour_match:
        total += int(float(hour_match.group(1)) * 60)
    if minute_match:
        total += int(minute_match.group(1))

    return total if total > 0 else default_minutes


def _event_start_minutes(day: Dict[str, Any], section: str, item: Dict[str, Any]) -> Optional[int]:
    """Resolve start minute for day events by source section."""
    if section == "activities":
        return _time_to_minutes(item.get("time", ""))

    if section == "restaurants":
        meal = item.get("meal", "")
        meal_map = {
            "breakfast": 8 * 60,
            "lunch": 12 * 60 + 30,
            "dinner": 19 * 60,
        }
        return meal_map.get(str(meal).lower(), 12 * 60)

    if section == "attractions":
        best_time = str(item.get("best_time", "")).lower()
        best_time_map = {
            "morning": 9 * 60 + 30,
            "afternoon": 14 * 60,
            "evening": 18 * 60,
        }
        return best_time_map.get(best_time, 10 * 60)

    return None


def _event_duration_minutes(section: str, item: Dict[str, Any]) -> int:
    """Resolve duration with section defaults."""
    if section == "restaurants":
        return _duration_to_minutes(item.get("duration"), 75)
    if section == "attractions":
        return _duration_to_minutes(item.get("duration"), 120)
    return _duration_to_minutes(item.get("duration"), 90)


def _item_label(section: str, item: Dict[str, Any]) -> str:
    """Create a compact display label for warnings."""
    if section == "activities":
        return item.get("activity") or "Activity"
    return item.get("name") or section[:-1].capitalize()


def _collect_overlap_warnings(daily_schedule: List[Dict[str, Any]]) -> List[str]:
    """Find same-day overlaps in schedule entries."""
    warnings: List[str] = []

    for day in daily_schedule:
        day_number = day.get("day", "?")
        events: List[Dict[str, Any]] = []
        for section in ["activities", "restaurants", "attractions"]:
            for item in day.get(section, []) or []:
                if not isinstance(item, dict):
                    continue

                start = _event_start_minutes(day, section, item)
                if start is None:
                    continue
                duration = _event_duration_minutes(section, item)
                events.append(
                    {
                        "start": start,
                        "end": start + duration,
                        "label": _item_label(section, item),
                    }
                )

        events.sort(key=lambda x: x["start"])
        for idx in range(1, len(events)):
            previous = events[idx - 1]
            current = events[idx]
            if current["start"] < previous["end"]:
                warnings.append(
                    f"Day {day_number}: '{current['label']}' overlaps with '{previous['label']}'"
                )

    return warnings


QUESTIONNAIRE_REQUIRED = (
    "Answer the trip questionnaire first. Your plan is built from your answers."
)


async def _require_questionnaire_answered(trip: Trip, questionnaires: list, user: User) -> None:
    from backend.routers.questionnaire import _member_access

    open_ids = [str(q.id) for q in questionnaires if getattr(q, "is_active", True)]
    if not open_ids:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=QUESTIONNAIRE_REQUIRED)
    _, my_id = await _member_access(trip, user)
    answered = {
        r.questionnaire_id
        for r in await QuestionnaireResponse.find(
            {"questionnaire_id": {"$in": open_ids}, "participant_id": my_id}
        ).to_list()
    }
    if not set(open_ids) <= answered:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=QUESTIONNAIRE_REQUIRED)


# Generation must finish inside the browser's 200 s wait, so a second, corrected run only
# happens when the first one left room for it.
GENERATION_BUDGET_S = 170.0
MIN_RETRY_S = 60.0


async def _geocode(query: str):
    from backend.routers.maps import _nominatim  # lazy: maps imports models this router also loads

    return await _nominatim(query)


async def _osm_search(params: dict):
    from backend.routers.maps import nominatim_search

    return await nominatim_search(params)


def _trip_start(trip: Trip):
    start = trip.start_date
    return start.date() if isinstance(start, datetime) else start


def _schedule_of(result: Dict[str, Any]) -> list:
    return result.get("daily_schedule", result.get("dailyPlan", [])) or []


async def _drop_closed_places(result: Dict[str, Any], trip: Trip) -> Dict[str, Any]:
    """Remove recommendations OpenStreetMap says are shut at the planned time."""
    schedule = _schedule_of(result)
    check = await safe_verify(schedule, trip.destinations, _trip_start(trip), _geocode, _osm_search)
    if check and check.flags:
        removed = drop_flagged(schedule, check)
        logger.info(f"[PLACE_VERIFY] dropped {removed} closed place(s) for trip {trip.id}")
    result["daily_schedule"] = schedule
    return result


async def _usd_rate(currency: str) -> Optional[float]:
    """USD -> trip currency. None when rates are unreachable (the model then prices locally)."""
    if currency == "USD":
        return 1.0
    try:
        return float((await currency_service.convert(1.0, "USD", currency))["rate"])
    except Exception as exc:
        logger.warning(f"[PLAN_COSTS] no USD->{currency} rate, pricing in {currency} directly: {exc!r}")
        return None


def _finish_plan(result: Dict[str, Any], req: "plan_rules.Requirements", rate: Optional[float], currency: str,
                 trip_id: Any) -> Dict[str, Any]:
    """Last pass on a plan: drop what still breaks the rules, fix the shape, convert prices."""
    schedule = _schedule_of(result)
    left = plan_rules.find_violations(schedule, req)
    if left:
        logger.info(f"[PLAN_RULES] dropping {len(left)} entr(ies) that still break the requirements for trip {trip_id}")
        plan_rules.drop_violations(schedule, left)
    trimmed = plan_rules.trim_after_departure(schedule) + plan_rules.apply_pace(schedule, req.pace)
    if trimmed:
        logger.info(f"[PLAN_RULES] trimmed {trimmed} stop(s) for pace/departure on trip {trip_id}")
    result["daily_schedule"] = schedule
    if rate is not None and currency != "USD":
        plan_rules.convert_plan_costs(result, rate, currency)
    elif isinstance(result.get("estimated_cost"), dict):
        result["estimated_cost"]["currency"] = currency
    return result


async def _generate_open_places_plan(trip: Trip, trip_data: dict, responses_data: list, payload,
                                     req: Optional["plan_rules.Requirements"] = None,
                                     rate: Optional[float] = 1.0, currency: str = "USD") -> Dict[str, Any]:
    """Generate a plan, then check it against the group's requirements and opening hours.

    If anything breaks (a place the group ruled out, a dish that breaks their diet, a closed
    venue), ask the AI once more with the problems spelled out, time permitting, and drop
    whatever is still wrong after that.
    """
    req = req or plan_rules.Requirements()
    started = time.monotonic()
    extra = "\n\n".join(filter(None, [plan_rules.requirements_prompt(req), payload.additional_instructions if payload else None]))
    criteria = payload.optimization_criteria if payload else None
    result = await ai_client.generate_itinerary(
        trip=trip_data, responses=responses_data,
        optimization_criteria=criteria, additional_instructions=extra or None,
    )
    schedule = _schedule_of(result)
    violations = plan_rules.find_violations(schedule, req)
    check = await safe_verify(schedule, trip.destinations, _trip_start(trip), _geocode, _osm_search)
    closed = bool(check and check.flags)
    if not violations and not closed:
        result["daily_schedule"] = schedule
        return _finish_plan(result, req, rate, currency, trip.id)

    logger.info(f"[PLAN_CHECK] trip {trip.id}: {len(violations)} requirement break(s), "
                f"{len(check.flags) if closed else 0} closed place(s) in first plan")
    retry_budget = GENERATION_BUDGET_S - (time.monotonic() - started) - VERIFY_BUDGET_S
    if retry_budget >= MIN_RETRY_S:
        feedback = [extra]
        if violations:
            feedback.append(plan_rules.violations_prompt(violations))
        if closed:
            feedback.append(check.instructions())
        try:
            retry = await asyncio.wait_for(
                ai_client.generate_itinerary(
                    trip=trip_data, responses=responses_data, optimization_criteria=criteria,
                    additional_instructions="\n\n".join(filter(None, feedback)),
                ),
                retry_budget,
            )
            retry = await _drop_closed_places(retry, trip)
            return _finish_plan(retry, req, rate, currency, trip.id)
        except Exception as exc:
            logger.warning(f"[PLAN_CHECK] regeneration failed, keeping first plan: {exc!r}")
    if closed:
        drop_flagged(schedule, check)
    result["daily_schedule"] = schedule
    return _finish_plan(result, req, rate, currency, trip.id)


@router.post("/warm-up", status_code=status.HTTP_202_ACCEPTED)
async def warm_up_ai_service(current_user: User = Depends(get_current_user)):
    """Wake the AI service while the person is still looking around, so generating is quick."""
    return {"started": ai_client.warm_up()}


@router.get("/trip/{trip_id}", response_model=List[ItineraryResponse])
async def get_trip_itineraries(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get all itineraries for a trip"""
    logger.info(f"[GET_ITINERARIES] Fetching itineraries for trip {trip_id} by {current_user.email}")
    await _get_trip_with_access(trip_id, current_user)
    
    # Newest first: the UI treats the first entry as the current itinerary.
    itineraries = await Itinerary.find({"trip_id": trip_id}).sort("-version").to_list()
    logger.info(f"[GET_ITINERARIES] OK Found {len(itineraries)} itineraries for trip {trip_id}")
    return [i.to_dict() for i in itineraries]


@router.get("/{itinerary_id}", response_model=ItineraryResponse)
async def get_itinerary(
    itinerary_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get an itinerary by ID"""
    logger.info(f"[GET_ITINERARY] Request for {itinerary_id} by {current_user.email}")
    itinerary, _ = await _get_itinerary_with_access(itinerary_id, current_user)
    logger.info(f"[GET_ITINERARY] OK Successfully retrieved itinerary")
    return itinerary.to_dict()


# Plans being generated right now, by trip id (one API instance on the free plan).
_GENERATING: Dict[str, "asyncio.Task"] = {}


@router.get("/generation-status/{trip_id}")
async def generation_status(trip_id: str, current_user: User = Depends(get_current_user)):
    """Whether a plan is being generated for this trip, so a page opened mid-run can wait for it."""
    await _get_trip_with_access(trip_id, current_user)
    task = _GENERATING.get(trip_id)
    return {"generating": bool(task and not task.done())}


@router.post("/generate/{trip_id}", status_code=status.HTTP_202_ACCEPTED)
@limiter.limit(get_rate_limit("ai"))
async def generate_itinerary(
    request: Request,
    trip_id: str,
    payload: Optional[GenerateItineraryRequest] = Body(default=None),
    current_user: User = Depends(get_current_user)
):
    """
    Generate a new itinerary for a trip using AI.
    
    This endpoint triggers the AI model to generate an itinerary based on:
    - Trip details (dates, destinations, constraints)
    - All questionnaire responses from participants
    - Optional optimization criteria
    """
    logger.info(f"[GENERATE_ITINERARY] Request for trip {trip_id} by {current_user.email}")
    # Validate trip_id
    try:
        ObjectId(trip_id)  # validates the ID format
    except InvalidId:
        logger.warning(f"[GENERATE_ITINERARY] X Invalid trip ID format: {trip_id}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )
    
    # Get trip details
    trip = await _get_trip_with_access(trip_id, current_user, owner_only=True)
    
    # Get all questionnaires for this trip
    questionnaires = await Questionnaire.find({"trip_id": trip_id}).to_list()
    questionnaire_ids = [str(q.id) for q in questionnaires]

    # Plans are built from the answers: the person generating must have answered every
    # open questionnaire first (the app shows a banner pointing there instead of Generate).
    await _require_questionnaire_answered(trip, questionnaires, current_user)

    running = _GENERATING.get(trip_id)
    if running and not running.done():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A plan is already being generated for this trip. It will appear here when it's ready.",
        )

    # Enforce max new versions per day for this trip.
    await _enforce_daily_itinerary_version_limit(trip)

    # Run as its own task: if the person closes the page the plan still gets saved,
    # and the page can ask /generation-status to pick the progress back up.
    task = asyncio.create_task(_run_generation(trip, trip_id, questionnaires, payload))
    _GENERATING[trip_id] = task
    task.add_done_callback(lambda _t, tid=trip_id: _GENERATING.pop(tid, None) if _GENERATING.get(tid) is _t else None)
    return await asyncio.shield(task)


async def _run_generation(trip: Trip, trip_id: str, questionnaires: list, payload) -> Dict[str, Any]:
    questionnaire_ids = [str(q.id) for q in questionnaires]
    # Get all responses for these questionnaires
    responses = await QuestionnaireResponse.find(
        {"questionnaire_id": {"$in": questionnaire_ids}}
    ).to_list()
    
    # The model prices most reliably in US dollars; the plan is converted to the trip's currency after.
    currency = await _owner_currency(trip)
    rate = await _usd_rate(currency)
    trip_data = {
        "id": str(trip.id),
        "name": trip.name,
        "startDate": str(trip.start_date),
        "endDate": str(trip.end_date),
        "origin": trip.origin,
        "destinations": trip.destinations,
        "constraints": trip.constraints,
        "budget": (round(trip.budget / rate, 2) if trip.budget and rate else trip.budget),
        "currency": "USD" if rate else currency,
        "groupVoting": await _build_group_voting_context(trip_id),
    }

    # Answers are stored by question id; the planner needs the question text next to each one.
    responses_data = plan_rules.answers_for_ai(responses, questionnaires)
    requirements = plan_rules.extract_requirements(responses_data)

    try:
        # Generate, then check the plan against the group's requirements and opening hours.
        ai_result = await _generate_open_places_plan(
            trip, trip_data, responses_data, payload, requirements, rate, currency,
        )
        
        # Get the latest version number
        latest_itinerary = await Itinerary.find(
            {"trip_id": trip_id}
        ).sort("-version").first_or_none()
        
        next_version = (latest_itinerary.version + 1) if latest_itinerary else 1
        
        # Save itinerary to database
        # ai_result["recommendations"] may be a list [{type,name,...}] or a dict {accommodations:[],transportation:[]}
        recs = ai_result.get("recommendations", [])
        if isinstance(recs, dict):
            accommodations = recs.get("accommodations", [])
            transportation = recs.get("transportation", [])
        else:
            # List of {type, name, description} — split by type
            accommodations = [r for r in recs if isinstance(r, dict) and r.get("type") in ("accommodation", "hotel")]
            transportation = [r for r in recs if isinstance(r, dict) and r.get("type") in ("transportation", "transport")]

        new_itinerary = Itinerary(
            trip_id=trip_id,
            version=next_version,
            daily_schedule=ai_result.get("daily_schedule", ai_result.get("dailyPlan", [])),
            accommodations=accommodations or None,
            transportation=transportation or None,
            estimated_cost=ai_result.get("estimated_cost", ai_result.get("budgetEstimate", ai_result.get("estimatedCost", {})))
        )
        
        await new_itinerary.insert()
        
        return {
            "message": "Itinerary generated successfully",
            "trip_id": trip_id,
            "itinerary_id": str(new_itinerary.id),
            "version": new_itinerary.version,
            "status": "completed"
        }
    except ValueError as e:
        # AI service specific errors
        logger.error(f"AI service error: {e!r} caused by {e.__cause__!r}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The AI planner is unavailable right now. Please try again in a minute."
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to generate itinerary: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate itinerary"
        )


@router.post("/{itinerary_id}/optimize", response_model=ItineraryResponse)
@limiter.limit(get_rate_limit("ai"))
async def optimize_itinerary(
    request: Request,
    itinerary_id: str,
    optimize_request: OptimizeItineraryRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Optimize an existing itinerary based on feedback.
    
    - **feedback**: User feedback about the itinerary
    - **optimization_type**: Type of optimization (cheaper, faster, child-friendly, etc.)
    """
    # Validate ID
    try:
        ObjectId(itinerary_id)  # validates the ID format
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid itinerary ID format"
        )
    
    # Get existing itinerary
    itinerary, trip = await _get_itinerary_with_access(itinerary_id, current_user)

    # Enforce max new versions per day for this trip.
    await _enforce_daily_itinerary_version_limit(trip)

    questionnaires = await Questionnaire.find({"trip_id": itinerary.trip_id}).to_list()
    responses = await QuestionnaireResponse.find(
        {"questionnaire_id": {"$in": [str(q.id) for q in questionnaires]}}
    ).to_list() if questionnaires else []
    requirements = plan_rules.extract_requirements(plan_rules.answers_for_ai(responses, questionnaires))
    currency = await _owner_currency(trip)

    try:
        # Call AI service to optimize
        ai_result = await ai_client.optimize_itinerary(
            current_itinerary={
                "dailyPlan": itinerary.daily_schedule,
                "accommodations": itinerary.accommodations,
                "transportation": itinerary.transportation,
                "estimatedCost": itinerary.estimated_cost,
                # Lets the AI service keep the trip's dates if it has to parse a text reply.
                "trip": {
                    "startDate": trip.start_date.strftime("%Y-%m-%d") if trip.start_date else None,
                    "endDate": trip.end_date.strftime("%Y-%m-%d") if trip.end_date else None,
                },
            },
            feedback="\n\n".join(filter(None, [
                optimize_request.feedback,
                plan_rules.requirements_prompt(requirements),
                f"Keep every cost in {currency}, as in the current plan.",
            ])),
            optimization_type=optimize_request.optimization_type
        )
        if _schedule_of(ai_result):
            ai_result = await _drop_closed_places(ai_result, trip)
            ai_result = _finish_plan(ai_result, requirements, None, currency, trip.id)
        # Optimizing an older version must not reuse a version number that already exists.
        latest = await Itinerary.find({"trip_id": itinerary.trip_id}).sort("-version").first_or_none()
        
        # Create new version
        new_itinerary = Itinerary(
            trip_id=itinerary.trip_id,
            version=(latest.version if latest else itinerary.version) + 1,
            daily_schedule=ai_result.get("daily_schedule", ai_result.get("dailyPlan", itinerary.daily_schedule)),
            accommodations=ai_result.get("accommodations", itinerary.accommodations),
            transportation=ai_result.get("transportation", itinerary.transportation),
            estimated_cost=ai_result.get("estimated_cost", ai_result.get("estimatedCost", itinerary.estimated_cost))
        )
        
        await new_itinerary.insert()
        
        return new_itinerary.to_dict()
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error optimizing itinerary: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error optimizing itinerary"
        )


@router.delete("/{itinerary_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_itinerary(
    itinerary_id: str,
    current_user: User = Depends(get_current_user)
):
    """Delete an itinerary"""
    try:
        ObjectId(itinerary_id)  # validates the ID format
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid itinerary ID format"
        )
    
    itinerary, trip = await _get_itinerary_with_access(itinerary_id, current_user, owner_only=True)
    
    await itinerary.delete()
    return None


@router.patch("/{itinerary_id}/schedule", response_model=UpdateScheduleResponse)
async def update_itinerary_schedule(
    itinerary_id: str,
    request: UpdateScheduleRequest,
    current_user: User = Depends(get_current_user)
):
    """Update itinerary schedule and return overlap warnings."""
    try:
        ObjectId(itinerary_id)  # validates the ID format
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid itinerary ID format"
        )

    itinerary, _ = await _get_itinerary_with_access(itinerary_id, current_user)

    overlap_warnings = _collect_overlap_warnings(request.daily_schedule)

    itinerary.daily_schedule = request.daily_schedule
    itinerary.updated_at = datetime.utcnow()
    await itinerary.save()

    return UpdateScheduleResponse(
        message="Itinerary schedule updated",
        overlap_warnings=overlap_warnings,
        itinerary=ItineraryResponse(**itinerary.to_dict()),
    )


@router.post("/packing-list/{trip_id}")
@limiter.limit(get_rate_limit("ai"))
async def generate_packing_list(
    request: Request,
    trip_id: str,
    packing_request: Optional[PackingListRequest] = Body(default=None),
    current_user: User = Depends(get_current_user)
):
    """
    Generate an AI-powered packing list for a trip.

    Optionally pass an itinerary_id to enhance suggestions with planned activities.
    """
    logger.info(f"[PACKING_LIST] Generating for trip {trip_id} by {current_user.email}")

    try:
        ObjectId(trip_id)  # validates the ID format
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )

    trip = await _get_trip_with_access(trip_id, current_user)

    # Optionally fetch itinerary for richer context
    itinerary_data = None
    itinerary_id = packing_request.itinerary_id if packing_request else None
    if itinerary_id:
        try:
            itinerary, _ = await _get_itinerary_with_access(itinerary_id, current_user)
            if itinerary.trip_id != str(trip.id):
                raise HTTPException(status_code=400, detail="Itinerary does not belong to this trip")
            if itinerary:
                itinerary_data = itinerary.to_dict()
        except HTTPException:
            raise
        except Exception:
            pass  # itinerary context is optional

    trip_data = {
        "name": trip.name,
        "startDate": trip.start_date.isoformat() if trip.start_date else None,
        "endDate": trip.end_date.isoformat() if trip.end_date else None,
        "destinations": trip.destinations if hasattr(trip, "destinations") else [trip.destination] if hasattr(trip, "destination") else [],
        "budget": getattr(trip, "budget", None),
        "maxParticipants": getattr(trip, "max_participants", None),
        "travelStyle": getattr(trip, "travel_style", None),
    }

    try:
        result = await ai_client.generate_packing_list(
            trip_data=trip_data,
            itinerary_data=itinerary_data
        )
        logger.info(f"[PACKING_LIST] OK Generated successfully for trip {trip_id}")
        return result
    except Exception as e:
        logger.error(f"[PACKING_LIST] Error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error generating packing list"
        )
