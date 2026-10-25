"""
AI Model Client Service - Connects to the Python AI service
"""

import httpx
import os
from typing import Dict, Any, List, Optional
from dotenv import load_dotenv

load_dotenv()

AI_MODEL_URL = os.getenv("AI_MODEL_URL", "http://localhost:8001")
TIMEOUT = float(os.getenv("AI_MODEL_TIMEOUT", "120"))
AI_SERVICE_TOKEN = os.getenv("AI_SERVICE_TOKEN", "")


class AIModelClient:
    """Client for communicating with the AI Model service"""
    
    def __init__(self):
        self.base_url = AI_MODEL_URL
        self.timeout = TIMEOUT

    @property
    def headers(self) -> Dict[str, str]:
        return {"X-Service-Token": AI_SERVICE_TOKEN} if AI_SERVICE_TOKEN else {}
    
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
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(
                    f"{self.base_url}/api/generate-itinerary",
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
            raise ValueError(f"AI service error: {str(e)}")
        except Exception as e:
            raise ValueError(f"Failed to generate itinerary: {str(e)}")
    
    async def preprocess_responses(self, responses: List[Dict[str, Any]]) -> Dict[str, Any]:
        """
        Preprocess questionnaire responses.
        
        Args:
            responses: List of questionnaire responses
        
        Returns:
            Preprocessed and aggregated data
        """
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            response = await client.post(
                f"{self.base_url}/api/preprocess",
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
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            response = await client.post(
                f"{self.base_url}/api/recommendations",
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
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            response = await client.post(
                f"{self.base_url}/api/optimize-itinerary",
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
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(
                    f"{self.base_url}/api/packing-list",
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
            raise ValueError(f"AI service error: {str(e)}")
        except Exception as e:
            raise ValueError(f"Failed to generate packing list: {str(e)}")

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
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(
                    f"{self.base_url}/api/chat",
                    headers=self.headers,
                    json=payload,
                )
                response.raise_for_status()
                return response.json()
        except httpx.TimeoutException:
            raise ValueError("AI service timeout - chat response took too long")
        except httpx.HTTPError as e:
            raise ValueError(f"AI service error: {str(e)}")
        except Exception as e:
            raise ValueError(f"Failed to process chat message: {str(e)}")


# Create a singleton instance
ai_client = AIModelClient()
