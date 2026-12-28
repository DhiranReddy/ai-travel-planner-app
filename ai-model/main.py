from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi import Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uvicorn
from dotenv import load_dotenv
import logging
import re
import os
import secrets

from services.itinerary_generator import ItineraryGenerator
from services.data_preprocessor import DataPreprocessor
from services.recommendation_engine import RecommendationEngine
from services.hf_client import get_hf_client
from services import progress

# Load environment variables
load_dotenv()

logger = logging.getLogger("wandrai.ai")

app = FastAPI(
    title="WandrAI AI Service",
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
hf_client = get_hf_client()


@app.middleware("http")
async def require_service_token(request: Request, call_next):
    """Keep expensive AI endpoints private to trusted backend callers."""
    if request.url.path.startswith("/api/"):
        expected = os.getenv("AI_SERVICE_TOKEN", "")
        supplied = request.headers.get("X-Service-Token", "")
        if not expected or not secrets.compare_digest(supplied, expected):
            return JSONResponse(status_code=401, content={"detail": "Invalid service credentials"})
    return await call_next(request)


# Request/Response Models
class TripData(BaseModel):
    id: str
    name: str
    startDate: str
    endDate: str
    origin: str
    destinations: List[str]
    constraints: Optional[Dict[str, Any]] = None
    groupVoting: Optional[Dict[str, Any]] = None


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


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    message: str
    tripContext: Optional[Dict[str, Any]] = None
    conversationHistory: List[ChatMessage] = Field(default_factory=list)


def _format_trip_context(trip_context: Optional[Dict[str, Any]]) -> str:
    if not trip_context:
        return "No trip context was provided."

    destinations = trip_context.get("destinations") or []
    destination_text = ", ".join(destinations) if isinstance(destinations, list) else str(destinations)

    lines = [
        f"Trip name: {trip_context.get('name', 'Unknown')}",
        f"Origin: {trip_context.get('origin', 'Unknown')}",
        f"Destinations: {destination_text or 'Unknown'}",
        f"Dates: {trip_context.get('startDate', 'Unknown')} to {trip_context.get('endDate', 'Unknown')}",
    ]

    if trip_context.get("budget") is not None:
        lines.append(f"Budget: {trip_context.get('budget')} {trip_context.get('currency') or ''}".rstrip())
    elif trip_context.get("currency"):
        lines.append(f"Currency: {trip_context.get('currency')}")
    if trip_context.get("constraints"):
        lines.append(f"Constraints: {trip_context.get('constraints')}")

    answers = trip_context.get("questionnaireAnswers") or []
    lines.append("Group questionnaire answers:")
    lines.extend(f"- {a}" for a in answers) if answers else lines.append("- None yet")
    if trip_context.get("requirements"):
        lines.append(trip_context["requirements"])

    plan = trip_context.get("currentPlan") or []
    lines.append("Saved plan:")
    lines.extend(f"- {d}" for d in plan) if plan else lines.append("- No plan generated yet")

    summary = trip_context.get("decision_summary") or {}
    for key, label in (("must_visit", "Said they must visit"), ("avoid", "Said to avoid"), ("preferences", "Said they prefer")):
        if summary.get(key):
            lines.append(f"{label} (in this chat): {', '.join(summary[key])}")
    if summary.get("budget_notes"):
        lines.append(f"Budget note (in this chat): {summary['budget_notes']}")

    return "\n".join(lines)


@app.get("/")
async def root():
    return {
        "service": "WandrAI AI Service",
        "status": "running",
        "version": "1.0.0"
    }


@app.get("/health/live")
async def liveness_check():
    return {"status": "healthy"}


@app.get("/health")
async def health_check():
    """Healthy only when a model key and the API's service token are set; otherwise every AI request fails."""
    problem = (
        "no model API key configured" if not hf_client.token
        else "no AI_SERVICE_TOKEN configured" if not os.getenv("AI_SERVICE_TOKEN")
        else None
    )
    if problem:
        return JSONResponse(
            status_code=503,
            content={"status": "unhealthy", "detail": problem, "model": hf_client.model},
        )
    return {"status": "healthy", "model": hf_client.model}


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
    except Exception:
        logger.exception("Error generating itinerary")
        raise HTTPException(status_code=500, detail="Error generating itinerary")


@app.get("/api/progress/{trip_id}")
async def plan_progress(trip_id: str):
    """The day themes written so far for a plan being generated, or null."""
    return progress.get(trip_id)


@app.post("/api/preprocess")
async def preprocess_responses(request: PreprocessRequest):
    """
    Preprocess and normalize questionnaire responses.
    """
    try:
        result = data_preprocessor.process(request.responses)
        return result
    except Exception:
        logger.exception("Error preprocessing data")
        raise HTTPException(status_code=500, detail="Error preprocessing data")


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
    except Exception:
        logger.exception("Error getting recommendations")
        raise HTTPException(status_code=500, detail="Error getting recommendations")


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
    except Exception:
        logger.exception("Error optimizing itinerary")
        raise HTTPException(status_code=500, detail="Error optimizing itinerary")


_EDIT_VERBS = r"(?:removed|added|changed|updated|replaced|swapped|moved|deleted|booked|rescheduled|cancel+ed)"
_FALSE_ACTION = re.compile(
    rf"action taken|\b(?:has|have) been {_EDIT_VERBS}\b|\bI(?:'ve|’ve| have)? (?:now |just )?{_EDIT_VERBS}\b"
    rf"|\b(?:is|are) now (?:removed|gone|off the plan)\b|✅[^\n]*\b{_EDIT_VERBS}\b",
    re.IGNORECASE,
)
_CANT_EDIT = (
    "I can't change your saved plan from chat. To make this change, open the Itinerary tab and use "
    "Edit plan, or Regenerate to rebuild it."
)


def strip_false_actions(reply: str) -> str:
    """Drop lines where the model claims it edited, removed or booked something.

    The assistant has no write access, so such a line is always untrue; a note on how to
    make the change replaces it.
    """
    lines = reply.splitlines()
    kept = [line for line in lines if not _FALSE_ACTION.search(line)]
    if len(kept) == len(lines):
        return reply
    body = "\n".join(kept).strip()
    return f"{_CANT_EDIT}\n\n{body}" if body else _CANT_EDIT


@app.post("/api/chat")
async def chat_with_assistant(request: ChatRequest):
    """
    Chat endpoint for travel planning assistant responses.
    """
    try:
        if not request.message or not request.message.strip():
            raise HTTPException(status_code=400, detail="Message cannot be empty")

        history_lines: List[str] = []
        for item in request.conversationHistory[-8:]:
            role = (item.role or "").strip().lower()
            content = (item.content or "").strip()
            if role not in {"user", "assistant"} or not content:
                continue
            role_label = "User" if role == "user" else "Assistant"
            if role == "assistant":
                # An older reply may claim it edited the plan; don't let the model believe it.
                content = strip_false_actions(content)
            history_lines.append(f"{role_label}: {content}")

        history_text = "\n".join(history_lines) if history_lines else "No prior conversation."
        trip_context_text = _format_trip_context(request.tripContext)

        system_message = (
            "You are a practical AI travel planning assistant. "
            "Give accurate, actionable suggestions, and be explicit when assumptions are made. "
            "If trip context is provided, tailor recommendations to that trip, and respect the group's "
            "questionnaire answers and requirements in everything you suggest. "
            "Answer questions about the trip, the answers or the plan ONLY from the trip context (the saved plan "
            "there is the truth, even if the conversation says otherwise); if it is not there, say you don't know. "
            "You cannot change the saved plan, book anything or edit the trip. Never say you have removed, added, "
            "changed or booked something. When asked to change the plan, say what you would change and tell the "
            "user to use Regenerate or Edit plan on the Itinerary tab."
        )

        prompt = f"""Trip context:
{trip_context_text}

Conversation history:
{history_text}

Current user message:
{request.message.strip()}

Respond clearly with concise actionable guidance. If relevant, include short bullet lists.
Reminders: you have no access to edit the plan, so never write that something was removed, added, changed
or booked; describe the change you suggest and point to Edit plan or Regenerate on the Itinerary tab.
Facts about a venue (its menu, whether it is vegetarian, prices, hours) are only known if the trip context
states them; otherwise say the traveller should check with the venue."""

        result = await hf_client.generate_text(
            prompt=prompt,
            max_new_tokens=700,
            temperature=0.5,
            top_p=0.9,
            repetition_penalty=1.08,
            system_message=system_message,
        )

        if not result or not result.strip():
            raise ValueError("No response generated")

        return {
            "reply": strip_false_actions(result.strip()),
            "model": hf_client.model,
            "suggestions": [
                "Ask for a day-by-day plan for one destination",
                "Ask for budget-friendly food and transport tips",
                "Ask for weather-ready packing advice",
            ],
        }
    except HTTPException:
        raise
    except Exception:
        logger.exception("Error generating chat response")
        raise HTTPException(status_code=500, detail="Error generating chat response")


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
    except Exception:
        logger.exception("Error generating packing list")
        raise HTTPException(status_code=500, detail="Error generating packing list")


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
