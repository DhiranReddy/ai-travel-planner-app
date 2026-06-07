"""
Tests for calendar export functionality
"""

import pytest
from datetime import datetime, date
from io import BytesIO
from icalendar import Calendar
from unittest.mock import AsyncMock, Mock, patch
from bson import ObjectId

from backend.services.calendar_export_service import CalendarExportService


class TestCalendarExportService:
    """Tests for CalendarExportService"""
    
    def test_generate_ical_basic(self):
        """Test basic iCal generation from itinerary"""
        itinerary = {
            "dailyPlan": [
                {
                    "date": "2024-12-20T00:00:00Z",
                    "day": 1,
                    "theme": "Arrival Day",
                    "activities": [
                        {
                            "time": "14:00",
                            "activity": "Arrive at airport",
                            "location": "JFK Airport",
                            "notes": "Flight AA100"
                        }
                    ],
                    "restaurants": [],
                    "attractions": []
                }
            ]
        }
        
        ical = CalendarExportService.generate_ical(
            trip_name="New York Trip",
            itinerary=itinerary,
            user_email="test@example.com"
        )
        
        assert "BEGIN:VCALENDAR" in ical
        assert "END:VCALENDAR" in ical
        assert "New York Trip" in ical
        assert "Arrival Day" in ical
        assert "Arrive at airport" in ical
    
    def test_generate_ical_with_activities(self):
        """Test iCal generation includes activities"""
        itinerary = {
            "dailyPlan": [
                {
                    "date": "2024-12-20T00:00:00Z",
                    "day": 1,
                    "theme": "City Exploration",
                    "activities": [
                        {
                            "time": "09:00",
                            "activity": "Breakfast at cafe",
                            "location": "Downtown",
                            "cost": "$15"
                        },
                        {
                            "time": "10:30",
                            "activity": "Visit museum",
                            "location": "Museum Square",
                            "cost": "$25"
                        }
                    ],
                    "restaurants": [],
                    "attractions": []
                }
            ]
        }
        
        ical = CalendarExportService.generate_ical(
            trip_name="Trip",
            itinerary=itinerary,
            user_email="test@example.com"
        )
        
        assert "Breakfast at cafe" in ical
        assert "Visit museum" in ical
        assert "Downtown" in ical
        assert "Museum Square" in ical
    
    def test_generate_ical_with_restaurants(self):
        """Test iCal generation includes restaurants"""
        itinerary = {
            "dailyPlan": [
                {
                    "date": "2024-12-20T00:00:00Z",
                    "day": 1,
                    "theme": "Food Day",
                    "activities": [],
                    "restaurants": [
                        {
                            "meal": "Dinner",
                            "name": "Fine Dining Restaurant",
                            "address": "5th Avenue",
                            "specialty": "Italian",
                            "cost": "$80"
                        }
                    ],
                    "attractions": []
                }
            ]
        }
        
        ical = CalendarExportService.generate_ical(
            trip_name="Culinary Tour",
            itinerary=itinerary,
            user_email="test@example.com"
        )
        
        assert "Fine Dining Restaurant" in ical
        assert "Italian" in ical
        assert "5th Avenue" in ical
    
    def test_generate_ical_with_attractions(self):
        """Test iCal generation includes attractions"""
        itinerary = {
            "dailyPlan": [
                {
                    "date": "2024-12-20T00:00:00Z",
                    "day": 1,
                    "theme": "Sightseeing",
                    "activities": [],
                    "restaurants": [],
                    "attractions": [
                        {
                            "name": "Statue of Liberty",
                            "address": "Liberty Island",
                            "cost": "$24",
                            "duration": "2h",
                            "best_time": "Morning"
                        }
                    ]
                }
            ]
        }
        
        ical = CalendarExportService.generate_ical(
            trip_name="US Landmarks",
            itinerary=itinerary,
            user_email="test@example.com"
        )
        
        assert "Statue of Liberty" in ical
        assert "Liberty Island" in ical
    
    def test_generate_ical_multiple_days(self):
        """Test iCal generation with multiple days"""
        itinerary = {
            "dailyPlan": [
                {
                    "date": "2024-12-20T00:00:00Z",
                    "day": 1,
                    "theme": "Day One",
                    "activities": [
                        {
                            "time": "14:00",
                            "activity": "Arrival",
                            "location": "Hotel"
                        }
                    ],
                    "restaurants": [],
                    "attractions": []
                },
                {
                    "date": "2024-12-21T00:00:00Z",
                    "day": 2,
                    "theme": "Day Two",
                    "activities": [
                        {
                            "time": "09:00",
                            "activity": "Tour",
                            "location": "City Center"
                        }
                    ],
                    "restaurants": [],
                    "attractions": []
                }
            ]
        }
        
        ical = CalendarExportService.generate_ical(
            trip_name="Multi-Day Trip",
            itinerary=itinerary,
            user_email="test@example.com"
        )
        
        assert "Day One" in ical
        assert "Day Two" in ical
        assert "Arrival" in ical
        assert "Tour" in ical
    
    def test_generate_ical_empty_daily_plan(self):
        """Test iCal generation with empty daily plan"""
        itinerary = {"dailyPlan": []}
        
        ical = CalendarExportService.generate_ical(
            trip_name="Empty Trip",
            itinerary=itinerary,
            user_email="test@example.com"
        )
        
        assert "BEGIN:VCALENDAR" in ical
        assert "END:VCALENDAR" in ical
        assert "-//Surfr//AI Travel Planner//EN" in ical
    
    def test_generate_ical_special_characters(self):
        """Test iCal generation with special characters"""
        itinerary = {
            "dailyPlan": [
                {
                    "date": "2024-12-20T00:00:00Z",
                    "day": 1,
                    "theme": "日本のツアー",  # Japanese characters
                    "activities": [
                        {
                            "time": "14:00",
                            "activity": "Visit São Paulo",
                            "location": "Montréal, Québec"
                        }
                    ],
                    "restaurants": [],
                    "attractions": []
                }
            ]
        }
        
        ical = CalendarExportService.generate_ical(
            trip_name="International Trip",
            itinerary=itinerary,
            user_email="test@example.com"
        )
        
        assert "BEGIN:VCALENDAR" in ical
        assert "END:VCALENDAR" in ical
    
    def test_generate_google_calendar_link(self):
        """Test Google Calendar link generation"""
        url = CalendarExportService.generate_google_calendar_link(
            trip_name="Paris Vacation",
            start_date="2024-12-20",
            end_date="2024-12-27",
            description="A week in Paris"
        )
        
        assert "calendar.google.com" in url
        assert "Paris%20Vacation" in url or "Paris Vacation" in url
        assert "20241220" in url
        assert "20241227" in url
    
    def test_generate_google_calendar_link_special_chars(self):
        """Test Google Calendar link with special characters"""
        url = CalendarExportService.generate_google_calendar_link(
            trip_name="Trip to São Paulo",
            start_date="2024-12-20",
            end_date="2024-12-27",
            description="Visiting Brazil"
        )
        
        assert "calendar.google.com" in url
        assert "20241220" in url
        assert "20241227" in url


