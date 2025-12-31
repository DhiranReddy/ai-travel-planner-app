from typing import List, Dict, Any, Optional
import os
import json
from datetime import datetime, timedelta
import requests
import asyncio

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
            # Try primary model first
            result = await self._call_huggingface_api(prompt, self.api_url)
            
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

Please provide an optimized version of this itinerary. [/INST]

Here's the optimized itinerary:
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
        
        prompt += f"""

Create a comprehensive {duration}-day itinerary that includes:
1. Day-by-day activities and attractions with specific times
2. Restaurant recommendations for meals  
3. Transportation suggestions
4. Estimated daily budget
5. Important travel tips

Format the response clearly with "Day 1:", "Day 2:", etc. [/INST]

Here's a detailed {duration}-day itinerary for {trip.get('name', 'your trip')}:

"""
        
        return prompt
    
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
    
    def _parse_response(self, ai_response: str, trip: Dict[str, Any]) -> Dict[str, Any]:
        """
        Parse AI response into structured itinerary format.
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
        Generate default day plans when parsing fails.
        """
        daily_plan = []
        destination = trip.get("destination", trip.get("destinations", ["your destination"])[0] if trip.get("destinations") else "your destination")
        
        for day in range(1, duration + 1):
            current_date = start_date + timedelta(days=day-1)
            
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
        
        return {
            "dailyPlan": daily_plan,
            "recommendations": [
                {
                    "type": "restaurant",
                    "name": "Local Cuisine",
                    "description": f"Try traditional dishes in {trip.get('destination', 'the area')}"
                },
                {
                    "type": "activity",
                    "name": "City Walking Tour",
                    "description": "Explore the main sights on foot"
                },
                {
                    "type": "attraction",
                    "name": "Main Landmarks",
                    "description": "Visit the most popular tourist attractions"
                }
            ],
            "budgetEstimate": {
                "accommodation": duration * 100,
                "food": duration * 60,
                "activities": duration * 50,
                "transportation": duration * 30,
                "total": duration * 240
            },
            "travelTips": [
                "Book accommodations in advance",
                "Download offline maps",
                "Keep emergency contacts handy",
                "Learn basic local phrases",
                "Check visa requirements"
            ]
        }

