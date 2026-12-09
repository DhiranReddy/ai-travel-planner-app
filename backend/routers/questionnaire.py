"""
Questionnaire router - handles all questionnaire-related endpoints (MongoDB/Beanie)
"""

from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from datetime import datetime
from bson import ObjectId
from bson.errors import InvalidId

from backend.models.questionnaire import Questionnaire, QuestionnaireResponse as QuestionnaireResponseModel
from backend.models.trip import Trip
from backend.models.participant import Participant
from backend.models.user import User
from backend.schemas.questionnaire import (
    CreateQuestionnaireRequest,
    QuestionnaireResponse,
    QuestionnaireParticipantResponse,
    SubmitQuestionnaireResponseRequest,
    UpdateQuestionnaireResponseRequest
)
from backend.dependencies.auth import get_current_user
from backend.utils.logging_config import logger

router = APIRouter()


async def _require_questionnaire_owner(questionnaire: Questionnaire, current_user: User) -> Trip:
    """Fail closed when a questionnaire's parent trip is missing or foreign."""
    try:
        trip = await Trip.get(ObjectId(questionnaire.trip_id))
    except InvalidId as exc:
        raise HTTPException(status_code=404, detail="Questionnaire trip not found") from exc
    if not trip:
        raise HTTPException(status_code=404, detail="Questionnaire trip not found")
    if trip.owner_id != str(current_user.id):
        raise HTTPException(status_code=403, detail="You do not have permission to manage this questionnaire")
    return trip


@router.post("", response_model=QuestionnaireResponse, status_code=status.HTTP_201_CREATED)
async def create_questionnaire(
    questionnaire_data: CreateQuestionnaireRequest,
    current_user: User = Depends(get_current_user)
):
    """Create a new questionnaire (requires authentication and trip ownership)"""
    logger.info(f"[CREATE_QUESTIONNAIRE] Creating questionnaire for trip {questionnaire_data.trip_id} by {current_user.email}")
    try:
        # Verify trip exists and user owns it
        logger.debug(f"[CREATE_QUESTIONNAIRE] Verifying trip {questionnaire_data.trip_id}")
        try:
            trip = await Trip.get(ObjectId(questionnaire_data.trip_id))
        except InvalidId:
            logger.warning(f"[CREATE_QUESTIONNAIRE] X Invalid trip ID format: {questionnaire_data.trip_id}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid trip ID format"
            )
        
        if not trip:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Trip not found"
            )
        
        if trip.owner_id != str(current_user.id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to create questionnaires for this trip"
            )
        
        # Convert questions to dict format
        questions_dict = [q.model_dump() for q in questionnaire_data.questions]
        
        # Create questionnaire with proper fields
        questionnaire = Questionnaire(
            trip_id=questionnaire_data.trip_id,
            title=questionnaire_data.title,
            description=questionnaire_data.description,
            questions=questions_dict,
            is_active=True,
            created_by=str(current_user.id)
        )
        await questionnaire.insert()
        logger.info(f"[CREATE_QUESTIONNAIRE] OK Questionnaire created for trip: {trip.id} with {len(questions_dict)} questions")
        return questionnaire.to_dict()
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[CREATE_QUESTIONNAIRE] X Failed to create questionnaire: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create questionnaire: {str(e)}"
        )


@router.get("/trip/{trip_id}", response_model=List[QuestionnaireResponse])
async def get_trip_questionnaires(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get all questionnaires for a trip (requires authentication)"""
    logger.info(f"[GET_QUESTIONNAIRES] Fetching questionnaires for trip {trip_id} by {current_user.email}")
    # Verify trip exists and user has access
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )
    
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found"
        )
    
    if trip.owner_id != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view questionnaires for this trip"
        )
    
    questionnaires = await Questionnaire.find({"trip_id": trip_id}).to_list()
    result = []
    for q in questionnaires:
        q_dict = q.to_dict()
        responses = await QuestionnaireResponseModel.find(
            QuestionnaireResponseModel.questionnaire_id == str(q.id)
        ).to_list()
        q_dict["responses"] = [
            {
                "answers": r.answers,
                "participant_id": r.participant_id,
                "completed_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in responses
        ]
        result.append(q_dict)
    return result


@router.get("/{questionnaire_id}", response_model=QuestionnaireResponse)
async def get_questionnaire(
    questionnaire_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get a questionnaire by ID (requires authentication)"""
    logger.info(f"[GET_QUESTIONNAIRE] Request for {questionnaire_id} by {current_user.email}")
    try:
        questionnaire = await Questionnaire.get(ObjectId(questionnaire_id))
    except InvalidId:
        logger.warning(f"[GET_QUESTIONNAIRE] X Invalid questionnaire ID format: {questionnaire_id}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid questionnaire ID format"
        )
    
    if not questionnaire:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Questionnaire with ID {questionnaire_id} not found"
        )
    
    await _require_questionnaire_owner(questionnaire, current_user)
    
    logger.info(f"[GET_QUESTIONNAIRE] OK Successfully retrieved questionnaire")
    return questionnaire.to_dict()


