from typing import List, Dict, Any, Optional
import os
import json
import re
from datetime import datetime, timedelta
import asyncio
from .destination_knowledge import get_destination_info, get_day_plan_for_destination, get_specific_activities
from .hf_client import get_hf_client

class ItineraryGenerator:
    """
    Service for generating AI-powered travel itineraries using HuggingFace InferenceClient.
    """
    
    def __init__(self):
        self.hf_client = get_hf_client()
        self.temperature = float(os.getenv("TEMPERATURE", "0.7"))
        self.max_tokens = int(os.getenv("MAX_NEW_TOKENS", "8192"))
    
    async def generate(
        self,
        trip: Dict[str, Any],
        responses: List[Any],
        optimization_criteria: Optional[str] = None,
        additional_instructions: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Generate a complete itinerary based on trip details and participant responses.
        """
        
        # Extract trip details
        try:
            start_date = datetime.fromisoformat(trip.get("startDate", "").replace("Z", "+00:00"))
            end_date = datetime.fromisoformat(trip.get("endDate", "").replace("Z", "+00:00"))
            duration = (end_date - start_date).days + 1
        except:
            start_date = datetime.now()
            duration = 3
        
        trip_name = trip.get('name', 'Trip')
        destinations = trip.get('destinations', [trip.get('destination', 'Unknown')])
        if isinstance(destinations, str):
            destinations = [destinations]
        origin = trip.get('origin', 'Unknown')
        
        # Extract preferences from responses
        preferences = self._extract_preferences(responses)
        group_voting_context = self._format_group_voting_context(trip.get("groupVoting"))
        
        # Build dynamic prompt using HF client
        prompt = self.hf_client.build_itinerary_prompt(
            trip_name=trip_name,
            destinations=destinations,
            duration=duration,
            start_date=start_date.strftime('%Y-%m-%d'),
            origin=origin,
            preferences=preferences,
            group_voting_context=group_voting_context,
            optimization_criteria=optimization_criteria,
            additional_instructions=additional_instructions
        )
        
        try:
            print(f"🤖 Generating {duration}-day itinerary for {', '.join(destinations)}...")
            
            # Call HuggingFace InferenceClient (pass system message for stronger instruction following)
            result = await self.hf_client.generate_text(
                prompt=prompt,
                max_new_tokens=self.max_tokens,
                temperature=self.temperature,
                system_message=self.hf_client.get_last_system_message()
            )
            
            if result and len(result.strip()) > 100:
                print(f"✓ Itinerary generated successfully ({len(result)} chars)")
                return self._parse_response(result, trip)
            else:
                print("⚠ AI response too short or empty, using fallback")
                return self._generate_fallback_itinerary(trip)
            
        except Exception as e:
            print(f"✗ Error generating itinerary: {str(e)}")
            return self._generate_fallback_itinerary(trip)
    
    async def optimize(
        self,
        current_itinerary: Dict[str, Any],
        feedback: str,
        optimization_type: str
    ) -> Dict[str, Any]:
        """
        Optimize an existing itinerary based on user feedback using dynamic HF prompts.
        """
        
        # Build optimization prompt using HF client
        prompt = self.hf_client.build_optimization_prompt(
            current_itinerary=current_itinerary,
            feedback=feedback,
            optimization_type=optimization_type
        )
        
        try:
            print(f"🔧 Optimizing itinerary based on: {optimization_type}")
            
            # Call HuggingFace InferenceClient
            result = await self.hf_client.generate_text(
                prompt=prompt,
                max_new_tokens=self.max_tokens,
                temperature=self.temperature
            )
            
            if result:
                print("✓ Itinerary optimized successfully")
                return self._parse_response(result, current_itinerary.get("trip", {}))
            else:
                print("⚠ Optimization failed, returning original")
                return current_itinerary
                
        except Exception as e:
            print(f"✗ Error optimizing itinerary: {str(e)}")
            return current_itinerary

    async def generate_packing_list(
        self,
        trip: Dict[str, Any],
        itinerary: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """
        Generate a packing list for a trip using AI.

        Args:
            trip: Trip data (name, dates, destinations, constraints, etc.)
            itinerary: Optional existing itinerary to extract activity context from

        Returns:
            Dict with 'categories' list and 'tips' list
        """
        # ── Trip metadata ────────────────────────────────────────────
        trip_name = trip.get("name", "Trip")
        destinations = trip.get("destinations", [trip.get("destination", "Unknown")])
        if isinstance(destinations, str):
            destinations = [destinations]

        try:
            start_date = datetime.fromisoformat(
                trip.get("startDate", "").replace("Z", "+00:00")
            )
            end_date = datetime.fromisoformat(
                trip.get("endDate", "").replace("Z", "+00:00")
            )
            duration = max((end_date - start_date).days + 1, 1)
        except Exception:
            start_date = datetime.now()
            duration = 3

        constraints_parts = []
        if trip.get("budget"):
            constraints_parts.append(f"Budget: {trip['budget']}")
        if trip.get("maxParticipants"):
            constraints_parts.append(f"Group size: {trip['maxParticipants']}")
        if trip.get("travelStyle"):
            constraints_parts.append(f"Travel style: {trip['travelStyle']}")
        constraints = "; ".join(constraints_parts) if constraints_parts else ""

        # ── Extract activity context from itinerary ──────────────────
        activities_summary = "General sightseeing and leisure"
        if itinerary:
            daily_plan = itinerary.get(
                "dailyPlan", itinerary.get("daily_schedule", [])
            )
            activity_names: list[str] = []
            for day in daily_plan[:3]:  # summarise first 3 days
                for a in day.get("activities", []):
                    name = a.get("activity", "")
                    if name:
                        activity_names.append(name)
                for a in day.get("attractions", []):
                    name = a.get("name", "")
                    if name:
                        activity_names.append(name)
            if activity_names:
                activities_summary = "; ".join(activity_names[:8])

        # ── Build prompt & call AI ───────────────────────────────────
        prompt = self.hf_client.build_packing_list_prompt(
            trip_name=trip_name,
            destinations=destinations,
            duration=duration,
            start_date=start_date.strftime("%Y-%m-%d"),
            activities_summary=activities_summary,
            constraints=constraints
        )

        try:
            print(f"🧳 Generating packing list for {', '.join(destinations)} ({duration} days)…")

            result = await self.hf_client.generate_text(
                prompt=prompt,
                max_new_tokens=min(self.max_tokens, 4096),
                temperature=self.temperature,
                system_message=self.hf_client.get_last_system_message()
            )

            if result and len(result.strip()) > 50:
                print(f"✓ Packing list generated ({len(result)} chars)")
                parsed = self._parse_packing_list(result)
                if parsed:
                    return parsed

            print("⚠ Packing list generation failed — returning fallback")
            return self._fallback_packing_list(destinations, duration)

        except Exception as e:
            print(f"✗ Error generating packing list: {str(e)}")
            return self._fallback_packing_list(destinations, duration)

    def _parse_packing_list(self, raw: str) -> Optional[Dict[str, Any]]:
        """Extract and validate the packing list JSON from the raw AI response."""
        try:
            # Strip markdown fences if present
            text = raw.strip()
            text = re.sub(r"^```(?:json)?\s*", "", text)
            text = re.sub(r"\s*```$", "", text)

            # Find the outermost JSON object
            start = text.find("{")
            end = text.rfind("}") + 1
            if start == -1 or end == 0:
                return None

            data = json.loads(text[start:end])
            if "categories" in data and isinstance(data["categories"], list):
                return data
            return None
        except Exception:
            return None

    def _fallback_packing_list(
        self, destinations: list, duration: int
    ) -> Dict[str, Any]:
        """Return a reasonable generic packing list when the AI fails."""
        return {
            "categories": [
                {
                    "name": "Clothing",
                    "items": [
                        {"item": "T-shirts / tops", "essential": True, "quantity": str(min(duration + 1, 7)), "note": ""},
                        {"item": "Trousers / jeans", "essential": True, "quantity": "2-3", "note": ""},
                        {"item": "Underwear & socks", "essential": True, "quantity": str(min(duration + 1, 7)), "note": ""},
                        {"item": "Light jacket or hoodie", "essential": True, "quantity": "1", "note": "Evenings can be cool"},
                        {"item": "Comfortable walking shoes", "essential": True, "quantity": "1 pair", "note": ""},
                        {"item": "Flip flops / sandals", "essential": False, "quantity": "1 pair", "note": ""},
                    ],
                },
                {
                    "name": "Documents",
                    "items": [
                        {"item": "Passport / ID", "essential": True, "quantity": "1", "note": "Check expiry date"},
                        {"item": "Travel insurance documents", "essential": True, "quantity": "1", "note": "Digital copy also recommended"},
                        {"item": "Flight / transport tickets", "essential": True, "quantity": "1", "note": ""},
                        {"item": "Accommodation confirmations", "essential": True, "quantity": "1", "note": ""},
                        {"item": "Local currency / credit cards", "essential": True, "quantity": "—", "note": "Notify your bank before travelling"},
                    ],
                },
                {
                    "name": "Toiletries",
                    "items": [
                        {"item": "Toothbrush & toothpaste", "essential": True, "quantity": "1 each", "note": ""},
                        {"item": "Shampoo & conditioner", "essential": True, "quantity": "Travel size", "note": ""},
                        {"item": "Deodorant", "essential": True, "quantity": "1", "note": ""},
                        {"item": "Sunscreen SPF 50+", "essential": True, "quantity": "1 bottle", "note": ""},
                        {"item": "Prescription medications", "essential": True, "quantity": "Full supply +2 days", "note": "Carry in hand luggage"},
                    ],
                },
                {
                    "name": "Electronics",
                    "items": [
                        {"item": "Phone + charger", "essential": True, "quantity": "1", "note": ""},
                        {"item": "Universal travel adapter", "essential": True, "quantity": "1", "note": ""},
                        {"item": "Portable power bank", "essential": False, "quantity": "1", "note": "10 000 mAh minimum recommended"},
                        {"item": "Camera", "essential": False, "quantity": "1", "note": ""},
                    ],
                },
                {
                    "name": "Activities",
                    "items": [
                        {"item": "Day backpack / tote bag", "essential": True, "quantity": "1", "note": ""},
                        {"item": "Reusable water bottle", "essential": True, "quantity": "1", "note": ""},
                        {"item": "Sunglasses", "essential": False, "quantity": "1", "note": ""},
                        {"item": "Travel umbrella / rain poncho", "essential": False, "quantity": "1", "note": ""},
                    ],
                },
            ],
            "tips": [
                "Roll clothes instead of folding to save space and reduce wrinkles.",
                "Pack a change of clothes in your carry-on in case checked luggage is delayed.",
                "Use packing cubes to keep your bag organised.",
                "Leave space in your bag for souvenirs.",
            ],
        }

    def _extract_preferences(self, responses: List[Any]) -> str:
        """
        Extract and format user preferences from questionnaire responses.
        """
        if not responses:
            return "No specific preferences provided"
        
        preferences = []
        
        for response in responses:
            if isinstance(response, dict):
                answers = response.get("answers", [])
                for answer in answers:
                    if isinstance(answer, dict):
                        question = answer.get("question", "")
                        value = answer.get("value", "")
                        if question and value:
                            preferences.append(f"- {question}: {value}")
        
        return "\n".join(preferences) if preferences else "No specific preferences provided"

    def _format_group_voting_context(self, voting_payload: Optional[Dict[str, Any]]) -> str:
        """Convert poll winners and poll options into a compact prompt section."""
        if not voting_payload or not isinstance(voting_payload, dict):
            return "No group voting data provided."

        winners = voting_payload.get("winnersByCategory") or {}
        polls = voting_payload.get("polls") or []
        if not winners and not polls:
            return "No group voting data provided."

        lines: List[str] = []

        if winners:
            lines.append("Confirmed winners by category:")
            for category in ["destination", "activity", "date"]:
                winner = winners.get(category)
                if winner and winner.get("winnerLabel"):
                    lines.append(f"- {category}: {winner['winnerLabel']}")

        if polls:
            lines.append("Poll details:")
            for poll in polls[:12]:
                if not isinstance(poll, dict):
                    continue
                category = poll.get("category", "unknown")
                title = poll.get("title", "Untitled poll")
                winner_label = poll.get("winnerLabel")
                total_votes = poll.get("totalVotes", 0)
                options = poll.get("options") or []
                option_summary = ", ".join(
                    f"{opt.get('label', 'option')} ({opt.get('voteCount', 0)} votes)"
                    for opt in options[:6]
                    if isinstance(opt, dict)
                )
                lines.append(
                    f"- [{category}] {title} | winner: {winner_label or 'not selected'} | "
                    f"total votes: {total_votes} | options: {option_summary or 'none'}"
                )

        return "\n".join(lines) if lines else "No group voting data provided."

    def _deduplicate_days(self, days: list) -> list:
        """
        Remove duplicate restaurants, activities, and attractions across days.
        Keeps the first occurrence; removes any later day that re-uses the same name.
        """
        seen_restaurants:  set = set()
        seen_activities:   set = set()
        seen_attractions:  set = set()

        def norm(s: str) -> str:
            return s.strip().lower()

        for day in days:
            # Restaurants: deduplicate by name
            unique_restaurants = []
            for r in day.get("restaurants", []):
                key = norm(r.get("name", ""))
                if key and key not in seen_restaurants:
                    seen_restaurants.add(key)
                    unique_restaurants.append(r)
            day["restaurants"] = unique_restaurants

            # Activities: deduplicate by activity text
            unique_activities = []
            for a in day.get("activities", []):
                key = norm(a.get("activity", ""))
                if key and key not in seen_activities:
                    seen_activities.add(key)
                    unique_activities.append(a)
            day["activities"] = unique_activities

            # Attractions: deduplicate by name
            unique_attractions = []
            for a in day.get("attractions", []):
                key = norm(a.get("name", ""))
                if key and key not in seen_attractions:
                    seen_attractions.add(key)
                    unique_attractions.append(a)
            day["attractions"] = unique_attractions

        return days

    def _extract_specific_places(self, text: str) -> bool:
        """
        Check if the response contains specific place names (not generic).
        Returns True if specific places are found.
        """
        # Generic terms that indicate non-specific responses
        generic_terms = [
            "local restaurant", "famous landmark", "popular attraction",
            "city center", "main square", "typical", "traditional spot",
            "well-known", "renowned place", "historic site" 
        ]
        
        text_lower = text.lower()
        
        # If contains too many generic terms, it's not specific enough
        generic_count = sum(1 for term in generic_terms if term in text_lower)
        
        # Check for proper nouns (capitalized words that aren't at start of sentences)
        import re
        proper_nouns = re.findall(r'(?<!^)(?<=[.!?]\s)[A-Z][a-z]+(?:\s[A-Z][a-z]+)*', text)
        
        # Consider it specific if we have proper nouns and few generic terms
        return len(proper_nouns) > 3 and generic_count < 5
    
    def _parse_response(self, ai_response: str, trip: Dict[str, Any]) -> Dict[str, Any]:
        """
        Parse AI response into structured itinerary format.
        Handles JSON output with restaurants and attractions per day.
        """
        
        # Strip markdown code fences if present (```json ... ```)
        cleaned = ai_response.strip()
        if cleaned.startswith("```"):
            # Remove opening fence
            cleaned = re.sub(r'^```(?:json)?\s*', '', cleaned, flags=re.MULTILINE)
            # Remove closing fence
            cleaned = re.sub(r'\s*```\s*$', '', cleaned.strip())
            cleaned = cleaned.strip()

        # Try to extract JSON if present
        try:
            start_idx = cleaned.find("{")
            end_idx = cleaned.rfind("}") + 1
            
            if start_idx != -1 and end_idx > start_idx:
                json_str = cleaned[start_idx:end_idx]
                parsed = json.loads(json_str)
                
                # Normalise: accept either "dailyPlan" or "daily_schedule" key
                if "dailyPlan" in parsed and "daily_schedule" not in parsed:
                    days = parsed["dailyPlan"]
                    # Ensure each day has restaurants and attractions arrays
                    for d in days:
                        d.setdefault("restaurants", [])
                        d.setdefault("attractions", [])
                        for act in d.get("activities", []):
                            act.setdefault("notes", act.pop("details", ""))
                    parsed["daily_schedule"] = days
                    del parsed["dailyPlan"]

                # Deduplicate restaurants, activities, attractions across days
                parsed["daily_schedule"] = self._deduplicate_days(parsed.get("daily_schedule", []))

                # Normalise budget key
                if "budgetEstimate" in parsed and "estimated_cost" not in parsed:
                    parsed["estimated_cost"] = parsed.pop("budgetEstimate")

                return parsed
        except Exception as e:
            print(f"⚠ JSON parse failed: {e}")
            print("↩ Falling back to text-based itinerary parsing")
        
        # If JSON parsing fails, create structured response from text
        lines = ai_response.strip().split("\n")
        
        # Calculate trip duration
        try:
            start_date = datetime.fromisoformat(trip.get("startDate", "").replace("Z", "+00:00"))
            end_date = datetime.fromisoformat(trip.get("endDate", "").replace("Z", "+00:00"))
            duration = (end_date - start_date).days + 1
        except:
            duration = 3
            start_date = datetime.now()
        
        daily_plan = []
        current_day = None
        current_activities = []
        
        for line in lines:
            line = line.strip()
            
            # Detect day headers
            if line.lower().startswith("day ") or line.lower().startswith("**day "):
                if current_day:
                    daily_plan.append({
                        "day": current_day,
                        "date": (start_date + timedelta(days=current_day-1)).strftime("%Y-%m-%d"),
                        "activities": current_activities,
                        "restaurants": [],
                        "attractions": [],
                        "estimatedBudget": 100 + (current_day * 20)
                    })
                
                # Extract day number
                try:
                    day_num = int(''.join(filter(str.isdigit, line.split(":")[0])))
                    current_day = day_num
                    current_activities = []
                except:
                    print(f"⚠ Could not parse day number from line: {line}")
            
            elif line and current_day and not line.startswith("#") and len(line) > 3:
                # Add as activity
                current_activities.append({
                    "time": "TBD",
                    "activity": line.lstrip("- *•").rstrip("*"),
                    "location": trip.get("destination", ""),
                    "notes": ""
                })
        
        # Add last day
        if current_day and current_activities:
            daily_plan.append({
                "day": current_day,
                "date": (start_date + timedelta(days=current_day-1)).strftime("%Y-%m-%d"),
                "activities": current_activities,
                "restaurants": [],
                "attractions": [],
                "estimatedBudget": 100 + (current_day * 20)
            })
        
        # Generate default days if parsing failed
        if not daily_plan:
            daily_plan = self._generate_default_days(trip, duration, start_date)
        
        return {
            "daily_schedule": daily_plan,
            "recommendations": [],
            "estimated_cost": {
                "accommodation": duration * 100,
                "food": duration * 60,
                "activities": duration * 50,
                "transportation": duration * 30,
                "total": duration * 240
            },
            "travelTips": [
                "Book attractions in advance to avoid queues",
                "Download offline maps before traveling",
                "Keep copies of important documents",
                "Learn basic local phrases",
                "Check weather forecasts regularly"
            ]
        }
    
    def _generate_default_days(self, trip: Dict[str, Any], duration: int, start_date: datetime) -> List[Dict[str, Any]]:
        """
        Generate default day plans with SPECIFIC places when parsing fails or AI unavailable.
        Uses destination knowledge base for real attraction/restaurant names.
        """
        daily_plan = []
        destination = trip.get("destination", trip.get("destinations", ["your destination"])[0] if trip.get("destinations") else "your destination")
        
        # Try to get specific info for this destination
        dest_info = get_destination_info(destination)
        
        for day in range(1, duration + 1):
            current_date = start_date + timedelta(days=day-1)
            
            # Use knowledge base if available, otherwise generic
            if dest_info:
                activities = get_day_plan_for_destination(destination, day)
            else:
                # Fallback to generic if destination not in knowledge base
                if day == 1:
                    activities = [
                        {"time": "09:00", "activity": "Arrive and check into hotel", "location": destination, "notes": "Get settled"},
                        {"time": "12:00", "activity": "Lunch at local restaurant", "location": destination, "notes": "Try local cuisine"},
                        {"time": "14:00", "activity": "Explore city center", "location": destination, "notes": "Walking tour"},
                        {"time": "18:00", "activity": "Dinner and evening leisure", "location": destination, "notes": "Relax after travel"}
                    ]
                elif day == duration:
                    activities = [
                        {"time": "09:00", "activity": "Morning sightseeing", "location": destination, "notes": "Last-minute attractions"},
                        {"time": "12:00", "activity": "Lunch and souvenir shopping", "location": destination, "notes": "Get gifts"},
                        {"time": "15:00", "activity": "Check out and depart", "location": destination, "notes": "Head to airport"}
                    ]
                else:
                    activities = [
                        {"time": "09:00", "activity": "Visit major attraction", "location": destination, "notes": "Beat the crowds"},
                        {"time": "12:00", "activity": "Lunch break", "location": destination, "notes": "Local restaurant"},
                        {"time": "14:00", "activity": "Afternoon activity", "location": destination, "notes": "Museum or landmark"},
                        {"time": "18:00", "activity": "Dinner and evening exploration", "location": destination, "notes": "Night market or show"}
                    ]
            
            daily_plan.append({
                "day": day,
                "date": current_date.strftime("%Y-%m-%d"),
                "activities": activities,
                "restaurants": [],
                "attractions": [],
                "estimatedBudget": 100 + (day * 20)
            })
        
        return daily_plan
    
    def _generate_fallback_itinerary(self, trip: Dict[str, Any]) -> Dict[str, Any]:
        """
        Generate a basic fallback itinerary when AI fails.
        """
        try:
            start_date = datetime.fromisoformat(trip.get('startDate', '').replace('Z', '+00:00'))
            end_date = datetime.fromisoformat(trip.get('endDate', '').replace('Z', '+00:00'))
            duration = (end_date - start_date).days + 1
        except:
            duration = 3
            start_date = datetime.now()
        
        daily_plan = self._generate_default_days(trip, duration, start_date)
        
        destination = trip.get("destination", trip.get("destinations", [""])[0] if trip.get("destinations") else "")
        dest_info = get_destination_info(destination)
        
        # Generate recommendations with specific places if available
        recommendations = []
        if dest_info:
            # Add specific restaurants
            restaurants = get_specific_activities(destination, "restaurants", 2)
            for rest in restaurants:
                recommendations.append({
                    "type": "restaurant",
                    "name": rest["name"],
                    "description": f"{rest['cuisine']} - {rest['specialty']} (Price range: {rest['price']})"
                })
            
            # Add specific attractions
            attractions = get_specific_activities(destination, "attractions", 2)
            for attr in attractions:
                recommendations.append({
                    "type": "attraction",
                    "name": attr["name"],
                    "description": f"{attr['location']} - {attr['tip']} (Entry: {attr['cost']})"
                })
            
            # Add specific activities
            activities = get_specific_activities(destination, "activities", 1)
            for act in activities:
                recommendations.append({
                    "type": "activity",
                    "name": act["name"],
                    "description": f"{act['location']} - {act['tip']} (Cost: {act['cost']})"
                })
        else:
            # Generic fallback
            recommendations = [
                {"type": "restaurant", "name": "Local Cuisine", "description": f"Try traditional dishes in {destination}"},
                {"type": "activity", "name": "City Walking Tour", "description": "Explore the main sights on foot"},
                {"type": "attraction", "name": "Main Landmarks", "description": "Visit the most popular tourist attractions"}
            ]
        
        # Use destination-specific tips if available
        travel_tips = dest_info.get("tips", [
            "Book accommodations in advance",
            "Download offline maps",
            "Keep emergency contacts handy",
            "Learn basic local phrases",
            "Check visa requirements"
        ]) if dest_info else [
            "Book accommodations in advance",
            "Download offline maps",
            "Keep emergency contacts handy",
            "Learn basic local phrases",
            "Check visa requirements"
        ]
        
        return {
            "daily_schedule": daily_plan,
            "recommendations": recommendations,
            "estimated_cost": {
                "accommodation": duration * 100,
                "food": duration * 60,
                "activities": duration * 50,
                "transportation": duration * 30,
                "total": duration * 240
            },
            "travelTips": travel_tips
        }

