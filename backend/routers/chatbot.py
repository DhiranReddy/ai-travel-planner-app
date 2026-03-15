"""AI chatbot router for travel assistance."""

from typing import Any, Dict

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException, status

from dependencies.auth import get_current_user
from models.trip import Trip
from models.user import User
from schemas.chatbot import ChatRequest, ChatResponse
from services.ai_client import ai_client
from utils.logging_config import logger

router = APIRouter()


def _build_trip_context(trip: Trip) -> Dict[str, Any]:
    """Create a compact trip context payload for the chatbot model."""
    return {
        "id": str(trip.id),
        "name": trip.name,
        "startDate": trip.start_date.isoformat() if trip.start_date else None,
        "endDate": trip.end_date.isoformat() if trip.end_date else None,
        "origin": trip.origin,
        "destinations": trip.destinations,
        "budget": trip.budget,
        "constraints": trip.constraints or {},
    }


@router.post("/message", response_model=ChatResponse)
async def send_chat_message(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
):
    """Get an AI chatbot response for travel planning support."""
    logger.info(f"[CHATBOT] Message request from {current_user.email}")

    trip_context = None
    if payload.trip_id:
        try:
            trip_obj_id = ObjectId(payload.trip_id)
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

        trip_context = _build_trip_context(trip)

    try:
        result = await ai_client.chat(
            message=payload.message,
            trip_context=trip_context,
            conversation_history=[m.model_dump() for m in payload.conversation_history],
        )

        return ChatResponse(
            reply=result.get("reply", "I could not generate a response right now."),
            model=result.get("model"),
            trip_id=payload.trip_id,
            suggestions=result.get("suggestions", []),
        )
    except ValueError as exc:
        logger.error(f"[CHATBOT] AI service error: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        )
    except Exception as exc:
        logger.error(f"[CHATBOT] Unexpected error: {exc}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to process chatbot message",
        )
