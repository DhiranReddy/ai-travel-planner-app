"""Chatbot request/response schemas."""

from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    trip_id: Optional[str] = None
    conversation_history: List[ChatMessage] = Field(default_factory=list)


class ChatResponse(BaseModel):
    reply: str
    model: Optional[str] = None
    trip_id: Optional[str] = None
    suggestions: List[str] = Field(default_factory=list)
    decision_summary: Optional[dict] = None


class ChatHistoryResponse(BaseModel):
    trip_id: Optional[str] = None
    messages: List[ChatMessage] = Field(default_factory=list)
    decision_summary: Optional[dict] = None
    updated_at: Optional[datetime] = None


class ChatClearResponse(BaseModel):
    success: bool = True
    message: str
