"""
Questionnaire schemas for request/response validation
"""

from pydantic import BaseModel, Field
from typing import Dict, Any, List, Optional


class QuestionCreate(BaseModel):
    """Question schema"""
    question_text: str
    question_type: str = Field(..., pattern="^(text|multiple_choice|multi_select|rating|yes_no|date|number)$")
    options: Optional[List[str]] = None
    help_text: Optional[str] = None
    min_value: Optional[float] = None  # For number type
    max_value: Optional[float] = None  # For number type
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
    questionnaire_id: str
    participant_id: Optional[str] = None
    answers: Dict[str, Any] = Field(..., example={
        "1": "Budget: $2000-3000",
        "2": "Hotel"
    })


class UpdateQuestionnaireResponseRequest(BaseModel):
    """Update questionnaire response request schema"""
    answers: Dict[str, Any] = Field(..., example={
        "1": "Updated budget: $3000-4000",
        "2": "Airbnb"
    })


class QuestionnaireParticipantResponse(BaseModel):
    """Unified participant response payload used by submit/get/update endpoints."""
    id: str
    participant_id: Optional[str] = None
    answers: Dict[str, Any]
    completed_at: Optional[str] = None
    updated_at: Optional[str] = None
    is_mine: bool = False
