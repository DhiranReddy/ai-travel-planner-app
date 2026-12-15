"""
Calendar export service - generates iCal (.ics) files from itineraries.
Supports export to Google Calendar, Apple Calendar, Outlook, etc.
"""

from datetime import datetime, timedelta
from typing import Dict, Any
from icalendar import Calendar, Event
import pytz

class CalendarExportService:
    """Service for exporting itineraries to iCal format."""
    
    @staticmethod
    def generate_ical(
        trip_name: str,
        itinerary: Dict[str, Any],
        user_email: str = "user@wandrai.travel"
    ) -> str:
        """
        Generate iCal (.ics) content from an itinerary.
        
        Args:
            trip_name: Name of the trip
            itinerary: Itinerary dict with dailyPlan
            user_email: User's email for calendar
            
        Returns:
            iCal (.ics) string
        """
        cal = Calendar()
        cal.add('prodid', '-//WandrAI//Travel Planner//EN')
        cal.add('version', '2.0')
        cal.add('calscale', 'GREGORIAN')
        cal.add('method', 'PUBLISH')
        cal.add('x-wr-calname', trip_name)
        # Times are left floating (no zone): they are the destination's local times.

        daily_plan = itinerary.get('daily_schedule') or itinerary.get('dailyPlan') or []
        # UIDs must be unique across trips, or importing a second trip overwrites the first.
        uid_base = str(itinerary.get('id') or itinerary.get('_id') or trip_name)
        counter = iter(range(1, 10_000))

        def uid(kind: str) -> str:
            return f"{uid_base}-{kind}-{next(counter)}@wandrai.travel"
        
        for day_plan in daily_plan:
            date_str = day_plan.get('date')
            day_num = day_plan.get('day', 1)
            theme = day_plan.get('theme', f'Day {day_num}')
            
            if not date_str:
                continue
            
            # Parse date
            try:
                date_obj = datetime.fromisoformat(date_str.replace('Z', '+00:00')).date()
            except ValueError:
                continue
            
            # Create day event
            day_event = Event()
            day_event.add('summary', f"{theme} - {trip_name}")
            day_event.add('dtstart', date_obj)
            day_event.add('dtend', date_obj + timedelta(days=1))
            day_event.add('dtstamp', datetime.now(pytz.UTC))
            day_event.add('uid', uid(f"day{day_num}"))
            day_event['transp'] = 'TRANSPARENT'  # Mark as all-day
            
            # Add activities
            activities = day_plan.get('activities', [])
            activity_desc = '\n'.join(
                f"- {act.get('time') or 'Any time'}: {act.get('activity', 'Activity')}"
                for act in activities
            )
            if activity_desc:
                day_event.add('description', f"Activities:\n{activity_desc}")
            
            cal.add_component(day_event)
            
            # Create individual activity events
            for activity in activities:
                time_str = activity.get('time')
                activity_name = activity.get('activity', 'Activity')
                location = activity.get('location', '')
                cost = activity.get('cost', '')
                
                if not time_str:
                    continue
                
                act_event = Event()
                act_event.add('summary', activity_name)
                
                # Parse time and create datetime
                try:
                    time_parts = time_str.split(':')
                    hour = int(time_parts[0])
                    minute = int(time_parts[1]) if len(time_parts) > 1 else 0
                    event_datetime = datetime.combine(date_obj, datetime.min.time()).replace(
                        hour=hour, minute=minute
                    )
                    act_event.add('dtstart', event_datetime)
                    act_event.add('dtend', event_datetime + timedelta(hours=1))
                except (ValueError, IndexError):
                    continue
                
                if location:
                    act_event.add('location', location)
                
                description = f"Activity: {activity_name}"
                if cost:
                    description += f"\nCost: {cost}"
                if activity.get('notes'):
                    description += f"\nNotes: {activity['notes']}"
                act_event.add('description', description)
                
                act_event.add('uid', uid(f"activity{day_num}"))
                act_event.add('dtstamp', datetime.now(pytz.UTC))
                
                cal.add_component(act_event)
            
            # Add restaurant events
            restaurants = day_plan.get('restaurants', [])
            for restaurant in restaurants:
                meal = restaurant.get('meal', 'Meal')
                name = restaurant.get('name', meal)
                address = restaurant.get('address', '')
                specialty = restaurant.get('specialty', '')
                cost = restaurant.get('cost', '')
                
                rest_event = Event()
                rest_event.add('summary', f"{meal} @ {name}")
                
                # Estimate time based on meal type
                meal_times = {'Breakfast': 8, 'Lunch': 12, 'Dinner': 19}
                hour = meal_times.get(meal, 12)
                event_datetime = datetime.combine(date_obj, datetime.min.time()).replace(hour=hour)
                
                rest_event.add('dtstart', event_datetime)
                rest_event.add('dtend', event_datetime + timedelta(hours=1, minutes=30))
                
                if address:
                    rest_event.add('location', address)
                
                description = f"Restaurant: {name}"
                if specialty:
                    description += f"\nSpecialty: {specialty}"
                if cost:
                    description += f"\nCost: {cost}"
                rest_event.add('description', description)
                
                rest_event.add('uid', uid(f"meal{day_num}"))
                rest_event.add('dtstamp', datetime.now(pytz.UTC))
                
                cal.add_component(rest_event)
            
            # Add attractions
            attractions = day_plan.get('attractions', [])
            for attraction in attractions:
                attr_name = attraction.get('name', 'Attraction')
                address = attraction.get('address', '')
                cost = attraction.get('cost', '')
                duration = attraction.get('duration', '2h')
                best_time = attraction.get('best_time', 'Afternoon')
                
                attr_event = Event()
                attr_event.add('summary', attr_name)
                
                # Map best_time to hour
                time_map = {'Morning': 9, 'Afternoon': 14, 'Evening': 18}
                hour = time_map.get(best_time, 10)
                event_datetime = datetime.combine(date_obj, datetime.min.time()).replace(hour=hour)
                
                # Parse duration
                try:
                    duration_hours = int(duration.replace('h', '').split('.')[0])
                except (ValueError, AttributeError):
                    duration_hours = 2
                
                attr_event.add('dtstart', event_datetime)
                attr_event.add('dtend', event_datetime + timedelta(hours=duration_hours))
                
                if address:
                    attr_event.add('location', address)
                
                description = f"Attraction: {attr_name}"
                if cost:
                    description += f"\nEntry: {cost}"
                if duration:
                    description += f"\nDuration: {duration}"
                attr_event.add('description', description)
                
                attr_event.add('uid', uid(f"attraction{day_num}"))
                attr_event.add('dtstamp', datetime.now(pytz.UTC))
                
                cal.add_component(attr_event)
        
        return cal.to_ical().decode('utf-8')
    
    @staticmethod
    def generate_google_calendar_link(
        trip_name: str,
        start_date: str,
        end_date: str,
        description: str = ""
    ) -> str:
        """
        Generate a link to create a Google Calendar event.
        
        Args:
            trip_name: Name of the trip
            start_date: Start date (YYYY-MM-DD)
            end_date: End date (YYYY-MM-DD)
            description: Trip description
            
        Returns:
            Google Calendar creation URL
        """
        from urllib.parse import quote
        
        base_url = "https://calendar.google.com/calendar/r/eventedit"
        params = {
            'text': trip_name,
            # All-day ranges end exclusively, so the event runs to the day after end_date.
            'dates': f"{start_date.replace('-', '')}/{(datetime.strptime(end_date, '%Y-%m-%d') + timedelta(days=1)).strftime('%Y%m%d')}",
            'details': description or "Plan this trip with WandrAI",
        }
        
        query_string = '&'.join(f"{k}={quote(str(v))}" for k, v in params.items())
        return f"{base_url}?{query_string}"
