"""
Hugging Face InferenceClient wrapper for travel AI services.
"""
from huggingface_hub import InferenceClient
from typing import Optional
import os
import re
import asyncio
from dotenv import load_dotenv

load_dotenv()


class HFClient:
    """
    Wrapper for Hugging Face InferenceClient with dynamic prompt generation.
    """
    
    def __init__(self):
        self.model = os.getenv("HF_MODEL", "meta-llama/Meta-Llama-3.1-8B-Instruct")
        self.token = os.getenv("HF_API_TOKEN", "")
        
        # Initialize InferenceClient
        self.client = InferenceClient(
            model=self.model,
            token=self.token
        )
    
    async def generate_text(
        self,
        prompt: str,
        max_new_tokens: int = 500,
        temperature: float = 0.7,
        top_p: float = 0.9,
        repetition_penalty: float = 1.1
    ) -> Optional[str]:
        """
        Generate text using Hugging Face InferenceClient (chat_completion).
        Automatically extracts content from Mistral [INST]...[/INST] prompt format.
        """
        try:
            # Extract the user message from Mistral [INST]...[/INST] format if present
            inst_match = re.search(r'\[INST\](.*?)\[/INST\]', prompt, re.DOTALL)
            user_message = inst_match.group(1).strip() if inst_match else prompt.strip()

            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: self.client.chat_completion(
                    messages=[{"role": "user", "content": user_message}],
                    max_tokens=max_new_tokens,
                    temperature=temperature,
                    top_p=top_p,
                )
            )

            result = response.choices[0].message.content or ""
            print(f"✓ HF API Response received ({len(result)} chars)")
            return result

        except Exception as e:
            print(f"✗ Error calling Hugging Face API: {str(e)}")
            return None
    
    def build_itinerary_prompt(
        self,
        trip_name: str,
        destinations: list,
        duration: int,
        start_date: str,
        origin: str,
        preferences: str,
        optimization_criteria: Optional[str] = None,
        additional_instructions: Optional[str] = None
    ) -> str:
        """
        Build a dynamic prompt for itinerary generation.
        
        Args:
            trip_name: Name of the trip
            destinations: List of destination cities/places
            duration: Number of days
            start_date: Trip start date
            origin: Starting location
            preferences: Traveler preferences from questionnaire
            optimization_criteria: Optional optimization focus
            additional_instructions: Optional special instructions
            
        Returns:
            Formatted prompt string
        """
        destination_str = ', '.join(destinations) if isinstance(destinations, list) else str(destinations)
        
        prompt = f"""<s>[INST] You are an expert travel planner. Generate a detailed {duration}-day itinerary for {destination_str} as a SINGLE valid JSON object. Do NOT include any text before or after the JSON.

Trip: {trip_name}
Destination(s): {destination_str}
Duration: {duration} days (starting {start_date})
From: {origin}

Traveler Preferences:
{preferences}
"""
        
        if optimization_criteria:
            prompt += f"\nFocus: {optimization_criteria}"
        
        if additional_instructions:
            prompt += f"\nSpecial Requirements: {additional_instructions}"
        
        prompt += f"""

Return ONLY this JSON structure (no markdown, no extra text):

{{
  "dailyPlan": [
    {{
      "day": 1,
      "date": "YYYY-MM-DD",
      "theme": "Arrival & City Exploration",
      "activities": [
        {{
          "time": "09:00",
          "activity": "SPECIFIC activity name",
          "location": "Exact address or neighborhood",
          "notes": "What to see/do + insider tip",
          "cost": "$XX"
        }}
      ],
      "restaurants": [
        {{
          "meal": "Breakfast",
          "name": "REAL restaurant name (e.g. Cafe de Flore)",
          "cuisine": "French",
          "specialty": "Signature dish or drink",
          "address": "Full street address or neighborhood",
          "cost": "$XX per person",
          "tip": "Reservation needed / best table / what to order"
        }},
        {{
          "meal": "Lunch",
          "name": "REAL restaurant name",
          "cuisine": "Cuisine type",
          "specialty": "Must-order dish",
          "address": "Address",
          "cost": "$XX per person",
          "tip": "Insider tip"
        }},
        {{
          "meal": "Dinner",
          "name": "REAL restaurant name",
          "cuisine": "Cuisine type",
          "specialty": "Must-order dish",
          "address": "Address",
          "cost": "$XX per person",
          "tip": "Insider tip"
        }}
      ],
      "attractions": [
        {{
          "name": "REAL attraction name (e.g. Eiffel Tower)",
          "address": "Exact address",
          "cost": "$XX adult entry",
          "duration": "X hours",
          "best_time": "Morning / Afternoon / Evening",
          "tip": "Book online / skip line / best photo spot"
        }}
      ],
      "estimatedBudget": 150
    }}
  ],
  "budgetEstimate": {{
    "accommodation": {duration * 100},
    "food": {duration * 60},
    "activities": {duration * 50},
    "transportation": {duration * 30},
    "total": {duration * 240}
  }},
  "travelTips": [
    "Specific tip 1",
    "Specific tip 2",
    "Specific tip 3"
  ]
}}

RULES:
- Use REAL, specific names for every restaurant and attraction (e.g. "Louvre Museum", "Le Jules Verne", "Sacré-Cœur Basilica")
- Include 3 restaurants per day (Breakfast, Lunch, Dinner) with real names
- Include 1-3 attractions per day with real names and entry costs
- Provide exact addresses or well-known neighborhoods
- All {duration} days must be present in dailyPlan
- Output ONLY the JSON, nothing else [/INST]

```json
"""
        
        return prompt
    
    def build_recommendation_prompt(
        self,
        location: str,
        category: str,
        preferences: dict,
        count: int = 5
    ) -> str:
        """
        Build a dynamic prompt for recommendation generation.
        
        Args:
            location: City/destination name
            category: Type of recommendations (activities, restaurants, attractions)
            preferences: User preference dictionary
            count: Number of recommendations to generate
            
        Returns:
            Formatted prompt string
        """
        # Format preferences nicely
        pref_text = "\n".join([f"- {k}: {v}" for k, v in preferences.items()])
        
        prompt = f"""<s>[INST] You are a local expert and insider for {location}. Provide {count} SPECIFIC, REAL {category} recommendations that exist in {location}.

**User Preferences:**
{pref_text}

**CRITICAL:** You MUST provide ACTUAL establishment names that exist in {location}. DO NOT use generic descriptions!

For each of the {count} {category}, provide:

1. **Name:** [EXACT real establishment name - e.g., "Café de Flore", "Musée d'Orsay", "Le Marais Walking Tour"]

2. **Location:** [Specific address or neighborhood - e.g., "172 Boulevard Saint-Germain, 6th arr.", "Montmartre district at Place du Tertre"]

3. **Description:** [What makes it special, unique features, signature items - be specific!]

4. **Why It Matches:** [How it specifically fits the user's stated preferences above]

5. **Cost:** [Realistic price - e.g., "$15-25 per person", "$50 entrance fee", "€80-120 for dinner"]

6. **Best Time:** [When to visit - e.g., "Weekday mornings 9-11 AM to avoid crowds", "Reserve 2 weeks ahead", "Tuesday-Thursday dinner"]

7. **Pro Tip:** [Insider advice - e.g., "Ask for table by window", "Skip the line with Museum Pass", "Try the chocolate croissant"]

8. **Nearby:** [What else is close by - e.g., "5 min walk from Eiffel Tower", "Next to Louvre"]

Example format:
---
1. [Real Place Name]
Location: [Specific address]
Description: [Detailed info about what makes it special]
Why It Matches: [How it fits user preferences]
Cost: [Realistic price]
Best Time: [Timing advice]
Pro Tip: [Insider secret]
Nearby: [Surrounding attractions]
---

Generate {count} SPECIFIC {category} recommendations for {location} now. Use ONLY real establishment names that exist! [/INST]

Here are {count} authentic {category} recommendations in {location}:

"""
        
        return prompt
    
    def build_optimization_prompt(
        self,
        current_itinerary: dict,
        feedback: str,
        optimization_type: str
    ) -> str:
        """
        Build a dynamic prompt for itinerary optimization based on user feedback.
        
        Args:
            current_itinerary: The existing itinerary data
            feedback: User's feedback/complaints
            optimization_type: Type of optimization (budget, time, pace, activities)
            
        Returns:
            Formatted prompt string
        """
        import json
        
        prompt = f"""<s>[INST] You are an expert travel planner optimizing an existing itinerary based on user feedback.

**Current Itinerary:**
{json.dumps(current_itinerary, indent=2)}

**User Feedback:**
{feedback}

**Optimization Type:**
{optimization_type}

**Task:** Modify the itinerary to address the user's feedback while:
1. Maintaining ALL specific place names (real establishments, attractions, restaurants)
2. Keeping realistic timing and costs
3. Preserving the overall trip structure and flow
4. Adding better alternatives where needed

**Common Optimizations:**
- Budget: Suggest free/cheaper alternatives, cooking options, happy hours
- Time: Reduce activities, group nearby places, skip long queues
- Pace: Add rest periods, reduce rushed activities, space things out
- Activities: Add more variety, adjust activity types, include user's interests

Provide the optimized itinerary with the same level of detail and SPECIFIC names. [/INST]

Here is the optimized itinerary addressing your feedback:

"""
        
        return prompt


# Global client instance
_client = None


def get_hf_client() -> HFClient:
    """Get or create the global HF client instance."""
    global _client
    if _client is None:
        _client = HFClient()
    return _client
