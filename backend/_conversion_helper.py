"""
Batch conversion script for remaining routers
This file contains conversion helpers - can be deleted after migration
"""

# Standard conversion patterns used across all routers:

IMPORTS_TO_REPLACE = {
    "from sqlalchemy.orm import Session": "",
    "from uuid import UUID": "",
    "from database import get_db": "",
}

IMPORTS_TO_ADD = """from bson import ObjectId
from bson.errors import InvalidId
from utils.logging_config import logger"""

# Function signature patterns to replace
FUNCTION_PATTERNS = {
    "db: Session = Depends(get_db),": "",
    "trip_id: UUID": "trip_id: str",
    "questionnaire_id: UUID": "questionnaire_id: str",
    "participant_id: UUID": "participant_id: str",
    "itinerary_id: UUID": "itinerary_id: str",
    "invitation_id: UUID": "invitation_id: str",
    "file_id: UUID": "file_id: str",
}

# Query conversion patterns
QUERY_PATTERNS = {
    "db.query(Trip).filter(Trip.id == trip_id).first()": "await Trip.get(ObjectId(trip_id))",
    "db.query(Participant).filter(Participant.id == participant_id).first()": "await Participant.get(ObjectId(participant_id))",
    "db.query(Questionnaire).filter(Questionnaire.id == questionnaire_id).first()": "await Questionnaire.get(ObjectId(questionnaire_id))",
    "db.add(": "await ",
    "db.commit()": "await MODEL.save()",
    "db.refresh(": "# Auto-refreshed",
    "db.delete(": "await ",
    "db.rollback()": "# No rollback needed",
}

print("Conversion patterns loaded. Apply manually to each router.")
