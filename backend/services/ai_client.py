"""
AI Model Client Service - Connects to the Python AI service
"""

import asyncio
import time

import httpx
import os
from typing import Dict, Any, List, Optional
from dotenv import load_dotenv

from backend.services import ai_inprocess

load_dotenv()

# Unset (or "inprocess"): the AI app runs inside the API. Otherwise the URL of a separate AI service.
AI_MODEL_URL = os.getenv("AI_MODEL_URL", "")
TIMEOUT = float(os.getenv("AI_MODEL_TIMEOUT", "120"))


# A separate AI service on Render's free plan sleeps after 15 idle minutes, so it is woken when
# someone is using the app. In-process there is nothing to wake.
WARM_UP_INTERVAL_SECONDS = 5 * 60
WARM_UP_TIMEOUT_SECONDS = 90.0  # a cold start takes about a minute


class AIModelClient:
    """Client for communicating with the AI Model service"""
    
    def __init__(self):
        self.in_process = ai_inprocess.enabled(AI_MODEL_URL)
        self.base_url = "http://ai.internal" if self.in_process else AI_MODEL_URL.rstrip("/")
        self.timeout = TIMEOUT
        self._last_warm_up = 0.0
        self._warm_up_task: Optional[asyncio.Task] = None

    def client(self, timeout: Optional[float] = None) -> httpx.AsyncClient:
        """An HTTP client for the AI service, in-process or over the network."""
        return httpx.AsyncClient(
            base_url=self.base_url,
            timeout=self.timeout if timeout is None else timeout,
            transport=ai_inprocess.transport() if self.in_process else None,
        )

    async def health(self, timeout: float = 5.0) -> httpx.Response:
        async with self.client(timeout) as client:
            return await client.get("/health")

    def warm_up(self) -> bool:
        """Wake the AI service in the background. Returns False when a recent call already did."""
        if self.in_process:
            return False
        now = time.monotonic()
        if now - self._last_warm_up < WARM_UP_INTERVAL_SECONDS:
            return False
        self._last_warm_up = now
        # Keep a reference so the task is not garbage-collected before it finishes.
        self._warm_up_task = asyncio.create_task(self._ping())
        return True

    @property
    def waking(self) -> bool:
        """True while a warm-up request is still waiting for the AI service to start."""
        return self._warm_up_task is not None and not self._warm_up_task.done()

    async def _ping(self) -> None:
        try:
            await self.health(WARM_UP_TIMEOUT_SECONDS)
        except Exception:
            pass  # best effort: generation retries the real call anyway

    @property
    def headers(self) -> Dict[str, str]:
        token = os.getenv("AI_SERVICE_TOKEN", "")  # read late: in-process mode may generate it
        return {"X-Service-Token": token} if token else {}
    
    async def generate_itinerary(
        self,
        trip: Dict[str, Any],
        responses: List[Any],
        optimization_criteria: Optional[str] = None,
        additional_instructions: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Generate an itinerary using the AI model service.
        
        Args:
            trip: Trip data (name, dates, destinations, etc.)
            responses: Questionnaire responses from participants
            optimization_criteria: Optional optimization criteria
            additional_instructions: Optional additional instructions
        
        Returns:
            Generated itinerary with daily plans
        """
        try:
            async with self.client() as client:
                response = await client.post(
                    "/api/generate-itinerary",
                    headers=self.headers,
                    json={
                        "trip": trip,
                        "responses": responses,
                        "optimizationCriteria": optimization_criteria,
                        "additionalInstructions": additional_instructions
                    }
                )
                response.raise_for_status()
                return response.json()
        except httpx.TimeoutException:
            raise ValueError("AI service timeout - itinerary generation took too long")
        except httpx.HTTPError as e:
            raise ValueError("AI service error") from e
        except Exception as e:
            raise ValueError("Failed to generate itinerary") from e
    
    async def plan_progress(self, trip_id: str) -> Optional[Dict[str, Any]]:
        """Day themes written so far for a plan being generated; None if unknown. Best effort."""
        try:
            async with self.client(timeout=3) as client:
                response = await client.get(f"/api/progress/{trip_id}", headers=self.headers)
                response.raise_for_status()
                return response.json()
        except Exception:
            return None

    async def preprocess_responses(self, responses: List[Dict[str, Any]]) -> Dict[str, Any]:
        """
        Preprocess questionnaire responses.
        
        Args:
            responses: List of questionnaire responses
        
        Returns:
            Preprocessed and aggregated data
        """
        async with self.client() as client:
            response = await client.post(
                "/api/preprocess",
                headers=self.headers,
                json={"responses": responses}
            )
            response.raise_for_status()
            return response.json()
    
    async def get_recommendations(
        self,
        preferences: Dict[str, Any],
        location: str,
        category: str
    ) -> List[Dict[str, Any]]:
        """
        Get personalized recommendations.
        
        Args:
            preferences: User preferences
            location: Location for recommendations
            category: Category (activities, restaurants, attractions)
        
        Returns:
            List of recommendations
        """
        async with self.client() as client:
            response = await client.post(
                "/api/recommendations",
                headers=self.headers,
                json={
                    "preferences": preferences,
                    "location": location,
                    "category": category
                }
            )
            response.raise_for_status()
            return response.json()
    
    async def optimize_itinerary(
        self,
        current_itinerary: Dict[str, Any],
        feedback: str,
        optimization_type: str
    ) -> Dict[str, Any]:
        """
        Optimize an existing itinerary based on feedback.
        
        Args:
            current_itinerary: Current itinerary data
            feedback: User feedback
            optimization_type: Type of optimization
        
        Returns:
            Optimized itinerary
        """
        async with self.client() as client:
            response = await client.post(
                "/api/optimize-itinerary",
                headers=self.headers,
                json={
                    "currentItinerary": current_itinerary,
                    "feedback": feedback,
                    "optimizationType": optimization_type
                }
            )
            response.raise_for_status()
            return response.json()

    async def generate_packing_list(
        self,
        trip_data: Dict[str, Any],
        itinerary_data: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """
        Generate an AI-powered packing list for a trip.

        Args:
            trip_data: Trip details (name, dates, destinations, etc.)
            itinerary_data: Optional itinerary to extract activity context

        Returns:
            Packing list with categories and tips
        """
        try:
            async with self.client() as client:
                response = await client.post(
                    "/api/packing-list",
                    headers=self.headers,
                    json={
                        "trip": trip_data,
                        "itinerary": itinerary_data
                    }
                )
                response.raise_for_status()
                return response.json()
        except httpx.TimeoutException:
            raise ValueError("AI service timeout — packing list generation took too long")
        except httpx.HTTPError as e:
            raise ValueError("AI service error") from e
        except Exception as e:
            raise ValueError("Failed to generate packing list") from e

    async def chat(
        self,
        message: str,
        trip_context: Optional[Dict[str, Any]] = None,
        conversation_history: Optional[List[Dict[str, str]]] = None,
    ) -> Dict[str, Any]:
        """
        Send a chatbot message to the AI model service.

        Args:
            message: User message to the assistant
            trip_context: Optional trip details for contextual responses
            conversation_history: Optional prior user/assistant messages

        Returns:
            Chat response payload from AI service
        """
        if not message or not message.strip():
            raise ValueError("Message cannot be empty")

        payload = {
            "message": message.strip(),
            "tripContext": trip_context,
            "conversationHistory": conversation_history or [],
        }

        try:
            async with self.client() as client:
                response = await client.post(
                    "/api/chat",
                    headers=self.headers,
                    json=payload,
                )
                response.raise_for_status()
                return response.json()
        except httpx.TimeoutException:
            raise ValueError("AI service timeout - chat response took too long")
        except httpx.HTTPError as e:
            raise ValueError("AI service error") from e
        except Exception as e:
            raise ValueError("Failed to process chat message") from e


# Create a singleton instance
ai_client = AIModelClient()
