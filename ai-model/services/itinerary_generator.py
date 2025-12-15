from typing import List, Dict, Any, Optional
from openai import AsyncOpenAI
import os
import json
from datetime import datetime, timedelta

class ItineraryGenerator:
    """
    Service for generating AI-powered travel itineraries using OpenAI GPT.
    """
    
    def __init__(self):
        self.client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))
        self.model = os.getenv("MODEL_NAME", "gpt-4-turbo-preview")
        self.temperature = float(os.getenv("TEMPERATURE", "0.7"))
        self.max_tokens = int(os.getenv("MAX_TOKENS", "4000"))
    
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
        
        # Build the system prompt
        system_prompt = self._build_system_prompt()
        
        # Build the user prompt with trip and response data
        user_prompt = self._build_user_prompt(
            trip,
            responses,
            optimization_criteria,
            additional_instructions
        )
        
        try:
            # Call OpenAI API
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=self.temperature,
                max_tokens=self.max_tokens,
                response_format={"type": "json_object"}
            )
            
            # Parse the response
            result = json.loads(response.choices[0].message.content)
            
            return {
                "dailyPlan": result.get("dailyPlan", []),
                "recommendations": result.get("recommendations", []),
                "budgetEstimate": result.get("budgetEstimate", {}),
                "travelTips": result.get("travelTips", [])
            }
            
        except Exception as e:
            print(f"Error calling OpenAI API: {str(e)}")
            # Return mock data as fallback
            return self._generate_fallback_itinerary(trip)
    
    async def optimize(
        self,
        current_itinerary: Dict[str, Any],
        feedback: str,
        optimization_type: str
    ) -> Dict[str, Any]:
        """
        Optimize an existing itinerary based on user feedback.
        """
        
        system_prompt = """You are a travel itinerary optimizer. 
        Given an existing itinerary and user feedback, modify the itinerary to better meet the user's needs.
        Always respond with valid JSON."""
        
        user_prompt = f"""
        Current Itinerary:
        {json.dumps(current_itinerary, indent=2)}
        
        User Feedback: {feedback}
        
        Optimization Type: {optimization_type}
        
        Please optimize the itinerary based on this feedback. Return the modified itinerary in the same JSON format.
        """
        
        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=self.temperature,
                max_tokens=self.max_tokens,
                response_format={"type": "json_object"}
            )
            
            result = json.loads(response.choices[0].message.content)
            return result
            
        except Exception as e:
            print(f"Error optimizing itinerary: {str(e)}")
            return current_itinerary
    
    def _build_system_prompt(self) -> str:
        """Build the system prompt for the AI model."""
        return """You are an expert travel planner AI assistant. Your task is to create detailed, 
        personalized travel itineraries based on trip information and participant preferences.
        
        Consider the following when creating itineraries:
        1. Budget constraints and preferences
        2. Travel pace (relaxed, moderate, fast-paced)
        3. Participant interests and must-see items
        4. Accessibility requirements
        5. Dietary restrictions
        6. Age groups and mobility limitations
        7. Time available and seasonal considerations
        8. Logical routing to minimize travel time
        
        Always respond with valid JSON containing:
        - dailyPlan: Array of day-by-day activities
        - recommendations: Suggested activities, restaurants, accommodations
        - budgetEstimate: Breakdown of estimated costs
        - travelTips: Useful tips for the destination
        
        Each day should include activities with:
        - time, type, title, location, description, duration, estimated cost
        """
    
    def _build_user_prompt(
        self,
        trip: Dict[str, Any],
        responses: List[Any],
        optimization_criteria: Optional[str],
        additional_instructions: Optional[str]
    ) -> str:
        """Build the user prompt with trip and response data."""
        
        prompt = f"""
        Create a detailed travel itinerary for the following trip:
        
        Trip Name: {trip.get('name')}
        Dates: {trip.get('startDate')} to {trip.get('endDate')}
        Origin: {trip.get('origin')}
        Destinations: {', '.join(trip.get('destinations', []))}
        
        Trip Constraints:
        {json.dumps(trip.get('constraints', {}), indent=2)}
        
        Participant Responses and Preferences:
        {json.dumps(responses, indent=2)}
        """
        
        if optimization_criteria:
            prompt += f"\n\nOptimization Focus: {optimization_criteria}"
        
        if additional_instructions:
            prompt += f"\n\nAdditional Instructions: {additional_instructions}"
        
        prompt += """
        
        Please generate a comprehensive itinerary with daily activities, estimated costs, 
        and practical recommendations. Ensure the itinerary is realistic, well-paced, 
        and considers all participant preferences and constraints.
        """
        
        return prompt
    
    def _generate_fallback_itinerary(self, trip: Dict[str, Any]) -> Dict[str, Any]:
        """Generate a basic fallback itinerary if API call fails."""
        
        start_date = datetime.fromisoformat(trip['startDate'].replace('Z', '+00:00'))
        end_date = datetime.fromisoformat(trip['endDate'].replace('Z', '+00:00'))
        days = (end_date - start_date).days + 1
        
        daily_plan = []
        for i in range(days):
            current_date = start_date + timedelta(days=i)
            destination = trip['destinations'][i % len(trip['destinations'])]
            
            daily_plan.append({
                "day": i + 1,
                "date": current_date.strftime("%Y-%m-%d"),
                "activities": [
                    {
                        "id": f"act-{i}-1",
                        "time": "09:00",
                        "type": "activity",
                        "title": f"Explore {destination}",
                        "location": destination,
                        "description": f"Morning sightseeing in {destination}",
                        "duration": 180,
                        "cost": 50
                    },
                    {
                        "id": f"act-{i}-2",
                        "time": "13:00",
                        "type": "meal",
                        "title": "Lunch",
                        "location": destination,
                        "description": "Local cuisine",
                        "duration": 60,
                        "cost": 25
                    },
                    {
                        "id": f"act-{i}-3",
                        "time": "15:00",
                        "type": "activity",
                        "title": f"Afternoon activity in {destination}",
                        "location": destination,
                        "description": "Cultural experience or museum visit",
                        "duration": 120,
                        "cost": 40
                    }
                ]
            })
        
        return {
            "dailyPlan": daily_plan,
            "recommendations": [],
            "budgetEstimate": {},
            "travelTips": []
        }