@router.post("/responses", response_model=QuestionnaireParticipantResponse, status_code=status.HTTP_201_CREATED)
async def submit_questionnaire_response(
    response_data: SubmitQuestionnaireResponseRequest,
    current_user: User = Depends(get_current_user),
):
    """Submit a response from the authenticated trip dashboard."""
    logger.info(f"[SUBMIT_RESPONSE] New response for questionnaire {response_data.questionnaire_id}")
    # Verify questionnaire exists
    try:
        questionnaire = await Questionnaire.get(ObjectId(response_data.questionnaire_id))
    except InvalidId:
        logger.warning(f"[SUBMIT_RESPONSE] X Invalid questionnaire ID format")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid questionnaire ID format"
        )
    
    if not questionnaire:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Questionnaire not found"
        )

    if not questionnaire.is_active:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Questionnaire is closed")
    trip = await _require_questionnaire_owner(questionnaire, current_user)
    if response_data.participant_id:
        try:
            participant = await Participant.get(ObjectId(response_data.participant_id))
        except InvalidId as exc:
            raise HTTPException(status_code=400, detail="Invalid participant ID format") from exc
        if not participant or participant.trip_id != str(trip.id):
            raise HTTPException(status_code=400, detail="Participant does not belong to this trip")
    
    response = QuestionnaireResponseModel(
        questionnaire_id=str(response_data.questionnaire_id),
        participant_id=response_data.participant_id,
        answers=response_data.answers,
    )
    await response.insert()
    logger.info(f"[SUBMIT_RESPONSE] ✅ Response saved: {response.id} for questionnaire {response_data.questionnaire_id}")
    logger.info(f"[SUBMIT_RESPONSE] Stored questionnaire_id (string): '{str(response_data.questionnaire_id)}'")
    logger.debug(f"[SUBMIT_RESPONSE] Response data: participant_id={response_data.participant_id}, answers_count={len(response_data.answers)}")
    return {
        "id": str(response.id),
        "participant_id": response.participant_id,
        "answers": response.answers,
        "completed_at": response.created_at.isoformat() if response.created_at else None,
        "updated_at": response.updated_at.isoformat() if response.updated_at else None,
    }


@router.put("/responses/{response_id}", response_model=QuestionnaireParticipantResponse, status_code=status.HTTP_200_OK)
async def update_questionnaire_response(
    response_id: str,
    update_data: UpdateQuestionnaireResponseRequest,
    current_user: User = Depends(get_current_user),
):
    """Update a response after authenticating the trip owner."""
    logger.info(f"[UPDATE_RESPONSE] Updating response {response_id}")
    
    # Verify response exists
    try:
        response = await QuestionnaireResponseModel.get(ObjectId(response_id))
    except InvalidId:
        logger.warning(f"[UPDATE_RESPONSE] X Invalid response ID format")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid response ID format"
        )
    
    if not response:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Response not found"
        )

    try:
        questionnaire = await Questionnaire.get(ObjectId(response.questionnaire_id))
    except InvalidId as exc:
        raise HTTPException(status_code=404, detail="Response questionnaire not found") from exc
    if not questionnaire:
        raise HTTPException(status_code=404, detail="Response questionnaire not found")
    await _require_questionnaire_owner(questionnaire, current_user)
    
    # Update answers and timestamp
    response.answers = update_data.answers
    response.updated_at = datetime.utcnow()
    await response.save()
    
    logger.info(f"[UPDATE_RESPONSE] ✅ Response updated: {response.id}")
    logger.debug(f"[UPDATE_RESPONSE] Updated answers_count={len(update_data.answers)}")
    return {
        "id": str(response.id),
        "participant_id": response.participant_id,
        "answers": response.answers,
        "completed_at": response.created_at.isoformat() if response.created_at else None,
        "updated_at": response.updated_at.isoformat() if response.updated_at else None,
    }


@router.get("/{questionnaire_id}/responses", response_model=List[QuestionnaireParticipantResponse])
async def get_questionnaire_responses(
    questionnaire_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get all responses for a questionnaire (requires authentication)"""
    # Verify questionnaire exists
    try:
        questionnaire = await Questionnaire.get(ObjectId(questionnaire_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid questionnaire ID format"
        )
    
    if not questionnaire:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Questionnaire not found"
        )
    
    await _require_questionnaire_owner(questionnaire, current_user)
    
    logger.info(f"[GET_RESPONSES] Searching for responses with questionnaire_id: '{questionnaire_id}'")
    responses = await QuestionnaireResponseModel.find({"questionnaire_id": questionnaire_id}).to_list()
    logger.info(f"[GET_RESPONSES] Found {len(responses)} responses for questionnaire {questionnaire_id}")
    if responses:
        logger.debug(f"[GET_RESPONSES] Response IDs: {[str(r.id) for r in responses]}")
        logger.debug(f"[GET_RESPONSES] First response questionnaire_id: '{responses[0].questionnaire_id}'")
    else:
        logger.warning(f"[GET_RESPONSES] No responses found. Checking all responses in collection...")
        all_responses = await QuestionnaireResponseModel.find_all().to_list()
        logger.warning(f"[GET_RESPONSES] Total responses in DB: {len(all_responses)}")
        if all_responses:
            logger.warning(f"[GET_RESPONSES] Sample questionnaire_ids in DB: {[r.questionnaire_id for r in all_responses[:5]]}")
    
    # Format responses to match frontend interface
    formatted_responses = [
        {
            "id": str(r.id),
            "participant_id": r.participant_id,
            "answers": r.answers,
            "completed_at": r.created_at.isoformat() if r.created_at else None,
            "updated_at": r.updated_at.isoformat() if r.updated_at else None,
        }
        for r in responses
    ]
    return formatted_responses


@router.delete("/{questionnaire_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_questionnaire(
    questionnaire_id: str,
    current_user: User = Depends(get_current_user)
):
    """Delete a questionnaire (requires authentication and trip ownership)"""
    try:
        questionnaire = await Questionnaire.get(ObjectId(questionnaire_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid questionnaire ID format"
        )
    
    if not questionnaire:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Questionnaire with ID {questionnaire_id} not found"
        )
    
    await _require_questionnaire_owner(questionnaire, current_user)
    
    await questionnaire.delete()
    logger.info(f"Questionnaire deleted: {questionnaire_id}")
    return None
