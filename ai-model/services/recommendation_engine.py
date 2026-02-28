from typing import List, Dict, Any
import os
import json
import asyncio
from .destination_knowledge import get_destination_info, get_specific_activities
from .hf_client import get_hf_client

class RecommendationEngine:
    """
    Service for generating personalized recommendations using HuggingFace InferenceClient.
    """
    
    def __init__(self):
        self.hf_client = get_hf_client()
        self.temperature = float(os.getenv("TEMPERATURE", "0.7"))
        self.max_tokens = int(os.getenv("MAX_NEW_TOKENS", "600"))
    
    async def get_recommendations(
        self,
        preferences: Dict[str, Any],
        location: str,
        category: str
    ) -> List[Dict[str, Any]]:
        """
        Get personalized recommendations based on user preferences using dynamic HF prompts.
        """
        
        # Build recommendation prompt using HF client
        prompt = self.hf_client.build_recommendation_prompt(
            location=location,
            category=category,
            preferences=preferences,
            count=5
        )
        
        try:
            print(f"🎯 Generating {category} recommendations for {location}...")
            
            # Call HuggingFace InferenceClient
            result = await self.hf_client.generate_text(
                prompt=prompt,
                max_new_tokens=self.max_tokens,
                temperature=self.temperature
            )
            
            if result and len(result.strip()) > 100:
                print(f"✓ Recommendations generated ({len(result)} chars)")
                recommendations = self._parse_recommendations(result)
                
                if recommendations and len(recommendations) > 0:
                    return recommendations
                else:
                    print("⚠ Failed to parse recommendations, using fallback")
                    return self._get_fallback_recommendations(location, category)
            else:
                print("⚠ AI response too short, using fallback")
                return self._get_fallback_recommendations(location, category)
            
        except Exception as e:
            print(f"✗ Error getting recommendations: {str(e)}")
            return self._get_fallback_recommendations(location, category)
    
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
