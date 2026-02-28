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
    title: str  # Questionnaire title
    description: Optional[str] = None  # Optional description
    questions: List[Dict[str, Any]]  # List of question objects
    is_active: bool = True  # Whether the questionnaire is active
    created_by: str  # User ID who created it
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    def to_dict(self):
        """Convert model to dictionary for API responses"""
        return {
            "id": str(self.id),
            "trip_id": self.trip_id,
            "title": self.title,
            "description": self.description,
            "questions": self.questions,
            "is_active": self.is_active,
            "created_by": self.created_by,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
            "responses": []  # Will be populated by join query if needed
        }
    
    class Settings:
        name = "questionnaires"
        
    class Config:
        json_schema_extra = {
            "example": {
                "trip_id": "507f1f77bcf86cd799439011",
                "title": "Trip Preferences",
                "description": "Help us plan your perfect trip",
                "questions": [
                    {"question_text": "What's your budget?", "question_type": "text", "required": True}
                ]
            }
        }


class QuestionnaireResponse(Document):
    """Questionnaire response document model"""
    
    questionnaire_id: str  # Reference to Questionnaire ID
    participant_id: Optional[str] = None  # Reference to Participant ID (optional)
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
