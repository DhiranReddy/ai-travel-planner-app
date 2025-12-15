# AI Model Service

Python-based AI service for travel itinerary generation and recommendations.

## Features

- **AI-Powered Itinerary Generation**: Uses OpenAI GPT-4 to create personalized travel itineraries
- **Data Preprocessing**: Normalizes and aggregates questionnaire responses
- **Recommendation Engine**: Provides personalized activity, restaurant, and attraction recommendations
- **Itinerary Optimization**: Optimizes itineraries based on user feedback (cheaper, faster, child-friendly, etc.)

## Project Structure

```
ai-model/
├── services/
│   ├── itinerary_generator.py    # AI itinerary generation
│   ├── data_preprocessor.py      # Response preprocessing
│   └── recommendation_engine.py   # Recommendation engine
├── main.py                        # FastAPI application
├── requirements.txt               # Python dependencies
└── .env.example                   # Environment variables template
```

## Installation

### Prerequisites
- Python 3.9 or higher
- OpenAI API key

### Setup

```bash
# Create virtual environment
python -m venv venv

# Activate virtual environment
# On Windows:
venv\Scripts\activate
# On macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Copy environment variables
cp .env.example .env

# Update .env with your OpenAI API key
```

## Running the Service

```bash
# Development mode (with auto-reload)
python main.py

# Or using uvicorn directly
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

The service will be available at `http://localhost:8000`

API documentation will be available at `http://localhost:8000/docs` (Swagger UI)

## API Endpoints

### Health Check
- `GET /` - Service information
- `GET /health` - Health check

### AI Services
- `POST /api/generate-itinerary` - Generate a new itinerary
  - Request body: `{ trip, responses, optimizationCriteria, additionalInstructions }`
  - Returns: Complete itinerary with daily plans, budget, and recommendations

- `POST /api/preprocess` - Preprocess questionnaire responses
  - Request body: `{ responses }`
  - Returns: Aggregated and normalized data

- `POST /api/recommendations` - Get personalized recommendations
  - Request body: `{ preferences, location, category }`
  - Returns: List of recommendations

- `POST /api/optimize-itinerary` - Optimize existing itinerary
  - Request body: `{ currentItinerary, feedback, optimizationType }`
  - Returns: Optimized itinerary

## Environment Variables

See `.env.example` for all configuration options:

- `OPENAI_API_KEY` - Your OpenAI API key (required)
- `MODEL_NAME` - GPT model to use (default: gpt-4-turbo-preview)
- `TEMPERATURE` - Model temperature (default: 0.7)
- `MAX_TOKENS` - Max tokens for response (default: 4000)
- `PORT` - Server port (default: 8000)
- `DEBUG` - Debug mode (default: True)

## Integration with Backend

The backend NestJS service communicates with this AI service via HTTP:

1. Backend calls `/api/generate-itinerary` with trip and response data
2. AI service processes the data and calls OpenAI GPT
3. Returns structured JSON with itinerary details
4. Backend enriches with maps/cost data and saves to database

## Development Notes

- The service includes fallback mock data for development when OpenAI API is unavailable
- All responses are in JSON format for easy integration
- Error handling returns appropriate HTTP status codes
- CORS is configured to allow requests from the backend service

## Future Enhancements

- [ ] Add caching for similar requests
- [ ] Implement rate limiting
- [ ] Add support for multiple LLM providers
- [ ] Integrate with knowledge bases for better recommendations
- [ ] Add vector embeddings for semantic search
- [ ] Implement fine-tuned models for specific destinations
