"""
Questionnaire schemas for request/response validation
"""

from pydantic import BaseModel, Field
from typing import Dict, Any
from uuid import UUID


class CreateQuestionnaireRequest(BaseModel):
    """Create questionnaire request schema"""
    trip_id: UUID
    questions: Dict[str, Any] = Field(..., example={
        "questions": [
            {"id": "1", "text": "What's your budget range?", "type": "multiple_choice"},
            {"id": "2", "text": "Preferred accommodation type?", "type": "text"}
        ]
    })


class QuestionnaireResponse(BaseModel):
    """Questionnaire response schema"""
    id: UUID
    trip_id: UUID
    questions: Dict[str, Any]
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class SubmitQuestionnaireResponseRequest(BaseModel):
    """Submit questionnaire response request schema"""
    questionnaire_id: UUID
    participant_id: UUID
    answers: Dict[str, Any] = Field(..., example={
        "1": "Budget: $2000-3000",
        "2": "Hotel"
    })
