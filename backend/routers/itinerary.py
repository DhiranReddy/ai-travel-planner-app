"""
Itinerary router - handles all itinerary-related endpoints (MongoDB/Beanie)
"""

from fastapi import APIRouter, Depends, HTTPException, status, Body
from typing import List, Optional
from bson import ObjectId
from bson.errors import InvalidId
from pydantic import BaseModel

from models.itinerary import Itinerary
from models.trip import Trip
from models.questionnaire import QuestionnaireResponse, Questionnaire
from schemas.itinerary import ItineraryResponse
from services.ai_client import ai_client
from dependencies.auth import get_current_user
from models.user import User
from utils.logging_config import logger

router = APIRouter()


class GenerateItineraryRequest(BaseModel):
    """Request schema for generating itinerary"""
    optimization_criteria: Optional[str] = None
    additional_instructions: Optional[str] = None


class OptimizeItineraryRequest(BaseModel):
    """Request schema for optimizing itinerary"""
    feedback: str
    optimization_type: str  # 'cheaper', 'faster', 'child-friendly', etc.


class PackingListRequest(BaseModel):
    """Request schema for generating a packing list"""
    itinerary_id: Optional[str] = None  # optional: include itinerary context


@router.get("/trip/{trip_id}", response_model=List[ItineraryResponse])
async def get_trip_itineraries(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get all itineraries for a trip"""
    logger.info(f"[GET_ITINERARIES] Fetching itineraries for trip {trip_id} by {current_user.email}")
    # Verify trip exists
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId:
        logger.warning(f"[GET_ITINERARIES] X Invalid trip ID format: {trip_id}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )
    
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip with ID {trip_id} not found"
        )
    
    itineraries = await Itinerary.find(Itinerary.trip_id == trip_id).to_list()
    logger.info(f"[GET_ITINERARIES] OK Found {len(itineraries)} itineraries for trip {trip_id}")
    return [i.to_dict() for i in itineraries]


@router.get("/{itinerary_id}", response_model=ItineraryResponse)
async def get_itinerary(
    itinerary_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get an itinerary by ID"""
    logger.info(f"[GET_ITINERARY] Request for {itinerary_id} by {current_user.email}")
    try:
        itinerary = await Itinerary.get(ObjectId(itinerary_id))
    except InvalidId:
        logger.warning(f"[GET_ITINERARY] X Invalid itinerary ID format: {itinerary_id}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid itinerary ID format"
        )
    
    if not itinerary:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Itinerary with ID {itinerary_id} not found"
        )
    logger.info(f"[GET_ITINERARY] OK Successfully retrieved itinerary")
    return itinerary.to_dict()


@router.post("/generate/{trip_id}", status_code=status.HTTP_202_ACCEPTED)
async def generate_itinerary(
    trip_id: str,
    request: Optional[GenerateItineraryRequest] = Body(default=None),
    current_user: User = Depends(get_current_user)
):
    """
    Generate a new itinerary for a trip using AI.
    
    This endpoint triggers the AI model to generate an itinerary based on:
    - Trip details (dates, destinations, constraints)
    - All questionnaire responses from participants
    - Optional optimization criteria
    """
    logger.info(f"[GENERATE_ITINERARY] Request for trip {trip_id} by {current_user.email}")
    # Validate trip_id
    try:
        trip_oid = ObjectId(trip_id)
    except InvalidId:
        logger.warning(f"[GENERATE_ITINERARY] X Invalid trip ID format: {trip_id}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )
    
    # Get trip details
    trip = await Trip.get(trip_oid)
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip with ID {trip_id} not found"
        )
    
    # Get all questionnaires for this trip
    questionnaires = await Questionnaire.find(Questionnaire.trip_id == trip_id).to_list()
    questionnaire_ids = [str(q.id) for q in questionnaires]
    
    # Get all responses for these questionnaires
    responses = await QuestionnaireResponse.find(
        {"questionnaire_id": {"$in": questionnaire_ids}}
    ).to_list()
    
    # Prepare trip data
    trip_data = {
        "id": str(trip.id),
        "name": trip.name,
        "startDate": str(trip.start_date),
        "endDate": str(trip.end_date),
        "origin": trip.origin,
        "destinations": trip.destinations,
        "constraints": trip.constraints
    }
    
    # Prepare responses data
    responses_data = [
        {
            "participantId": str(r.participant_id),
            "answers": r.answers,
            "additionalNotes": getattr(r, 'additional_notes', None)
        }
        for r in responses
    ]
    
    try:
        # Call AI service to generate itinerary
        ai_result = await ai_client.generate_itinerary(
            trip=trip_data,
            responses=responses_data,
            optimization_criteria=request.optimization_criteria if request else None,
            additional_instructions=request.additional_instructions if request else None
        )
        
        # Get the latest version number
        latest_itinerary = await Itinerary.find(
            Itinerary.trip_id == trip_id
        ).sort("-version").first_or_none()
        
        next_version = (latest_itinerary.version + 1) if latest_itinerary else 1
        
        # Save itinerary to database
        # ai_result["recommendations"] may be a list [{type,name,...}] or a dict {accommodations:[],transportation:[]}
        recs = ai_result.get("recommendations", [])
        if isinstance(recs, dict):
            accommodations = recs.get("accommodations", [])
            transportation = recs.get("transportation", [])
        else:
            # List of {type, name, description} — split by type
            accommodations = [r for r in recs if isinstance(r, dict) and r.get("type") in ("accommodation", "hotel")]
            transportation = [r for r in recs if isinstance(r, dict) and r.get("type") in ("transportation", "transport")]

        new_itinerary = Itinerary(
            trip_id=trip_id,
            version=next_version,
            daily_schedule=ai_result.get("daily_schedule", ai_result.get("dailyPlan", [])),
            accommodations=accommodations or None,
            transportation=transportation or None,
            estimated_cost=ai_result.get("estimated_cost", ai_result.get("budgetEstimate", ai_result.get("estimatedCost", {})))
        )
        
        await new_itinerary.insert()
        
        return {
            "message": "Itinerary generated successfully",
            "trip_id": trip_id,
            "itinerary_id": str(new_itinerary.id),
            "version": new_itinerary.version,
            "status": "completed"
        }
    except ValueError as e:
        # AI service specific errors
        logger.error(f"AI service error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"AI service error: {str(e)}"
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to generate itinerary: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate itinerary: {str(e)}"
        )


