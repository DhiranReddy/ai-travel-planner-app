"""
Questionnaire router - handles all questionnaire-related endpoints
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from uuid import UUID

from database import get_db
from models.questionnaire import Questionnaire, QuestionnaireResponse as QuestionnaireResponseModel
from schemas.questionnaire import (
    CreateQuestionnaireRequest,
    QuestionnaireResponse,
    SubmitQuestionnaireResponseRequest
)

router = APIRouter()


@router.post("", response_model=QuestionnaireResponse, status_code=status.HTTP_201_CREATED)
async def create_questionnaire(
    questionnaire_data: CreateQuestionnaireRequest,
    db: Session = Depends(get_db)
):
    """Create a new questionnaire"""
    questionnaire = Questionnaire(**questionnaire_data.model_dump())
    db.add(questionnaire)
    db.commit()
    db.refresh(questionnaire)
    return questionnaire


@router.get("/trip/{trip_id}", response_model=List[QuestionnaireResponse])
async def get_trip_questionnaires(trip_id: UUID, db: Session = Depends(get_db)):
    """Get all questionnaires for a trip"""
    questionnaires = db.query(Questionnaire).filter(Questionnaire.trip_id == trip_id).all()
    return questionnaires


@router.get("/{questionnaire_id}", response_model=QuestionnaireResponse)
async def get_questionnaire(questionnaire_id: UUID, db: Session = Depends(get_db)):
    """Get a questionnaire by ID"""
    questionnaire = db.query(Questionnaire).filter(Questionnaire.id == questionnaire_id).first()
    if not questionnaire:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Questionnaire with ID {questionnaire_id} not found"
        )
    return questionnaire


@router.post("/responses", status_code=status.HTTP_201_CREATED)
async def submit_questionnaire_response(
    response_data: SubmitQuestionnaireResponseRequest,
    db: Session = Depends(get_db)
):
    """Submit a questionnaire response"""
    response = QuestionnaireResponseModel(**response_data.model_dump())
    db.add(response)
    db.commit()
    db.refresh(response)
    return {"message": "Response submitted successfully", "id": response.id}


@router.get("/{questionnaire_id}/responses")
async def get_questionnaire_responses(questionnaire_id: UUID, db: Session = Depends(get_db)):
    """Get all responses for a questionnaire"""
    responses = db.query(QuestionnaireResponseModel).filter(
        QuestionnaireResponseModel.questionnaire_id == questionnaire_id
    ).all()
    return responses


@router.delete("/{questionnaire_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_questionnaire(questionnaire_id: UUID, db: Session = Depends(get_db)):
    """Delete a questionnaire"""
    questionnaire = db.query(Questionnaire).filter(Questionnaire.id == questionnaire_id).first()
    if not questionnaire:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Questionnaire with ID {questionnaire_id} not found"
        )
    
    db.delete(questionnaire)
    db.commit()
    return None
