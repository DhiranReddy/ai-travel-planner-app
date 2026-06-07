"""
Calendar export router - endpoints for exporting itineraries to iCal format.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from bson import ObjectId
from io import BytesIO
import logging

from backend.dependencies.auth import get_current_user
from backend.models.trip import Trip
from backend.models.itinerary import Itinerary
from backend.services.calendar_export_service import CalendarExportService
from backend.utils.exceptions import TripNotFound, ItineraryNotFound

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/calendar-export", tags=["calendar-export"])


@router.get("/itineraries/{itinerary_id}/ical")
async def export_itinerary_ical(
    itinerary_id: str,
    current_user: dict = Depends(get_current_user),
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
        
        # Check authorization - user must be trip participant
        trip = await Trip.get(itinerary.trip_id)
        if not trip:
            raise TripNotFound(f"Trip not found for itinerary {itinerary_id}")
        
        # Verify user is participant
        user_id = ObjectId(current_user["sub"])
        is_participant = any(
            str(p.user_id) == str(user_id) for p in trip.participants
        )
        
        if not is_participant and str(trip.created_by) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to export this itinerary"
            )
        
        # Generate iCal content
        try:
            ical_content = CalendarExportService.generate_ical(
                trip_name=trip.name,
                itinerary=itinerary.dict(),
                user_email=current_user.get("email", "user@surfr.travel")
            )
        except Exception as e:
            logger.error(f"Failed to generate iCal for itinerary {itinerary_id}: {str(e)}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Failed to generate calendar file: {str(e)}"
            )
        
        # Return as downloadable file
        filename = f"{trip.name.replace(' ', '_')}-itinerary.ics"
        return StreamingResponse(
            iter([ical_content.encode()]),
            media_type="text/calendar",
            headers={
                "Content-Disposition": f"attachment; filename={filename}",
                "Charset": "utf-8"
            }
        )
    
    except (ItineraryNotFound, TripNotFound) as e:
        logger.warning(f"Resource not found: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except ValueError as e:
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
    current_user: dict = Depends(get_current_user),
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
        # Fetch trip
        trip = await Trip.get(ObjectId(trip_id))
        if not trip:
            raise TripNotFound(f"Trip {trip_id} not found")
        
        # Verify user is creator or participant
        user_id = ObjectId(current_user["sub"])
        is_participant = any(
            str(p.user_id) == str(user_id) for p in trip.participants
        )
        
        if not is_participant and str(trip.created_by) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to access this trip"
            )
        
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
            description=f"Trip to {trip.destination} - Planned with Surfr AI Travel Planner"
        )
        
        return {
            "google_calendar_url": google_url,
            "trip_name": trip.name,
            "destination": trip.destination,
            "start_date": start_date,
            "end_date": end_date
        }
    
    except TripNotFound:
        logger.warning(f"Trip not found: {trip_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip {trip_id} not found"
        )
    except ValueError as e:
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
    current_user: dict = Depends(get_current_user),
):
    """
    Get available export formats for an itinerary.
    
    Returns supported calendar export formats.
    """
    try:
        itinerary = await Itinerary.get(ObjectId(itinerary_id))
        if not itinerary:
            raise ItineraryNotFound(f"Itinerary {itinerary_id} not found")
        
        trip = await Trip.get(itinerary.trip_id)
        if not trip:
            raise TripNotFound(f"Trip not found for itinerary {itinerary_id}")
        
        # Verify authorization
        user_id = ObjectId(current_user["sub"])
        is_participant = any(str(p.user_id) == str(user_id) for p in trip.participants)
        
        if not is_participant and str(trip.created_by) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to access this itinerary"
            )
        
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
    
    except (ItineraryNotFound, TripNotFound):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    except ValueError:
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