@router.post("/{itinerary_id}/optimize", response_model=ItineraryResponse)
async def optimize_itinerary(
    itinerary_id: str,
    request: OptimizeItineraryRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Optimize an existing itinerary based on feedback.
    
    - **feedback**: User feedback about the itinerary
    - **optimization_type**: Type of optimization (cheaper, faster, child-friendly, etc.)
    """
    # Validate ID
    try:
        itinerary_oid = ObjectId(itinerary_id)
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid itinerary ID format"
        )
    
    # Get existing itinerary
    itinerary = await Itinerary.get(itinerary_oid)
    if not itinerary:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Itinerary with ID {itinerary_id} not found"
        )
    
    try:
        # Call AI service to optimize
        ai_result = await ai_client.optimize_itinerary(
            current_itinerary={
                "dailyPlan": itinerary.daily_schedule,
                "accommodations": itinerary.accommodations,
                "transportation": itinerary.transportation,
                "estimatedCost": itinerary.estimated_cost
            },
            feedback=request.feedback,
            optimization_type=request.optimization_type
        )
        
        # Create new version
        new_itinerary = Itinerary(
            trip_id=itinerary.trip_id,
            version=itinerary.version + 1,
            daily_schedule=ai_result.get("daily_schedule", ai_result.get("dailyPlan", itinerary.daily_schedule)),
            accommodations=ai_result.get("accommodations", itinerary.accommodations),
            transportation=ai_result.get("transportation", itinerary.transportation),
            estimated_cost=ai_result.get("estimated_cost", ai_result.get("estimatedCost", itinerary.estimated_cost))
        )
        
        await new_itinerary.insert()
        
        return new_itinerary.to_dict()
        
    except Exception as e:
        logger.error(f"Error optimizing itinerary: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error optimizing itinerary: {str(e)}"
        )


@router.delete("/{itinerary_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_itinerary(
    itinerary_id: str,
    current_user: User = Depends(get_current_user)
):
    """Delete an itinerary"""
    try:
        itinerary_oid = ObjectId(itinerary_id)
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid itinerary ID format"
        )
    
    itinerary = await Itinerary.get(itinerary_oid)
    if not itinerary:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Itinerary with ID {itinerary_id} not found"
        )
    
    await itinerary.delete()
    return None


@router.post("/packing-list/{trip_id}")
async def generate_packing_list(
    trip_id: str,
    request: Optional[PackingListRequest] = Body(default=None),
    current_user: User = Depends(get_current_user)
):
    """
    Generate an AI-powered packing list for a trip.

    Optionally pass an itinerary_id to enhance suggestions with planned activities.
    """
    logger.info(f"[PACKING_LIST] Generating for trip {trip_id} by {current_user.email}")

    try:
        trip_oid = ObjectId(trip_id)
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )

    trip = await Trip.get(trip_oid)
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip with ID {trip_id} not found"
        )

    # Optionally fetch itinerary for richer context
    itinerary_data = None
    itinerary_id = request.itinerary_id if request else None
    if itinerary_id:
        try:
            itinerary = await Itinerary.get(ObjectId(itinerary_id))
            if itinerary:
                itinerary_data = itinerary.to_dict()
        except Exception:
            pass  # itinerary context is optional

    trip_data = {
        "name": trip.name,
        "startDate": trip.start_date.isoformat() if trip.start_date else None,
        "endDate": trip.end_date.isoformat() if trip.end_date else None,
        "destinations": trip.destinations if hasattr(trip, "destinations") else [trip.destination] if hasattr(trip, "destination") else [],
        "budget": getattr(trip, "budget", None),
        "maxParticipants": getattr(trip, "max_participants", None),
        "travelStyle": getattr(trip, "travel_style", None),
    }

    try:
        result = await ai_client.generate_packing_list(
            trip_data=trip_data,
            itinerary_data=itinerary_data
        )
        logger.info(f"[PACKING_LIST] OK Generated successfully for trip {trip_id}")
        return result
    except Exception as e:
        logger.error(f"[PACKING_LIST] Error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error generating packing list: {str(e)}"
        )
