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
from backend.services.default_questionnaire import DEFAULT_TITLE, build_default_questionnaire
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


async def _member_access(trip: Trip, current_user: User) -> tuple[bool, str | None]:
    """(is_owner, caller's participant id) for the trip owner or an accepted member; else 403."""
    is_owner = trip.owner_id == str(current_user.id)
    participant = await Participant.find_one(
        {"trip_id": str(trip.id), "user_id": str(current_user.id), "status": "accepted"}
    )
    if not is_owner and not participant:
        raise HTTPException(status_code=403, detail="You do not have access to this trip's questionnaires")
    if participant:
        return is_owner, str(participant.id)
    # The owner has no participant record; their user id is their questionnaire identity.
    return is_owner, trip.owner_id if is_owner else None


async def _questionnaire_trip(questionnaire: Questionnaire) -> Trip:
    try:
        trip = await Trip.get(ObjectId(questionnaire.trip_id))
    except InvalidId as exc:
        raise HTTPException(status_code=404, detail="Questionnaire trip not found") from exc
    if not trip:
        raise HTTPException(status_code=404, detail="Questionnaire trip not found")
    return trip


def _response_payload(r, my_participant_id: str | None) -> dict:
    return {
        "id": str(r.id),
        "participant_id": r.participant_id,
        "answers": r.answers,
        "completed_at": r.created_at.isoformat() if r.created_at else None,
        "updated_at": r.updated_at.isoformat() if r.updated_at else None,
        "is_mine": bool(my_participant_id) and r.participant_id == my_participant_id,
    }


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
            detail="Failed to create questionnaire"
        )


@router.post("/trip/{trip_id}/default", response_model=QuestionnaireResponse, status_code=status.HTTP_201_CREATED)
async def add_default_questionnaire(trip_id: str, current_user: User = Depends(get_current_user)):
    """Give a trip the standard preferences questionnaire (trips made before it was automatic).

    Owner only, and idempotent: if the trip already has it, that one is returned.
    """
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid trip ID format") from exc
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.owner_id != str(current_user.id):
        raise HTTPException(status_code=403, detail="Only the trip owner can add the questionnaire")
    existing = await Questionnaire.find_one({"trip_id": trip_id, "title": DEFAULT_TITLE})
    if existing:
        return existing.to_dict()
    questionnaire = build_default_questionnaire(trip_id, str(current_user.id))
    await questionnaire.insert()
    logger.info(f"[DEFAULT_QUESTIONNAIRE] Added to trip {trip_id}")
    return questionnaire.to_dict()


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
    
    is_owner, my_participant_id = await _member_access(trip, current_user)

    questionnaires = await Questionnaire.find({"trip_id": trip_id}).to_list()
    result = []
    for q in questionnaires:
        q_dict = q.to_dict()
        responses = await QuestionnaireResponseModel.find(
            QuestionnaireResponseModel.questionnaire_id == str(q.id)
        ).to_list()
        q_dict["responses"] = [
            _response_payload(r, my_participant_id)
            for r in responses
            if is_owner or r.participant_id == my_participant_id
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
    
    await _member_access(await _questionnaire_trip(questionnaire), current_user)

    logger.info(f"[GET_QUESTIONNAIRE] OK Successfully retrieved questionnaire")
    return questionnaire.to_dict()


def _check_answers(questionnaire: Questionnaire, answers: dict) -> None:
    """Reject number answers outside a question's limits; the browser's min/max is only a hint."""
    for idx, question in enumerate(questionnaire.questions):
        if question.get("question_type") != "number":
            continue
        key = str(question.get("id") or idx)
        raw = answers.get(key)
        if raw in (None, ""):
            continue
        try:
            value = float(raw)
        except (TypeError, ValueError):
            raise HTTPException(status_code=422, detail=f"\"{question.get('question_text')}\" needs a number.")
        low, high = question.get("min_value"), question.get("max_value")
        if (low is not None and value < low) or (high is not None and value > high):
            limits = f"between {low:g} and {high:g}" if low is not None and high is not None else (
                f"at least {low:g}" if low is not None else f"at most {high:g}"
            )
            raise HTTPException(
                status_code=422,
                detail=f"\"{question.get('question_text')}\" must be {limits}.",
            )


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
    trip = await _questionnaire_trip(questionnaire)
    _, my_participant_id = await _member_access(trip, current_user)
    if not my_participant_id:
        raise HTTPException(status_code=403, detail="Only trip participants can answer questionnaires")
    _check_answers(questionnaire, response_data.answers)
    # Responses are always the caller's own; a second submit edits the first.
    response = await QuestionnaireResponseModel.find_one(
        {"questionnaire_id": str(questionnaire.id), "participant_id": my_participant_id}
    )
    if response:
        response.answers = response_data.answers
        response.updated_at = datetime.utcnow()
        await response.save()
    else:
        response = QuestionnaireResponseModel(
            questionnaire_id=str(response_data.questionnaire_id),
            participant_id=my_participant_id,
            answers=response_data.answers,
        )
        await response.insert()
    logger.info(f"[SUBMIT_RESPONSE] ✅ Response saved: {response.id} for questionnaire {response_data.questionnaire_id}")
    logger.info(f"[SUBMIT_RESPONSE] Stored questionnaire_id (string): '{str(response_data.questionnaire_id)}'")
    logger.debug(f"[SUBMIT_RESPONSE] Response data: participant_id={response_data.participant_id}, answers_count={len(response_data.answers)}")
    return _response_payload(response, my_participant_id)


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
    if not questionnaire.is_active:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Questionnaire is closed")
    is_owner, my_participant_id = await _member_access(await _questionnaire_trip(questionnaire), current_user)
    if not is_owner and response.participant_id != my_participant_id:
        raise HTTPException(status_code=403, detail="You can only edit your own answers")
    _check_answers(questionnaire, update_data.answers)
    
    # Update answers and timestamp
    response.answers = update_data.answers
    response.updated_at = datetime.utcnow()
    await response.save()
    
    logger.info(f"[UPDATE_RESPONSE] ✅ Response updated: {response.id}")
    logger.debug(f"[UPDATE_RESPONSE] Updated answers_count={len(update_data.answers)}")
    return _response_payload(response, my_participant_id)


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
    
    is_owner, my_participant_id = await _member_access(await _questionnaire_trip(questionnaire), current_user)
    responses = await QuestionnaireResponseModel.find({"questionnaire_id": questionnaire_id}).to_list()
    return [
        _response_payload(r, my_participant_id)
        for r in responses
        if is_owner or r.participant_id == my_participant_id
    ]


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
