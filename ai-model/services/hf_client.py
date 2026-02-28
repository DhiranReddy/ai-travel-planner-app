"""
Hugging Face InferenceClient wrapper for travel AI services.
"""
from huggingface_hub import InferenceClient
from typing import Optional
import os
import asyncio
from dotenv import load_dotenv

load_dotenv()


class HFClient:
    """
    Wrapper for Hugging Face InferenceClient with dynamic prompt generation.
    """
    
    def __init__(self):
        self.model = os.getenv("HF_MODEL", "mistralai/Mistral-7B-Instruct-v0.2")
        self.token = os.getenv("HF_API_TOKEN", "")
        self.api_url = os.getenv("API_URL", "https://api-inference.huggingface.co/models/mistralai/Mistral-7B-Instruct-v0.2")
        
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
        Generate text using Hugging Face InferenceClient.
        
        Args:
            prompt: The input prompt
            max_new_tokens: Maximum number of new tokens to generate
            temperature: Sampling temperature (higher = more creative)
            top_p: Nucleus sampling parameter
            repetition_penalty: Penalty for repeating tokens
            
        Returns:
            Generated text or None if error
        """
        try:
            # Run synchronous client call in executor for async compatibility
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: self.client.text_generation(
                    prompt,
                    max_new_tokens=max_new_tokens,
                    temperature=temperature,
                    top_p=top_p,
                    repetition_penalty=repetition_penalty,
                    return_full_text=False,
                    do_sample=True
                )
            )
            
            print(f"✓ HF API Response received ({len(response)} chars)")
            return response
            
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
        
        prompt = f"""<s>[INST] You are an expert travel planner creating a detailed itinerary. Generate a comprehensive day-by-day travel plan with SPECIFIC, REAL place names.

**Trip Overview:**
Name: {trip_name}
Destination(s): {destination_str}
Duration: {duration} days
Start Date: {start_date}
Departing From: {origin}

**Traveler Preferences:**
{preferences}
"""
        
        if optimization_criteria:
            prompt += f"\n**Focus:** {optimization_criteria}"
        
        if additional_instructions:
            prompt += f"\n**Special Requirements:** {additional_instructions}"
        
        prompt += f"""

**CRITICAL REQUIREMENTS:**
1. Use EXACT establishment names (e.g., "Louvre Museum", "Le Jules Verne Restaurant", "Sacré-Cœur Basilica")
2. Provide specific addresses/neighborhoods (e.g., "Montmartre district", "Champs-Élysées Avenue")
3. Include precise timing for each activity (e.g., "9:00 AM - 12:00 PM")
4. Add realistic costs in USD (e.g., "$15 entrance", "$50-80 per person")
5. Suggest specific transportation (e.g., "Metro Line 1 to Palais Royal", "15-minute walk from hotel")
6. Include insider tips for each location

**Format for each day:**

Day X: [Date] - [Theme/Focus]

Morning (8:00 AM - 12:00 PM):
- 8:00 AM: [Specific Activity/Place Name]
  Location: [Exact address or neighborhood]
  Details: [What to see, do, experience]
  Cost: [Realistic price]
  Duration: [Time needed]
  
- 10:30 AM: [Next Activity/Place]
  [Same detail level]

Lunch (12:00 PM - 2:00 PM):
- Restaurant: [Real restaurant name]
  Location: [Address/neighborhood]
  Specialty: [Famous dishes]
  Cost: [Price range]
  Reservation: [Required/Walk-in]

Afternoon (2:00 PM - 6:00 PM):
- [Continue with same format]

Dinner (7:00 PM - 9:00 PM):
- [Restaurant details]

Evening (9:00 PM onwards):
- [Optional activities]

Transportation Notes: [Specific routes, tickets, tips]
Daily Budget: [Realistic total]
Pro Tips: [Insider advice, best times, what to avoid]

Generate the complete {duration}-day itinerary now with ALL specific details for {destination_str}. [/INST]

Here is your detailed {duration}-day itinerary for {destination_str}:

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
