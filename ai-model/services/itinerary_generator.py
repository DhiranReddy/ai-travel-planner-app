from typing import List, Dict, Any, Optional
import os
import json
from datetime import datetime, timedelta
import requests
import asyncio
from .destination_knowledge import get_destination_info, get_day_plan_for_destination, get_specific_activities

class ItineraryGenerator:
    """
    Service for generating AI-powered travel itineraries using HuggingFace models.
    Uses free HuggingFace Inference API - no API key required!
    """
    
    def __init__(self):
        self.model = os.getenv("HF_MODEL", "mistralai/Mistral-7B-Instruct-v0.2")
        self.temperature = float(os.getenv("TEMPERATURE", "0.7"))
        self.max_tokens = int(os.getenv("MAX_NEW_TOKENS", "1024"))
        self.api_token = os.getenv("HF_API_TOKEN", "")
        self.use_local = os.getenv("USE_LOCAL_MODEL", "false").lower() == "true"
        
        # HuggingFace Inference API endpoint (new router endpoint)
        self.api_url = f"https://router.huggingface.co/models/{self.model}"
        
        # Backup models in case primary is busy
        self.backup_models = [
            "mistralai/Mistral-7B-Instruct-v0.2",
            "google/flan-t5-xxl",
            "tiiuae/falcon-7b-instruct"
        ]
    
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
        
        # Build the prompt
        prompt = self._build_prompt(
            trip,
            responses,
            optimization_criteria,
            additional_instructions
        )
        
        try:
            # Try primary model first with validation
            max_attempts = 2
            for attempt in range(max_attempts):
                result = await self._call_huggingface_api(prompt, self.api_url)
                
                if result:
                    # Check if response contains specific places
                    if self._extract_specific_places(result) or attempt == max_attempts - 1:
                        return self._parse_response(result, trip)
                    else:
                        # Response too generic, add more emphasis and retry
                        print(f"Attempt {attempt + 1}: Response too generic, retrying with stronger emphasis...")
                        prompt = prompt.replace(
                            "**IMPORTANT:**",
                            "**CRITICAL - YOU MUST USE REAL ESTABLISHMENT NAMES:**"
                        )
                        continue
                
            # If still no result, try backup models
            if not result:
                # Try backup models if primary fails
                for backup_model in self.backup_models:
                    if backup_model != self.model:
                        backup_url = f"https://router.huggingface.co/models/{backup_model}"
                        result = await self._call_huggingface_api(prompt, backup_url)
                        if result:
                            break
            
            if result:
                # Parse the AI response into structured format
                return self._parse_response(result, trip)
            else:
                # Return fallback itinerary if all models fail
                return self._generate_fallback_itinerary(trip)
            
        except Exception as e:
            print(f"Error calling HuggingFace API: {str(e)}")
            return self._generate_fallback_itinerary(trip)
    
    async def _call_huggingface_api(self, prompt: str, api_url: str) -> Optional[str]:
        """
        Call HuggingFace Inference API asynchronously.
        """
        headers = {"Content-Type": "application/json"}
        
        # Add API token if available (optional - works without it too)
        if self.api_token:
            headers["Authorization"] = f"Bearer {self.api_token}"
        
        payload = {
            "inputs": prompt,
            "parameters": {
                "max_new_tokens": self.max_tokens,
                "temperature": self.temperature,
                "top_p": 0.9,
                "do_sample": True,
                "return_full_text": False
            },
            "options": {
                "wait_for_model": True,
                "use_cache": False
            }
        }
        
        try:
            # Run blocking request in executor to avoid blocking event loop
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: requests.post(api_url, headers=headers, json=payload, timeout=60)
            )
            
            if response.status_code == 200:
                result = response.json()
                
                # Handle different response formats
                if isinstance(result, list) and len(result) > 0:
                    return result[0].get("generated_text", "")
                elif isinstance(result, dict):
                    return result.get("generated_text", "")
                
                return str(result)
            else:
                print(f"HuggingFace API error: {response.status_code} - {response.text}")
                return None
                
        except Exception as e:
            print(f"Error in HuggingFace API call: {str(e)}")
            return None
    
    async def optimize(
        self,
        current_itinerary: Dict[str, Any],
        feedback: str,
        optimization_type: str
    ) -> Dict[str, Any]:
        """
        Optimize an existing itinerary based on user feedback.
        """
        
        prompt = f"""<s>[INST] You are a travel itinerary optimizer. Modify the itinerary based on user feedback.

Current Itinerary:
{json.dumps(current_itinerary, indent=2)}

User Feedback: {feedback}
Optimization Type: {optimization_type}

**IMPORTANT:** Maintain SPECIFIC place names in your optimization!
- Use REAL attraction names (e.g., "Louvre Museum", "Eiffel Tower")
- Use ACTUAL restaurant names (e.g., "Le Comptoir du Relais", "Café de Flore")
- Include specific neighborhoods/districts
- Provide exact timing and realistic costs

Provide an optimized version with these specific details. [/INST]

Here's the optimized itinerary with specific places:
"""
        
        try:
            result = await self._call_huggingface_api(prompt, self.api_url)
            
            if result:
                return self._parse_response(result, current_itinerary.get("trip", {}))
            else:
                # Return slightly modified version if optimization fails
                return current_itinerary
                
        except Exception as e:
            print(f"Error optimizing itinerary: {str(e)}")
            return current_itinerary
    
    def _build_prompt(
        self,
        trip: Dict[str, Any],
        responses: List[Any],
        optimization_criteria: Optional[str],
        additional_instructions: Optional[str]
    ) -> str:
        """
        Build a detailed prompt for the AI model.
        """
        
        # Calculate trip duration
        try:
            start_date = datetime.fromisoformat(trip.get("startDate", "").replace("Z", "+00:00"))
            end_date = datetime.fromisoformat(trip.get("endDate", "").replace("Z", "+00:00"))
            duration = (end_date - start_date).days + 1
        except:
            start_date = datetime.now()
            duration = 3
        
        # Extract preferences from responses
        preferences = self._extract_preferences(responses)
        
        destination = ', '.join(trip.get('destinations', [trip.get('destination', 'Unknown')]))
        
        prompt = f"""<s>[INST] You are an expert travel planner. Create a detailed day-by-day itinerary for the following trip.

**Trip Details:**
- Name: {trip.get('name', 'Trip')}
- Destination(s): {destination}
- Duration: {duration} days
- Start Date: {start_date.strftime('%Y-%m-%d')}
- Origin: {trip.get('origin', 'Unknown')}

**Traveler Preferences:**
{preferences}
"""
        
        if optimization_criteria:
            prompt += f"\n**Optimization Focus:** {optimization_criteria}"
        
        if additional_instructions:
            prompt += f"\n**Special Instructions:** {additional_instructions}"
        
        # Add examples based on destination to guide AI
        example_text = self._get_destination_examples(destination)
        
        prompt += f"""

**CRITICAL:** You MUST provide SPECIFIC, REAL place names! 

{example_text}

**IMPORTANT:** You must provide SPECIFIC, REAL place names, not generic suggestions!

Create a comprehensive {duration}-day itinerary with SPECIFIC details:

1. **Activities & Attractions:** Use EXACT names (e.g., "Eiffel Tower" not "famous landmark", "Louvre Museum" not "art museum", "Notre-Dame Cathedral" not "cathedral")

2. **Restaurants & Cafes:** Provide REAL establishment names (e.g., "Le Comptoir du Relais" not "local bistro", "Café de Flore" not "popular cafe", "L'As du Fallafel" not "street food spot")

3. **Addresses/Locations:** Include neighborhood or district names (e.g., "Montmartre district", "Latin Quarter", "Champs-Élysées")

4. **Timing:** Specific hours (e.g., "9:00 AM - Visit Louvre Museum", "1:00 PM - Lunch at Breizh Café")

5. **Transportation:** Specific routes (e.g., "Take Metro Line 1 to Palais Royal", "Walk along Seine River from Pont Neuf")

6. **Budget:** Realistic prices (e.g., "Louvre entrance: €17", "Lunch: €20-30", "Metro day pass: €8")

7. **Tips:** Practical advice with specifics (e.g., "Book Eiffel Tower tickets online 2 weeks ahead", "Visit Sacré-Cœur at sunset for best views")

Format with "Day 1:", "Day 2:", etc. Include morning, afternoon, and evening activities. [/INST]

Here's a detailed {duration}-day itinerary for {trip.get('name', 'your trip')} with SPECIFIC places and names:

"""
        
        return prompt
    
    def _get_destination_examples(self, destination: str) -> str:
        """
        Get generic examples to guide AI (no hard-coded destination data).
        System now 100% AI-generated in real-time.
        """
        from .destination_knowledge import get_example_format
        
        # Return generic format examples (not destination-specific)
        return f"**EXAMPLES of specificity required:**\n{get_example_format('general')}"
    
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
        Extracts specific place names from AI-generated text.
        """
        
        # Try to extract JSON if present
        try:
            # Look for JSON in the response
            start_idx = ai_response.find("{")
            end_idx = ai_response.rfind("}") + 1
            
            if start_idx != -1 and end_idx > start_idx:
                json_str = ai_response[start_idx:end_idx]
                parsed = json.loads(json_str)
                return parsed
        except:
            pass
        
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
                        "estimatedBudget": 100 + (current_day * 20)
                    })
                
                # Extract day number
                try:
                    day_num = int(''.join(filter(str.isdigit, line.split(":")[0])))
                    current_day = day_num
                    current_activities = []
                except:
                    pass
            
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
                "estimatedBudget": 100 + (current_day * 20)
            })
        
        # Generate default days if parsing failed
        if not daily_plan:
            daily_plan = self._generate_default_days(trip, duration, start_date)
        
        return {
            "dailyPlan": daily_plan,
            "recommendations": [
                {"type": "restaurant", "name": "Local favorite restaurants", "description": "Check TripAdvisor for top-rated options"},
                {"type": "activity", "name": "Walking tours", "description": "Great way to explore the city"},
                {"type": "attraction", "name": "Must-see landmarks", "description": "Visit iconic sites early morning"}
            ],
            "budgetEstimate": {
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
            "dailyPlan": daily_plan,
            "recommendations": recommendations,
            "budgetEstimate": {
                "accommodation": duration * 100,
                "food": duration * 60,
                "activities": duration * 50,
                "transportation": duration * 30,
                "total": duration * 240
            },
            "travelTips": travel_tips
        }

