"""AI chatbot router for travel assistance."""

from datetime import datetime
import re
from typing import Any, Dict, Optional

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from backend.dependencies.auth import get_current_user
from backend.utils.rate_limiter import limiter, get_rate_limit
from backend.models.chat_memory import ChatMemory, ChatMemoryMessage
from backend.models.participant import Participant
from backend.models.trip import Trip
from backend.models.user import User
from backend.schemas.chatbot import (
    ChatClearResponse,
    ChatHistoryResponse,
    ChatMessage,
    ChatRequest,
    ChatResponse,
)
from backend.services.ai_client import ai_client
from backend.services import plan_rules
from backend.models.itinerary import Itinerary
from backend.models.questionnaire import Questionnaire, QuestionnaireResponse
from backend.utils.logging_config import logger

router = APIRouter()


def _plan_summary(itinerary: Optional[Itinerary]) -> list[str]:
    """One line per day naming every stop, so the assistant answers from the real plan."""
    if not itinerary:
        return []
    lines = []
    for idx, day in enumerate(itinerary.daily_schedule or []):
        if not isinstance(day, dict):
            continue
        names = []
        for section in ("activities", "attractions", "restaurants"):
            for item in day.get(section) or []:
                if isinstance(item, dict):
                    label = item.get("activity") or item.get("name")
                    if label:
                        prefix = f"{item.get('meal')}: " if section == "restaurants" and item.get("meal") else ""
                        names.append(prefix + str(label)[:80])
        lines.append(f"Day {day.get('day') or idx + 1} ({day.get('date', '')}): " + "; ".join(names))
    return lines


async def _build_trip_context(trip: Trip) -> Dict[str, Any]:
    """Trip, the group's answers and the saved plan: everything the assistant may talk about."""
    from backend.routers.trip import _owner_currency

    trip_id = str(trip.id)
    questionnaires = await Questionnaire.find({"trip_id": trip_id}).to_list()
    responses = await QuestionnaireResponse.find(
        {"questionnaire_id": {"$in": [str(q.id) for q in questionnaires]}}
    ).to_list() if questionnaires else []
    answers = plan_rules.answers_for_ai(responses, questionnaires)
    answer_lines = [
        f"{a['question']}: {a['value']}" for r in answers for a in r["answers"]
    ] + [f"Note: {r['additionalNotes']}" for r in answers if r.get("additionalNotes")]
    latest = await Itinerary.find({"trip_id": trip_id}).sort("-version").first_or_none()
    return {
        "id": trip_id,
        "name": trip.name,
        "startDate": trip.start_date.isoformat() if trip.start_date else None,
        "endDate": trip.end_date.isoformat() if trip.end_date else None,
        "origin": trip.origin,
        "destinations": trip.destinations,
        "budget": trip.budget,
        "currency": await _owner_currency(trip),
        "constraints": trip.constraints or {},
        "questionnaireAnswers": answer_lines[:40],
        "requirements": plan_rules.requirements_prompt(plan_rules.extract_requirements(answers)),
        "currentPlan": _plan_summary(latest),
    }


async def _get_trip_context(trip_id: Optional[str], current_user: User) -> Optional[Dict[str, Any]]:
    """Validate trip ID and return chat context payload when trip-scoped."""
    if not trip_id:
        return None

    try:
        trip_obj_id = ObjectId(trip_id)
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format",
        )

    trip = await Trip.get(trip_obj_id)
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found",
        )

    user_id = str(current_user.id)
    if trip.owner_id != user_id:
        participant = await Participant.find_one(
            {
                "trip_id": str(trip.id),
                "user_id": user_id,
                "status": "accepted",
            }
        )
        if not participant:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this trip",
            )

    return await _build_trip_context(trip)


async def _find_memory(user_id: str, trip_id: Optional[str]) -> Optional[ChatMemory]:
    return await ChatMemory.find_one(
        {"user_id": user_id, "trip_id": trip_id}
    )


def _unique_add(items: list[str], value: str, max_len: int = 10) -> None:
    cleaned = value.strip().strip('.').strip()
    if not cleaned:
        return
    if cleaned.lower() in {i.lower() for i in items}:
        return
    items.append(cleaned)
    if len(items) > max_len:
        del items[:-max_len]


