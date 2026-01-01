from typing import List, Dict, Any
import os
import json
import requests
import asyncio
from .destination_knowledge import get_destination_info, get_specific_activities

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
        
        # Get generic examples to show AI the level of detail needed (no hard-coded data)
        from .destination_knowledge import get_example_format
        example_text = f"\n**EXAMPLE FORMAT:**\n{get_example_format(category)}\n"
        
        prompt = f"""<s>[INST] You are a local expert travel advisor with deep knowledge of {location}. 
        Provide SPECIFIC, REAL {category} recommendations for {location}.
        
        User Preferences:
        {json.dumps(preferences, indent=2)}
        {example_text}
        
        **CRITICAL:** You MUST provide ACTUAL establishment names, NOT generic descriptions!
        
        For each of 5 {category} recommendations, provide:
        1. **EXACT Name:** Real establishment name (e.g., "Le Comptoir du Relais", "Musée d'Orsay", "Sacré-Cœur Basilica")
        2. **Location:** Specific address or neighborhood (e.g., "9 Carrefour de l'Odéon, 6th arrondissement", "Montmartre district")
        3. **Description:** What makes it special (signature dishes, famous exhibits, unique features)
        4. **Why it fits:** How it matches the user's stated preferences
        5. **Estimated Cost:** Realistic price range (entrance fees, average meal cost)
        6. **Pro Tip:** Insider advice (best time to visit, reservation requirements, must-try items)
        
        DO NOT use vague terms like "local restaurant", "popular attraction", or "famous museum". 
        USE REAL NAMES from {location}!
        
        [/INST]
        
        Here are my top 5 SPECIFIC {category} recommendations for {location}:
        
        """
        
        try:
            # Try to get specific recommendations from AI
            for attempt in range(2):
                result = await self._call_api(prompt)
                if result:
                    recommendations = self._parse_recommendations(result)
                    
                    # Check if recommendations are specific enough
                    if self._are_recommendations_specific(recommendations) or attempt == 1:
                        return recommendations
                    else:
                        # Too generic, retry with more emphasis
                        print(f"Attempt {attempt + 1}: Recommendations too generic, retrying...")
                        prompt = prompt.replace("**CRITICAL:**", "**YOU MUST USE EXACT NAMES:**")
                        continue
            
            # If AI didn't provide good results, use knowledge base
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
        """Provide fallback recommendations with SPECIFIC places if available."""
        
        dest_info = get_destination_info(location)
        
        # Use knowledge base if available
        if dest_info and category in dest_info:
            specific_items = get_specific_activities(location, category, 5)
            recommendations = []
            
            for item in specific_items:
                rec = {
                    "name": item["name"],
                    "location": item["location"],
                    "description": item.get("specialty", item.get("tip", "")),
                    "tags": []
                }
                
                if category == "restaurants":
                    rec["estimatedCost"] = self._parse_price(item.get("price", "$30"))
                    rec["duration"] = 90
                    rec["suitability"] = f"{item['cuisine']} - {item['specialty']}"
                    rec["tags"] = [item["cuisine"].lower(), "dining"]
                elif category == "attractions":
                    rec["estimatedCost"] = self._parse_price(item.get("cost", "$15"))
                    rec["duration"] = self._parse_duration(item.get("time", "2 hours"))
                    rec["suitability"] = item.get("tip", "Must-see attraction")
                    rec["tags"] = ["attraction", "sightseeing"]
                elif category == "activities":
                    rec["estimatedCost"] = self._parse_price(item.get("cost", "$20"))
                    rec["duration"] = self._parse_duration(item.get("duration", "2 hours"))
                    rec["suitability"] = item.get("tip", "Great experience")
                    rec["tags"] = ["activity", "experience"]
                
                recommendations.append(rec)
            
            return recommendations
        
        # Generic fallback if destination not in knowledge base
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
    
    def _parse_price(self, price_str: str) -> int:
        """Parse price string to integer (e.g., '$30-45' -> 37, '€20' -> 20)."""
        import re
        # Extract numbers from price string
        numbers = re.findall(r'\d+', price_str)
        if not numbers:
            return 30  # default
        # If range, take average
        if len(numbers) >= 2:
            return (int(numbers[0]) + int(numbers[1])) // 2
        return int(numbers[0])
    
    def _parse_duration(self, duration_str: str) -> int:
        """Parse duration string to minutes (e.g., '2-3 hours' -> 150, 'Half day' -> 240)."""
        duration_str = duration_str.lower()
        
        if 'half day' in duration_str:
            return 240
        elif 'full day' in duration_str:
            return 480
        
        import re
        # Extract numbers
        numbers = re.findall(r'\d+', duration_str)
        if not numbers:
            return 120  # default 2 hours
        
        minutes = int(numbers[0])
        
        # Check if it's hours or minutes
        if 'hour' in duration_str:
            minutes *= 60
        
        # If range, take average
        if len(numbers) >= 2:
            minutes2 = int(numbers[1])
            if 'hour' in duration_str:
                minutes2 *= 60
            minutes = (minutes + minutes2) // 2
        
        return minutes
