"""Chat memory model for persistent AI conversations."""

from datetime import datetime
from typing import List, Optional

from beanie import Document
from pydantic import BaseModel, Field


class ChatMemoryMessage(BaseModel):
    role: str
    content: str
    created_at: datetime = Field(default_factory=datetime.utcnow)


class ChatDecisionSummary(BaseModel):
    budget_notes: Optional[str] = None
    must_visit: List[str] = Field(default_factory=list)
    avoid: List[str] = Field(default_factory=list)
    preferences: List[str] = Field(default_factory=list)
    last_user_intent: Optional[str] = None


class ChatMemory(Document):
    """Stores per-user chatbot history, optionally scoped to a trip."""

    user_id: str
    trip_id: Optional[str] = None
    messages: List[ChatMemoryMessage] = Field(default_factory=list)
    decision_summary: ChatDecisionSummary = Field(default_factory=ChatDecisionSummary)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "chat_memories"

    def to_dict(self) -> dict:
        return {
            "id": str(self.id),
            "user_id": self.user_id,
            "trip_id": self.trip_id,
            "messages": [
                {
                    "role": m.role,
                    "content": m.content,
                    "created_at": m.created_at.isoformat() if m.created_at else None,
                }
                for m in self.messages
            ],
            "decision_summary": self.decision_summary.model_dump() if self.decision_summary else {},
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