def _update_decision_summary(memory: ChatMemory, message: str) -> None:
    """Best-effort keyword extraction for persistent planning decisions."""
    text = message.strip()
    lower = text.lower()

    if not memory.decision_summary:
        return

    if any(k in lower for k in ["budget", "cap", "limit", "under ", "max "]):
        memory.decision_summary.budget_notes = text

    must_visit_patterns = [
        r"must\s+visit\s+([^\.,;]+)",
        r"don't\s+want\s+to\s+miss\s+([^\.,;]+)",
        r"want\s+to\s+visit\s+([^\.,;]+)",
    ]
    for pattern in must_visit_patterns:
        for match in re.findall(pattern, lower, flags=re.IGNORECASE):
            _unique_add(memory.decision_summary.must_visit, match)

    avoid_patterns = [
        r"avoid\s+([^\.,;]+)",
        r"skip\s+([^\.,;]+)",
        r"don['’]t\s+want\s+([^\.,;]+)",
    ]
    for pattern in avoid_patterns:
        for match in re.findall(pattern, lower, flags=re.IGNORECASE):
            _unique_add(memory.decision_summary.avoid, match)

    preference_patterns = [
        r"we\s+prefer\s+([^\.,;]+)",
        r"i\s+prefer\s+([^\.,;]+)",
        r"we\s+like\s+([^\.,;]+)",
        r"i\s+like\s+([^\.,;]+)",
    ]
    for pattern in preference_patterns:
        for match in re.findall(pattern, lower, flags=re.IGNORECASE):
            _unique_add(memory.decision_summary.preferences, match)

    memory.decision_summary.last_user_intent = text[:220]


@router.get("/history", response_model=ChatHistoryResponse)
async def get_chat_history(
    trip_id: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
):
    """Load persisted chatbot history for current user and optional trip."""
    await _get_trip_context(trip_id, current_user)

    memory = await _find_memory(str(current_user.id), trip_id)
    if not memory:
        return ChatHistoryResponse(trip_id=trip_id, messages=[], decision_summary={}, updated_at=None)

    return ChatHistoryResponse(
        trip_id=trip_id,
        messages=[ChatMessage(role=m.role, content=m.content) for m in memory.messages],
        decision_summary=memory.decision_summary.model_dump() if memory.decision_summary else {},
        updated_at=memory.updated_at,
    )


@router.delete("/history", response_model=ChatClearResponse)
async def clear_chat_history(
    trip_id: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
):
    """Clear persisted chatbot history for current user and optional trip."""
    await _get_trip_context(trip_id, current_user)

    memory = await _find_memory(str(current_user.id), trip_id)
    if memory:
        await memory.delete()

    return ChatClearResponse(message="Chat history cleared")


@router.post("/message", response_model=ChatResponse)
@limiter.limit(get_rate_limit("ai"))
async def send_chat_message(
    request: Request,
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
):
    """Get an AI chatbot response for travel planning support."""
    logger.info(f"[CHATBOT] Message request from {current_user.email}")

    trip_context = await _get_trip_context(payload.trip_id, current_user)
    memory = await _find_memory(str(current_user.id), payload.trip_id)

    # Prefer persisted history; if no memory exists yet, use optional payload history.
    context_history = (
        [ChatMessage(role=m.role, content=m.content).model_dump() for m in memory.messages]
        if memory
        else [m.model_dump() for m in payload.conversation_history]
    )

    if memory and memory.decision_summary:
        summary_payload = memory.decision_summary.model_dump()
        has_summary = any(bool(v) for v in summary_payload.values())
        if has_summary:
            if trip_context is None:
                trip_context = {}
            trip_context["decision_summary"] = summary_payload

    try:
        result = await ai_client.chat(
            message=payload.message,
            trip_context=trip_context,
            conversation_history=context_history[-16:],
        )

        assistant_reply = result.get("reply", "I could not generate a response right now.")

        if not memory:
            memory = ChatMemory(
                user_id=str(current_user.id),
                trip_id=payload.trip_id,
                messages=[],
            )

        _update_decision_summary(memory, payload.message)

        memory.messages.append(
            ChatMemoryMessage(role="user", content=payload.message.strip(), created_at=datetime.utcnow())
        )
        memory.messages.append(
            ChatMemoryMessage(role="assistant", content=assistant_reply, created_at=datetime.utcnow())
        )
        memory.messages = memory.messages[-50:]
        memory.updated_at = datetime.utcnow()

        if memory.id:
            await memory.save()
        else:
            await memory.insert()

        return ChatResponse(
            reply=assistant_reply,
            model=result.get("model"),
            trip_id=payload.trip_id,
            suggestions=result.get("suggestions", []),
            decision_summary=memory.decision_summary.model_dump() if memory.decision_summary else {},
        )
    except ValueError as exc:
        logger.error(f"[CHATBOT] AI service error: {exc!r} caused by {exc.__cause__!r}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The AI assistant is unavailable right now. Please try again in a minute.",
        )
    except Exception as exc:
        logger.error(f"[CHATBOT] Unexpected error: {exc}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to process chatbot message",
        )
