"""
Hugging Face InferenceClient wrapper for travel AI services.
"""
from huggingface_hub import InferenceClient
from typing import Callable, Optional
import os
import re
import asyncio
import json
from datetime import datetime, timedelta
from dotenv import load_dotenv

load_dotenv()


class HFClient:
    """
    Wrapper for Hugging Face InferenceClient with dynamic prompt generation.
    """
    
    def __init__(self):
        # Any OpenAI-compatible chat endpoint (e.g. NVIDIA: https://integrate.api.nvidia.com/v1).
        # Without LLM_BASE_URL, requests go to Hugging Face Inference Providers.
        # An NVIDIA key (nvapi-...) on its own is enough: it implies NVIDIA's endpoint.
        nvidia_key = (os.getenv("LLM_API_KEY") or "").startswith("nvapi-")
        self.base_url = os.getenv("LLM_BASE_URL") or ("https://integrate.api.nvidia.com/v1" if nvidia_key else None)
        if self.base_url:
            self.provider = self.base_url
            self.model = os.getenv("LLM_MODEL") or "nvidia/nemotron-3.5-lightning-30b-a3b"
            # Only the custom endpoint's key: an HF token must never be sent to a third-party host.
            self.token = os.getenv("LLM_API_KEY") or None
        else:
            self.provider = "Hugging Face"
            self.model = os.getenv("HF_MODEL", "meta-llama/Llama-3.3-70B-Instruct")
            self.token = os.getenv("HF_API_TOKEN") or None
        if not self.token:
            print("⚠ No LLM_API_KEY / HF_API_TOKEN set; model calls will fail or be heavily rate-limited.")

        # Reasoning models (e.g. NVIDIA Nemotron) otherwise spend the whole token budget on hidden
        # "thinking". chat_template_kwargs is a vLLM/NVIDIA extension that other providers reject,
        # so it is on by default only for NVIDIA.
        default_disable = "true" if self.base_url and "nvidia" in self.base_url else "false"
        disable_thinking = os.getenv("LLM_DISABLE_THINKING", default_disable).lower() == "true"
        self.extra_body = (
            {"chat_template_kwargs": {"enable_thinking": False}} if self.base_url and disable_thinking else None
        )

        # Bounded so a stalled provider can't hold executor threads forever (the API gives up at 120s).
        timeout = float(os.getenv("LLM_TIMEOUT", "110"))
        self.client = (
            InferenceClient(base_url=self.base_url, api_key=self.token, timeout=timeout)
            if self.base_url
            else InferenceClient(model=self.model, token=self.token, timeout=timeout)
        )
    
    async def generate_text(
        self,
        prompt: str,
        max_new_tokens: int = 500,
        temperature: float = 0.7,
        top_p: float = 0.9,
        repetition_penalty: float = 1.1,
        system_message: Optional[str] = None,
        on_text: Optional[Callable[[str], None]] = None,
    ) -> Optional[str]:
        """
        Generate text using Hugging Face InferenceClient (chat_completion).
        Supports an optional system_message for stronger instruction following.
        """
        try:
            # Extract the user message from Mistral [INST]...[/INST] format if present
            inst_match = re.search(r'\[INST\](.*?)\[/INST\]', prompt, re.DOTALL)
            user_message = inst_match.group(1).strip() if inst_match else prompt.strip()

            messages = []
            if system_message:
                messages.append({"role": "system", "content": system_message})
            messages.append({"role": "user", "content": user_message})

            loop = asyncio.get_event_loop()
            kwargs = dict(messages=messages, model=self.model, extra_body=self.extra_body,
                          max_tokens=max_new_tokens, temperature=temperature, top_p=top_p)

            if on_text:
                # Streamed, so the caller can report progress (e.g. each day of a plan as it is written).
                def stream() -> str:
                    text = ""
                    for chunk in self.client.chat_completion(stream=True, **kwargs):
                        delta = chunk.choices[0].delta.content if chunk.choices else None
                        if delta:
                            text += delta
                            on_text(text)
                    return text
                result = await loop.run_in_executor(None, stream)
            else:
                response = await loop.run_in_executor(None, lambda: self.client.chat_completion(**kwargs))
                result = response.choices[0].message.content or ""
            print(f"✓ LLM response received from {self.provider} ({len(result)} chars)")
            return result

        except Exception as e:
            print(f"✗ Error calling LLM provider {self.provider}: {str(e)}")
            return None
    
    def build_itinerary_prompt(
        self,
        trip_name: str,
        destinations: list,
        duration: int,
        start_date: str,
        origin: str,
        preferences: str,
      group_voting_context: Optional[str] = None,
        optimization_criteria: Optional[str] = None,
        additional_instructions: Optional[str] = None,
        budget: Optional[float] = None,
        currency: str = "USD",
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

        system = (
            "You are a world-class travel expert with deep local knowledge of every major city. "
            "You ALWAYS name real, specific places — actual restaurant names, actual attraction names, actual street addresses. "
            "You NEVER write generic phrases like 'local restaurant', 'popular attraction', 'famous landmark', 'nearby park', or 'traditional market'. "
            "Every single place you mention must be a real establishment or location that a tourist could look up on Google Maps RIGHT NOW. "
            "IMPORTANT: Every restaurant, activity, and attraction must appear ONLY ONCE across the entire itinerary — never reuse the same venue on a different day. "
            "You respond ONLY with valid JSON, no prose, no markdown fences, no commentary."
        )

        extra = ""
        if optimization_criteria:
            extra += f"\nFocus: {optimization_criteria}"
        if additional_instructions:
            extra += f"\nSpecial requirements: {additional_instructions}"

        # Pre-build date list for every day so the model sees exactly which days to fill
        try:
            base_date = datetime.strptime(start_date, "%Y-%m-%d")
        except Exception:
            base_date = datetime.now()

        day_slots = []
        for i in range(duration):
            day_date = (base_date + timedelta(days=i)).strftime("%Y-%m-%d")
            day_slots.append({"day": i + 1, "date": day_date})

        day_slots_json = json.dumps(day_slots, indent=2)

        user = f"""You must create a complete {duration}-day travel itinerary for {destination_str}.

Trip: {trip_name}
From: {origin} → {destination_str}
Start date: {start_date} | Total days: {duration}
{f"Total budget: {budget:g} {currency} for the whole trip, stays included (about {budget / max(duration, 1):,.0f} {currency} a day). The days' estimatedBudget values must add up to no more than this." if budget else ""}
Traveller preferences:
{preferences}

Group voting signals (highest priority when present):
{group_voting_context or 'No group voting data provided.'}{extra}

RULES (strictly enforced):
1. Use REAL, specific place names only — names a tourist can search on Google Maps.
   GOOD: "Burj Khalifa observation deck (Level 148)" | BAD: "famous tower"
   GOOD: "Nobu Dubai, Atlantis The Palm" | BAD: "upscale restaurant"
   GOOD: "Gold Souk, Deira, Sikkat Al Khail St" | BAD: "local souk"
2. Each day: 3 restaurants (Breakfast/Lunch/Dinner), up to 3 activities (with times) and up to 2 attractions.
   Use fewer when the group asked for a relaxed pace. Any "NON-NEGOTIABLE GROUP REQUIREMENTS" above
   override these rules and the example below: diet, places to avoid and must-include events come first.
   On the last day nothing may be scheduled after the departure to the airport or station.
3. Give every cost as a realistic amount in {currency}.
4. YOU MUST OUTPUT ALL {duration} DAYS — the slots below define exactly which days are needed.
5. If group voting winners are present, treat them as constraints:
  - destination winner: prioritize that destination in the plan.
  - activity winner: ensure it appears clearly in at least one day theme/activity.
  - date winner: align major plan highlights around that preferred date when feasible.

The "dailyPlan" array MUST have one entry for EACH of these {duration} day-slots — fill ALL of them:
{day_slots_json}

Output ONLY valid JSON in this exact shape (no ```json, no text outside braces):

{{
  "dailyPlan": [
    {{
      "day": 1,
      "date": "{day_slots[0]['date']}",
      "theme": "[catchy theme for day 1]",
      "activities": [
        {{"time": "09:00", "activity": "[REAL venue + what to do]", "location": "[address]", "notes": "[tip]", "cost": "[price]"}},
        {{"time": "13:00", "activity": "[REAL venue + what to do]", "location": "[address]", "notes": "[tip]", "cost": "[price]"}},
        {{"time": "18:00", "activity": "[REAL venue + what to do]", "location": "[address]", "notes": "[tip]", "cost": "[price]"}}
      ],
      "restaurants": [
        {{"meal": "Breakfast", "name": "[REAL name]", "cuisine": "[type]", "specialty": "[dish]", "address": "[addr]", "cost": "[price]", "tip": "[tip]"}},
        {{"meal": "Lunch",     "name": "[REAL name]", "cuisine": "[type]", "specialty": "[dish]", "address": "[addr]", "cost": "[price]", "tip": "[tip]"}},
        {{"meal": "Dinner",    "name": "[REAL name]", "cuisine": "[type]", "specialty": "[dish]", "address": "[addr]", "cost": "[price]", "tip": "[tip]"}}
      ],
      "attractions": [
        {{"name": "[REAL attraction]", "address": "[addr]", "cost": "[entry]", "duration": "[Xh]", "best_time": "Morning", "tip": "[tip]"}},
        {{"name": "[REAL attraction]", "address": "[addr]", "cost": "[entry]", "duration": "[Xh]", "best_time": "Afternoon", "tip": "[tip]"}}
      ],
      "estimatedBudget": [number: your estimate for this day in {currency}]
    }},
    ... (repeat for day 2 through day {duration} — ALL {duration} days required)
  ],
  "budgetEstimate": {{
    "accommodation": [number],
    "food": [number],
    "activities": [number],
    "transportation": [number],
    "total": [number]
  }},
  "travelTips": [
    "[specific tip for {destination_str}]",
    "[specific tip]",
    "[specific tip]"
  ]
}}"""

        # Store system message on the instance so the generator can pass it
        self._last_system_message = system

        # Wrap in [INST] so generate_text can extract it (system is passed separately)
        return f"<s>[INST] {user} [/INST]"

    def get_last_system_message(self) -> Optional[str]:
        """Return the system message built by the last build_*_prompt call."""
        return getattr(self, '_last_system_message', None)
    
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
        Returns the same JSON structure as the original itinerary.
        """
        import json

        # Pull just the daily schedule + budget to keep the prompt concise
        days = current_itinerary.get("dailyPlan", current_itinerary.get("daily_schedule", []))
        budget = current_itinerary.get("estimatedCost", current_itinerary.get("estimated_cost", {}))
        tips = current_itinerary.get("travelTips", [])
        num_days = len(days)

        system = (
            "You are a world-class travel expert revising an existing itinerary based on user feedback. "
            "You ALWAYS use real, specific place names — actual restaurants, actual attractions. "
            "NEVER use generic phrases like 'local restaurant' or 'popular attraction'. "
            "NEVER repeat the same venue across different days. "
            "You respond ONLY with valid JSON, no prose, no markdown fences."
        )
        self._last_system_message = system

        user = f"""Revise the following {num_days}-day itinerary based on this feedback:

FEEDBACK: {feedback}
OPTIMIZATION TYPE: {optimization_type}

CURRENT ITINERARY (daily_schedule only):
{json.dumps(days, indent=2)}

INSTRUCTIONS:
- Apply the feedback throughout ALL {num_days} days
- Keep days and dates intact; only change activities/restaurants/attractions that conflict with the feedback
- Replace changed venues with REAL, specific alternatives (names a tourist can Google Maps right now)
- Never repeat a venue that already appeared on another day
- Return ALL {num_days} days even if only some were changed

Output ONLY valid JSON in this exact shape (no ```json, no text outside braces):
{{
  "dailyPlan": [ /* all {num_days} days with same structure as input */ ],
  "budgetEstimate": {json.dumps(budget)},
  "travelTips": {json.dumps(tips)}
}}"""

        return f"<s>[INST] {user} [/INST]"

    def build_packing_list_prompt(
        self,
        trip_name: str,
        destinations: list,
        duration: int,
        start_date: str,
        activities_summary: str,
        constraints: str = ""
    ) -> str:
        """
        Build a dynamic prompt for packing list generation.

        Args:
            trip_name: Name of the trip
            destinations: List of destination cities/places
            duration: Number of days
            start_date: Trip start date (YYYY-MM-DD)
            activities_summary: Brief summary of planned activities / itinerary highlights
            constraints: Any special constraints (budget, children, medical, etc.)

        Returns:
            Formatted prompt string
        """
        destination_str = ', '.join(destinations) if isinstance(destinations, list) else str(destinations)

        system = (
            "You are an expert travel packing consultant who creates precise, destination-specific packing lists. "
            "You consider the destination's climate, planned activities, trip duration, and traveller constraints. "
            "You ALWAYS suggest real, specific product types — never vague items like 'comfortable clothes'. "
            "You respond ONLY with valid JSON, no prose, no markdown fences, no commentary."
        )
        self._last_system_message = system

        constraints_section = f"\nCONSTRAINTS / SPECIAL NOTES: {constraints}" if constraints else ""

        user = f"""Create a comprehensive packing list for this trip:

TRIP: {trip_name}
DESTINATION(S): {destination_str}
DURATION: {duration} days (starting {start_date})
PLANNED ACTIVITIES: {activities_summary}{constraints_section}

RULES:
1. Tailor items to the destination climate, culture, and activities.
2. Mark high-priority items as "essential": true.
3. Provide realistic quantities (e.g. "3-4" not just "some").
4. Add a short "note" only when genuinely useful (e.g. voltage adapter needed, visa document).
5. Include at least 5 categories: Clothing, Toiletries, Electronics, Documents, and Activities-specific items.
6. Add 3-5 actionable packing tips at the end.

Output ONLY valid JSON in this exact shape (no ```json, no text outside braces):
{{
  "categories": [
    {{
      "name": "Clothing",
      "items": [
        {{"item": "Lightweight moisture-wicking t-shirts", "essential": true, "quantity": "4-5", "note": "Quick-dry fabric recommended for {destination_str}"}}
      ]
    }},
    {{
      "name": "Documents",
      "items": [
        {{"item": "Passport", "essential": true, "quantity": "1", "note": "Check expiry — must be valid 6 months beyond travel date"}}
      ]
    }},
    {{
      "name": "Toiletries",
      "items": [
        {{"item": "Sunscreen SPF 50+", "essential": true, "quantity": "1 bottle", "note": ""}}
      ]
    }},
    {{
      "name": "Electronics",
      "items": [
        {{"item": "Universal travel adapter", "essential": true, "quantity": "1", "note": "Check plug type for {destination_str}"}}
      ]
    }},
    {{
      "name": "Activities",
      "items": [
        {{"item": "Comfortable walking shoes", "essential": true, "quantity": "1 pair", "note": "Break them in before the trip"}}
      ]
    }}
  ],
  "tips": [
    "Roll clothes instead of folding to save 30% more space",
    "Pack a day's worth of essentials in your carry-on in case checked luggage is delayed"
  ]
}}"""

        return f"<s>[INST] {user} [/INST]"


# Global client instance
_client = None


def get_hf_client() -> HFClient:
    """Get or create the global HF client instance."""
    global _client
    if _client is None:
        _client = HFClient()
    return _client
