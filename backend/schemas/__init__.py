"""
Pydantic schemas for request/response validation
"""

from .trip import CreateTripRequest, UpdateTripRequest, TripResponse, TripConstraints
from .participant import CreateParticipantRequest, ParticipantResponse
from .questionnaire import CreateQuestionnaireRequest, QuestionnaireResponse, SubmitQuestionnaireResponseRequest
from .itinerary import ItineraryResponse
from .chatbot import ChatRequest, ChatResponse, ChatMessage, ChatHistoryResponse, ChatClearResponse
from .group_vote import (
    CreateGroupVoteRequest,
    CastGroupVoteRequest,
    GroupVoteResponse,
    AutoPickWinnerResponse,
    AutoPickTripWinnersResponse,
)

__all__ = [
    "CreateTripRequest",
    "UpdateTripRequest",
    "TripResponse",
    "TripConstraints",
    "CreateParticipantRequest",
    "ParticipantResponse",
    "CreateQuestionnaireRequest",
    "QuestionnaireResponse",
    "SubmitQuestionnaireResponseRequest",
    "ItineraryResponse",
    "ChatRequest",
    "ChatResponse",
    "ChatMessage",
    "ChatHistoryResponse",
    "ChatClearResponse",
    "CreateGroupVoteRequest",
    "CastGroupVoteRequest",
    "GroupVoteResponse",
    "AutoPickWinnerResponse",
    "AutoPickTripWinnersResponse",
]
