"""
Questionnaire models for MongoDB using Beanie
"""

from beanie import Document
from pydantic import Field
from datetime import datetime
from typing import Optional, List, Dict, Any
from bson import ObjectId


class Questionnaire(Document):
    """Questionnaire document model"""
    
    trip_id: str  # Reference to Trip ID
    questions: List[Dict[str, Any]]  # List of question objects
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    class Settings:
        name = "questionnaires"
        
    class Config:
        json_schema_extra = {
            "example": {
                "trip_id": "507f1f77bcf86cd799439011",
                "questions": [
                    {"id": 1, "text": "What's your budget?", "type": "text"}
                ]
            }
        }


class QuestionnaireResponse(Document):
    """Questionnaire response document model"""
    
    questionnaire_id: str  # Reference to Questionnaire ID
    participant_id: str  # Reference to Participant ID
    answers: Dict[str, Any]  # Key-value pairs of question_id: answer
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    class Settings:
        name = "questionnaire_responses"
        
    class Config:
        json_schema_extra = {
            "example": {
                "questionnaire_id": "507f1f77bcf86cd799439011",
                "participant_id": "507f1f77bcf86cd799439022",
                "answers": {"1": "$5000", "2": "Adventure"}
            }
        }
