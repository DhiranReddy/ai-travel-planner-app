from typing import List, Dict, Any
import os
import json
import requests
import asyncio

class RecommendationEngine:
    """
    Service for generating personalized recommendations for activities, 
    restaurants, and attractions using HuggingFace models.
    """
    
    def __init__(self):
        self.model = os.getenv("HF_MODEL", "mistralai/Mistral-7B-Instruct-v0.2")
        self.api_token = os.getenv("HF_API_TOKEN", "")
        self.api_url = f"https://router.huggingface.co/models/{self.model}"
    
    async def get_recommendations(
        self,
        preferences: Dict[str, Any],
        location: str,
        category: str
    ) -> List[Dict[str, Any]]:
        """
        Get personalized recommendations based on user preferences.
        """
        
        prompt = f"""<s>[INST] You are a local expert travel advisor. 
        Provide personalized {category} recommendations for {location}.
        
        User Preferences:
        {json.dumps(preferences, indent=2)}
        
        Please provide 5 personalized {category} recommendations with:
        - Name of the place/activity
        - Brief description
        - Why it matches preferences
        - Estimated cost
        
        [/INST]
        
        Here are my top {category} recommendations for {location}:
        
        """
        
        try:
            result = await self._call_api(prompt)
            if result:
                return self._parse_recommendations(result)
            return self._get_fallback_recommendations(location, category)
            
        except Exception as e:
            print(f"Error getting recommendations: {str(e)}")
            return self._get_fallback_recommendations(location, category)
    
    async def _call_api(self, prompt: str) -> str:
        """Call HuggingFace API."""
        headers = {"Content-Type": "application/json"}
        if self.api_token:
            headers["Authorization"] = f"Bearer {self.api_token}"
        
        payload = {
            "inputs": prompt,
            "parameters": {
                "max_new_tokens": 512,
                "temperature": 0.7,
                "return_full_text": False
            },
            "options": {"wait_for_model": True}
        }
        
        try:
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: requests.post(self.api_url, headers=headers, json=payload, timeout=30)
            )
            
            if response.status_code == 200:
                result = response.json()
                if isinstance(result, list) and len(result) > 0:
                    return result[0].get("generated_text", "")
                return str(result)
            return None
        except:
            return None
    
    def _parse_recommendations(self, text: str) -> List[Dict[str, Any]]:
        """Parse AI response into recommendation list."""
        recommendations = []
        lines = text.strip().split("\n")
        
        current_rec = {}
        for line in lines:
            line = line.strip()
            if line and (line[0].isdigit() or line.startswith("-") or line.startswith("*")):
                if current_rec:
                    recommendations.append(current_rec)
                    current_rec = {}
                # Parse recommendation name
                name = line.lstrip("0123456789.-* ")
                current_rec = {
                    "name": name,
                    "description": "",
                    "location": "",
                    "estimatedCost": 50,
                    "duration": 120,
                    "suitability": "",
                    "tags": []
                }
        
        if current_rec:
            recommendations.append(current_rec)
        
        return recommendations if recommendations else self._get_fallback_recommendations("location", "activities")
    
    async def get_alternative_suggestions(
        self,
        current_itinerary: Dict[str, Any],
        optimization_type: str
    ) -> List[Dict[str, Any]]:
        """
        Get alternative suggestions for itinerary optimization.
        """
        
        prompt = f"""<s>[INST] You are a travel optimization expert. 
        Suggest alternatives to make this itinerary more {optimization_type}.
        
        Current Itinerary:
        {json.dumps(current_itinerary, indent=2)[:500]}
        
        Provide 3-5 alternative suggestions. [/INST]
        
        Here are suggestions to make this itinerary more {optimization_type}:
        
        """
        
        try:
            result = await self._call_api(prompt)
            if result:
                return self._parse_recommendations(result)
            return []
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