class TestCalendarExportRouter:
    """Tests for calendar export router endpoints"""
    
    @pytest.mark.asyncio
    async def test_export_itinerary_ical_success(self):
        """Test successful itinerary iCal export"""
        # This would require mocking the database and authentication
        # Placeholder for integration test
        pass
    
    @pytest.mark.asyncio
    async def test_export_itinerary_ical_not_found(self):
        """Test export when itinerary doesn't exist"""
        # Placeholder for integration test
        pass
    
    @pytest.mark.asyncio
    async def test_export_itinerary_ical_unauthorized(self):
        """Test export when user is not authorized"""
        # Placeholder for integration test
        pass
    
    @pytest.mark.asyncio
    async def test_create_google_calendar_event(self):
        """Test Google Calendar event creation"""
        # Placeholder for integration test
        pass
    
    @pytest.mark.asyncio
    async def test_get_export_formats(self):
        """Test getting available export formats"""
        # Placeholder for integration test
        pass


class TestCalendarExportIntegration:
    """Integration tests for calendar export"""
    
    def test_ical_format_validation(self):
        """Validate that generated iCal file is RFC 5545 compliant"""
        itinerary = {
            "dailyPlan": [
                {
                    "date": "2024-12-20T00:00:00Z",
                    "day": 1,
                    "theme": "Day One",
                    "activities": [
                        {
                            "time": "14:00",
                            "activity": "Test Activity",
                            "location": "Test Location"
                        }
                    ],
                    "restaurants": [],
                    "attractions": []
                }
            ]
        }
        
        ical_content = CalendarExportService.generate_ical(
            trip_name="Test Trip",
            itinerary=itinerary,
            user_email="test@example.com"
        )
        
        # Verify it can be parsed as valid iCalendar
        try:
            cal = Calendar.from_ical(ical_content)
            assert cal is not None
            assert len(cal.subcomponents) > 0
        except Exception as e:
            pytest.fail(f"Generated iCal is not valid RFC 5545: {str(e)}")
    
    def test_ical_export_import_roundtrip(self):
        """Test that exported iCal can be parsed back correctly"""
        original_itinerary = {
            "dailyPlan": [
                {
                    "date": "2024-12-25T00:00:00Z",
                    "day": 1,
                    "theme": "Christmas Day",
                    "activities": [
                        {
                            "time": "10:00",
                            "activity": "Christmas Brunch",
                            "location": "Hotel Restaurant",
                            "cost": "$35"
                        }
                    ],
                    "restaurants": [
                        {
                            "meal": "Dinner",
                            "name": "Christmas Dinner Restaurant",
                            "address": "Main Street",
                            "specialty": "Traditional",
                            "cost": "$60"
                        }
                    ],
                    "attractions": []
                }
            ]
        }
        
        ical_content = CalendarExportService.generate_ical(
            trip_name="Holiday Trip",
            itinerary=original_itinerary,
            user_email="test@example.com"
        )
        
        # Parse the returned iCal
        cal = Calendar.from_ical(ical_content)
        
        # Verify essential properties are preserved
        assert cal['prodid'].to_ical().decode() == '-//Surfr//AI Travel Planner//EN'
        assert cal['version'].to_ical().decode() == '2.0'
        
        # Verify events were created
        events = [c for c in cal.subcomponents if c.name == "VEVENT"]
        assert len(events) > 0
        
        # Verify event summaries contain expected data
        event_summaries = [e.get('summary') for e in events]
        summaries_text = ' '.join(str(s) for s in event_summaries)
        assert 'Christmas' in summaries_text or 'Christmas Day' in summaries_text
