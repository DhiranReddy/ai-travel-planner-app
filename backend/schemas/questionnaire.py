"""
Questionnaire schemas for request/response validation
"""

from pydantic import BaseModel, Field
from typing import Dict, Any, List, Optional
from uuid import UUID


class QuestionCreate(BaseModel):
    """Question schema"""
    question_text: str
    question_type: str = Field(..., pattern="^(text|multiple_choice|rating|yes_no)$")
    options: Optional[List[str]] = None
    required: bool = True


class CreateQuestionnaireRequest(BaseModel):
    """Create questionnaire request schema"""
    trip_id: str
    title: str
    description: Optional[str] = None
    questions: List[QuestionCreate] = Field(..., min_length=1)


class QuestionnaireResponse(BaseModel):
    """Questionnaire response schema"""
    id: str
    trip_id: str
    title: str
    description: Optional[str] = None
    questions: List[Dict[str, Any]]
    is_active: bool
    created_by: str
    created_at: str
    updated_at: str
    responses: List[Dict[str, Any]] = []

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
