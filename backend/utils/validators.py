"""
Input validation utilities
"""

import re
from typing import Annotated, Optional
from datetime import datetime

from pydantic import AfterValidator, EmailStr

# Emails are compared as stored, so keep them lowercase everywhere they enter the system.
LowerEmail = Annotated[EmailStr, AfterValidator(str.lower)]


def drop_required_nulls(model, update_data: dict) -> dict:
    """Remove explicit nulls for fields the document can't hold as null.

    Update handlers setattr onto Beanie documents, which skips validation; a stored null in a
    required or non-Optional field would make the document unreadable afterwards.
    """
    keep_null = {n for n, f in model.model_fields.items() if not f.is_required() and "Optional" in str(f.annotation)}
    return {k: v for k, v in update_data.items() if v is not None or k in keep_null}


def is_valid_email(email: str) -> bool:
    """
    Validate email format.
    
    Args:
        email: Email address to validate
    
    Returns:
        True if valid email format
    """
    pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
    return bool(re.match(pattern, email))


def sanitize_string(value: str, max_length: Optional[int] = None) -> str:
    """
    Sanitize string input by trimming whitespace and limiting length.
    
    Args:
        value: String to sanitize
        max_length: Optional maximum length
    
    Returns:
        Sanitized string
    """
    sanitized = value.strip()
    if max_length and len(sanitized) > max_length:
        return sanitized[:max_length]
    return sanitized


def is_valid_password(password: str) -> tuple[bool, Optional[str]]:
    """
    Validate password strength.
    
    Requirements:
    - At least 8 characters
    - At least one uppercase letter
    - At least one lowercase letter
    - At least one digit
    
    Args:
        password: Password to validate
    
    Returns:
        Tuple of (is_valid, error_message)
    """
    if len(password) < 8:
        return False, "Password must be at least 8 characters long"
    
    if not re.search(r'[A-Z]', password):
        return False, "Password must contain at least one uppercase letter"
    
    if not re.search(r'[a-z]', password):
        return False, "Password must contain at least one lowercase letter"
    
    if not re.search(r'\d', password):
        return False, "Password must contain at least one digit"
    
    return True, None


def is_valid_date_range(start_date: datetime, end_date: datetime) -> tuple[bool, Optional[str]]:
    """
    Validate date range.
    
    Args:
        start_date: Start date
        end_date: End date
    
    Returns:
        Tuple of (is_valid, error_message)
    """
    if start_date >= end_date:
        return False, "End date must be after start date"
    
    if start_date < datetime.now():
        return False, "Start date cannot be in the past"
    
    # Maximum 1 year trip
    days_difference = (end_date - start_date).days
    if days_difference > 365:
        return False, "Trip duration cannot exceed 1 year"
    
    return True, None


def is_valid_phone(phone: str) -> bool:
    """
    Validate phone number format (basic validation).
    
    Args:
        phone: Phone number to validate
    
    Returns:
        True if valid format
    """
    # Remove common separators
    cleaned = re.sub(r'[\s\-\(\)\.]+', '', phone)
    
    # Check if it's 10-15 digits with optional + prefix
    pattern = r'^\+?\d{10,15}$'
    return bool(re.match(pattern, cleaned))


def is_valid_url(url: str) -> bool:
    """
    Validate URL format.
    
    Args:
        url: URL to validate
    
    Returns:
        True if valid URL format
    """
    pattern = r'^https?://[\w\-]+(\.[\w\-]+)+[/#?]?.*$'
    return bool(re.match(pattern, url))
