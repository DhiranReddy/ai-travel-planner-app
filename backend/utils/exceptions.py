"""
Custom exception classes for domain-specific errors
"""

from fastapi import HTTPException, status


class TravelPlannerException(HTTPException):
    """Base exception for all WandrAI errors"""
    def __init__(self, detail: str, status_code: int = status.HTTP_400_BAD_REQUEST):
        super().__init__(status_code=status_code, detail=detail)


class AuthenticationError(TravelPlannerException):
    """Raised when authentication fails"""
    def __init__(self, detail: str = "Invalid credentials"):
        super().__init__(detail=detail, status_code=status.HTTP_401_UNAUTHORIZED)


class AuthorizationError(TravelPlannerException):
    """Raised when user lacks permission for an action"""
    def __init__(self, detail: str = "You don't have permission to perform this action"):
        super().__init__(detail=detail, status_code=status.HTTP_403_FORBIDDEN)


class ResourceNotFoundError(TravelPlannerException):
    """Raised when a requested resource doesn't exist"""
    def __init__(self, resource: str = "Resource", resource_id: str = ""):
        detail = f"{resource} not found"
        if resource_id:
            detail = f"{resource} with ID {resource_id} not found"
        super().__init__(detail=detail, status_code=status.HTTP_404_NOT_FOUND)


class DuplicateResourceError(TravelPlannerException):
    """Raised when attempting to create a duplicate resource"""
    def __init__(self, resource: str = "Resource", field: str = ""):
        detail = f"{resource} already exists"
        if field:
            detail = f"{resource} with this {field} already exists"
        super().__init__(detail=detail, status_code=status.HTTP_409_CONFLICT)


class ValidationError(TravelPlannerException):
    """Raised when input validation fails"""
    def __init__(self, detail: str):
        super().__init__(detail=detail, status_code=status.HTTP_422_UNPROCESSABLE_ENTITY)


class ExternalServiceError(TravelPlannerException):
    """Raised when external service call fails"""
    def __init__(self, service: str, detail: str = ""):
        message = f"{service} service is unavailable"
        if detail:
            message = f"{service} error: {detail}"
        super().__init__(detail=message, status_code=status.HTTP_503_SERVICE_UNAVAILABLE)


class DatabaseError(TravelPlannerException):
    """Raised when database operation fails"""
    def __init__(self, detail: str = "Database operation failed"):
        super().__init__(detail=detail, status_code=status.HTTP_500_INTERNAL_SERVER_ERROR)


class TripNotFound(ResourceNotFoundError):
    """Raised when a trip is not found"""
    def __init__(self, detail: str = "Trip not found"):
        super().__init__(resource="Trip", resource_id=detail)


class ItineraryNotFound(ResourceNotFoundError):
    """Raised when an itinerary is not found"""
    def __init__(self, detail: str = "Itinerary not found"):
        super().__init__(resource="Itinerary", resource_id=detail)


class ParticipantNotFound(ResourceNotFoundError):
    """Raised when a participant is not found"""
    def __init__(self, detail: str = "Participant not found"):
        super().__init__(resource="Participant", resource_id=detail)


class UserNotFound(ResourceNotFoundError):
    """Raised when a user is not found"""
    def __init__(self, detail: str = "User not found"):
        super().__init__(resource="User", resource_id=detail)


class TripNotFoundError(ResourceNotFoundError):
    """Raised when a trip is not found (alternative name)"""
    def __init__(self, trip_id: str = ""):
        detail = f"Trip with ID {trip_id} not found" if trip_id else "Trip not found"
        super().__init__(resource="Trip", resource_id=detail)


class UnauthorizedError(AuthorizationError):
    """Raised when user is unauthorized to perform an action"""
    def __init__(self, detail: str = "You don't have permission to perform this action"):
        super().__init__(detail=detail)

