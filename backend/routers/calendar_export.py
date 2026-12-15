"""
Calendar export router - endpoints for exporting itineraries to iCal format.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from bson import ObjectId
from bson.errors import InvalidId
import logging
import re
from urllib.parse import quote

from backend.dependencies.auth import get_current_user
from backend.models.trip import Trip
from backend.models.itinerary import Itinerary
from backend.models.participant import Participant, ParticipantStatus
from backend.models.user import User
from backend.services.calendar_export_service import CalendarExportService
from backend.utils.exceptions import TripNotFound, ItineraryNotFound

logger = logging.getLogger(__name__)
router = APIRouter()


async def _get_authorized_trip(trip_id: str, current_user: User) -> Trip:
    """Load a trip only for its owner or an accepted participant."""
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid trip ID format") from exc
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    user_id = str(current_user.id)
    if trip.owner_id == user_id:
        return trip
    participant = await Participant.find_one(
        {
            "trip_id": str(trip.id),
            "user_id": user_id,
            "status": ParticipantStatus.ACCEPTED.value,
        }
    )
    if not participant:
        raise HTTPException(status_code=403, detail="Not authorized to access this trip")
    return trip


@router.get("/itineraries/{itinerary_id}/ical")
async def export_itinerary_ical(
    itinerary_id: str,
    current_user: User = Depends(get_current_user),
):
    """
    Export itinerary as iCal (.ics) file for import into calendar applications.
    
    Args:
        itinerary_id: ID of the itinerary to export
        current_user: Authenticated user
        
    Returns:
        iCal file as downloadable attachment
        
    Raises:
        404: Itinerary not found or user doesn't have access
        400: Invalid itinerary data
    """
    try:
        # Fetch itinerary
        itinerary = await Itinerary.get(ObjectId(itinerary_id))
        if not itinerary:
            raise ItineraryNotFound(f"Itinerary {itinerary_id} not found")
        
        trip = await _get_authorized_trip(itinerary.trip_id, current_user)
        
        # Generate iCal content
        try:
            ical_content = CalendarExportService.generate_ical(
                trip_name=trip.name,
                itinerary=itinerary.dict(),
                user_email=current_user.email or "user@wandrai.travel"
            )
        except Exception as e:
            logger.error(f"Failed to generate iCal for itinerary {itinerary_id}: {str(e)}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Failed to generate calendar file"
            )
        
        # Return as downloadable file
        ascii_name = re.sub(r"[^A-Za-z0-9_-]+", "_", trip.name).strip("_") or "trip"
        utf8_name = quote(f"{trip.name}-itinerary.ics")
        return StreamingResponse(
            iter([ical_content.encode()]),
            media_type="text/calendar",
            headers={
                "Content-Disposition": f"attachment; filename=\"{ascii_name}-itinerary.ics\"; filename*=UTF-8''{utf8_name}",
                "Charset": "utf-8"
            }
        )
    
    except HTTPException:
        raise
    except (ItineraryNotFound, TripNotFound) as e:
        logger.warning(f"Resource not found: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except (ValueError, InvalidId) as e:
        logger.error(f"Invalid ID format: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid itinerary ID format"
        )
    except Exception as e:
        logger.error(f"Unexpected error exporting itinerary: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to export itinerary"
        )


@router.post("/trips/{trip_id}/google-calendar")
async def create_google_calendar_event(
    trip_id: str,
    current_user: User = Depends(get_current_user),
):
    """
    Generate Google Calendar creation link for a trip.
    
    Redirects user to Google Calendar with trip details pre-filled.
    
    Args:
        trip_id: ID of the trip
        current_user: Authenticated user
        
    Returns:
        Google Calendar creation URL
    """
    try:
        trip = await _get_authorized_trip(trip_id, current_user)
        
        # Generate Google Calendar link
        start_date = trip.start_date.strftime("%Y-%m-%d") if trip.start_date else ""
        end_date = trip.end_date.strftime("%Y-%m-%d") if trip.end_date else ""
        
        if not start_date or not end_date:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Trip must have start and end dates"
            )
        
        google_url = CalendarExportService.generate_google_calendar_link(
            trip_name=trip.name,
            start_date=start_date,
            end_date=end_date,
            description=f"Trip to {', '.join(trip.destinations)} - Planned with WandrAI"
        )
        
        return {
            "google_calendar_url": google_url,
            "trip_name": trip.name,
            "destinations": trip.destinations,
            "start_date": start_date,
            "end_date": end_date
        }
    
    except HTTPException:
        raise
    except TripNotFound:
        logger.warning(f"Trip not found: {trip_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip {trip_id} not found"
        )
    except (ValueError, InvalidId) as e:
        logger.error(f"Invalid ID format: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )
    except Exception as e:
        logger.error(f"Error generating Google Calendar link: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate calendar link"
        )


@router.get("/itineraries/{itinerary_id}/export-formats")
async def get_export_formats(
    itinerary_id: str,
    current_user: User = Depends(get_current_user),
):
    """
    Get available export formats for an itinerary.
    
    Returns supported calendar export formats.
    """
    try:
        itinerary = await Itinerary.get(ObjectId(itinerary_id))
        if not itinerary:
            raise ItineraryNotFound(f"Itinerary {itinerary_id} not found")
        
        trip = await _get_authorized_trip(itinerary.trip_id, current_user)
        
        return {
            "formats": [
                {
                    "format": "ical",
                    "name": "iCalendar (.ics)",
                    "description": "Import into Google Calendar, Apple Calendar, Outlook",
                    "endpoint": f"/calendar-export/itineraries/{itinerary_id}/ical",
                    "mime_type": "text/calendar"
                },
                {
                    "format": "google_calendar",
                    "name": "Google Calendar Link",
                    "description": "Create event directly in Google Calendar",
                    "endpoint": f"/calendar-export/trips/{trip.id}/google-calendar",
                    "mime_type": "text/html"
                }
            ],
            "itinerary_id": itinerary_id,
            "trip_id": str(trip.id),
            "trip_name": trip.name
        }
    
    except HTTPException:
        raise
    except (ItineraryNotFound, TripNotFound):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resource not found")
    except (ValueError, InvalidId):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid ID format"
        )
    except Exception as e:
        logger.error(f"Error getting export formats: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve export formats"
        )
