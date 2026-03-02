from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import uvicorn
from dotenv import load_dotenv
import os

from services.itinerary_generator import ItineraryGenerator
from services.data_preprocessor import DataPreprocessor
from services.recommendation_engine import RecommendationEngine

# Load environment variables
load_dotenv()

app = FastAPI(
    title="Travel Planner AI Service",
    description="AI-powered itinerary generation and recommendation service",
    version="1.0.0"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("BACKEND_URL", "http://localhost:8000")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize services
itinerary_generator = ItineraryGenerator()
data_preprocessor = DataPreprocessor()
recommendation_engine = RecommendationEngine()


# Request/Response Models
class TripData(BaseModel):
    id: str
    name: str
    startDate: str
    endDate: str
    origin: str
    destinations: List[str]
    constraints: Optional[Dict[str, Any]] = None


class QuestionnaireResponse(BaseModel):
    participantId: str
    answers: List[Dict[str, Any]]
    additionalNotes: Optional[str] = None


class GenerateItineraryRequest(BaseModel):
    trip: TripData
    responses: List[Any]
    optimizationCriteria: Optional[str] = None
    additionalInstructions: Optional[str] = None


class PreprocessRequest(BaseModel):
    responses: List[QuestionnaireResponse]


class RecommendationRequest(BaseModel):
    preferences: Dict[str, Any]
    location: str
    category: str  # 'activities', 'restaurants', 'attractions'


@app.get("/")
async def root():
    return {
        "service": "Travel Planner AI Service",
        "status": "running",
        "version": "1.0.0"
    }


@app.get("/health")
async def health_check():
    return {"status": "healthy"}


@app.post("/api/generate-itinerary")
async def generate_itinerary(request: GenerateItineraryRequest):
    """
    Generate an AI-powered itinerary based on trip details and participant responses.
    """
    try:
        result = await itinerary_generator.generate(
            trip=request.trip.dict(),
            responses=request.responses,
            optimization_criteria=request.optimizationCriteria,
            additional_instructions=request.additionalInstructions
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error generating itinerary: {str(e)}")


@app.post("/api/preprocess")
async def preprocess_responses(request: PreprocessRequest):
    """
    Preprocess and normalize questionnaire responses.
    """
    try:
        result = data_preprocessor.process(request.responses)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error preprocessing data: {str(e)}")


@app.post("/api/recommendations")
async def get_recommendations(request: RecommendationRequest):
    """
    Get personalized recommendations for activities, restaurants, etc.
    """
    try:
        result = await recommendation_engine.get_recommendations(
            preferences=request.preferences,
            location=request.location,
            category=request.category
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error getting recommendations: {str(e)}")


@app.post("/api/optimize-itinerary")
async def optimize_itinerary(request: Dict[str, Any]):
    """
    Optimize an existing itinerary based on feedback.
    """
    try:
        result = await itinerary_generator.optimize(
            current_itinerary=request.get("currentItinerary"),
            feedback=request.get("feedback"),
            optimization_type=request.get("optimizationType")
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error optimizing itinerary: {str(e)}")


@app.post("/api/packing-list")
async def generate_packing_list(request: Dict[str, Any]):
    """
    Generate an AI-powered packing list for a trip.
    Accepts { trip: {...}, itinerary: {...} | null }
    """
    try:
        result = await itinerary_generator.generate_packing_list(
            trip=request.get("trip", {}),
            itinerary=request.get("itinerary")
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error generating packing list: {str(e)}")


if __name__ == "__main__":
    port = int(os.getenv("PORT", 8001))
    host = os.getenv("HOST", "0.0.0.0")
    debug = os.getenv("DEBUG", "True").lower() == "true"
    
    uvicorn.run(
        "main:app",
        host=host,
        port=port,
        reload=debug
    )
