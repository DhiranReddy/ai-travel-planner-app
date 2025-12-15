from typing import List, Dict, Any
from openai import AsyncOpenAI
import os
import json

class RecommendationEngine:
    """
    Service for generating personalized recommendations for activities, 
    restaurants, and attractions.
    """
    
    def __init__(self):
        self.client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))
        self.model = os.getenv("MODEL_NAME", "gpt-4-turbo-preview")
    
    async def get_recommendations(
        self,
        preferences: Dict[str, Any],
        location: str,
        category: str
    ) -> List[Dict[str, Any]]:
        """
        Get personalized recommendations based on user preferences.
        
        Args:
            preferences: User preferences and constraints
            location: Location to get recommendations for
            category: Type of recommendations (activities, restaurants, attractions)
        
        Returns:
            List of recommendations with details
        """
        
        system_prompt = f"""You are a local expert travel advisor. 
        Provide personalized {category} recommendations for travelers.
        Consider their preferences, budget, and constraints.
        Always respond with valid JSON array of recommendations."""
        
        user_prompt = f"""
        Location: {location}
        Category: {category}
        
        User Preferences:
        {json.dumps(preferences, indent=2)}
        
        Please provide 5-10 personalized {category} recommendations that match these preferences.
        Each recommendation should include:
        - name: Name of the place/activity
        - description: Brief description
        - location: Specific location/address
        - estimatedCost: Approximate cost in USD
        - duration: Estimated time needed (in minutes)
        - suitability: Why this matches the user's preferences
        - tags: Relevant tags (e.g., family-friendly, budget, adventure)
        
        Return as a JSON array.
        """
        
        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=0.7,
                max_tokens=2000,
                response_format={"type": "json_object"}
            )
            
            result = json.loads(response.choices[0].message.content)
            return result.get("recommendations", [])
            
        except Exception as e:
            print(f"Error getting recommendations: {str(e)}")
            return self._get_fallback_recommendations(location, category)
    
    async def get_alternative_suggestions(
        self,
        current_itinerary: Dict[str, Any],
        optimization_type: str
    ) -> List[Dict[str, Any]]:
        """
        Get alternative suggestions for itinerary optimization.
        
        Args:
            current_itinerary: Current itinerary plan
            optimization_type: Type of optimization (cheaper, faster, child-friendly, etc.)
        
        Returns:
            List of alternative suggestions
        """
        
        system_prompt = """You are a travel optimization expert. 
        Suggest alternatives to make itineraries better based on specific criteria.
        Always respond with valid JSON."""
        
        user_prompt = f"""
        Current Itinerary:
        {json.dumps(current_itinerary, indent=2)}
        
        Optimization Type: {optimization_type}
        
        Please suggest alternative activities, routes, or accommodations that would make this 
        itinerary more {optimization_type}. For each suggestion, explain the benefit and 
        estimated impact on cost/time.
        """
        
        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                temperature=0.7,
                max_tokens=2000,
                response_format={"type": "json_object"}
            )
            
            result = json.loads(response.choices[0].message.content)
            return result.get("alternatives", [])
            
        except Exception as e:
            print(f"Error getting alternatives: {str(e)}")
            return []
    
    def _get_fallback_recommendations(self, location: str, category: str) -> List[Dict[str, Any]]:
        """Provide fallback recommendations if API fails."""
        
        fallback = {
            "activities": [
                {
                    "name": f"City Walking Tour in {location}",
                    "description": "Explore the city on foot with a guided tour",
                    "location": location,
                    "estimatedCost": 30,
                    "duration": 180,
                    "suitability": "Great for all ages and fitness levels",
                    "tags": ["cultural", "walking", "guided"]
                },
                {
                    "name": f"Local Museum Visit",
                    "description": "Discover local history and culture",
                    "location": location,
                    "estimatedCost": 15,
                    "duration": 120,
                    "suitability": "Educational and indoor activity",
                    "tags": ["cultural", "indoor", "educational"]
                }
            ],
            "restaurants": [
                {
                    "name": f"Local Cuisine Restaurant",
                    "description": "Authentic local dishes",
                    "location": location,
                    "estimatedCost": 40,
                    "duration": 90,
                    "suitability": "Experience authentic local flavors",
                    "tags": ["local", "authentic", "dining"]
                }
            ],
            "attractions": [
                {
                    "name": f"Main Square",
                    "description": "Historic city center",
                    "location": location,
                    "estimatedCost": 0,
                    "duration": 60,
                    "suitability": "Free and accessible to everyone",
                    "tags": ["free", "historic", "outdoor"]
                }
            ]
        }
        
        return fallback.get(category, [])
