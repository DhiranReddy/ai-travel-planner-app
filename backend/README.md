# Travel Planner Backend - FastAPI

FastAPI-based backend for the AI-powered collaborative travel planning platform.

## Features

- **RESTful API** with automatic OpenAPI documentation
- **PostgreSQL** database with SQLAlchemy ORM
- **Authentication** with JWT tokens
- **Data Validation** with Pydantic
- **CORS** enabled for frontend integration
- **Type Hints** throughout the codebase
- **Trip Management**: Create and manage trip plans with dates, destinations, and constraints
- **Participant Invitations**: Invite participants via email
- **Dynamic Questionnaires**: Tailored questionnaires for each trip
- **AI-Powered Itinerary Generation**: Uses AI model to generate optimized itineraries
- **External API Integration**: Google Maps API for distances, travel APIs for costs

## Project Structure

```
backend/
├── main.py                 # Application entry point
├── database.py            # Database configuration
├── requirements.txt       # Python dependencies
├── .env.example          # Environment variables template
├── models/               # SQLAlchemy database models
│   ├── __init__.py
│   ├── trip.py
│   ├── participant.py
│   ├── questionnaire.py
│   └── itinerary.py
├── schemas/              # Pydantic schemas for validation
│   ├── __init__.py
│   ├── trip.py
│   ├── participant.py
│   ├── questionnaire.py
│   └── itinerary.py
└── routers/              # API route handlers
    ├── __init__.py
    ├── auth.py
    ├── trip.py
    ├── participant.py
    ├── questionnaire.py
    └── itinerary.py
```

## Installation

### Prerequisites

- Python 3.9+
- PostgreSQL 13+

### Installation

1. Create a virtual environment:
```bash
python -m venv venv
```

2. Activate the virtual environment:
```bash
# Windows
venv\Scripts\activate

# macOS/Linux
source venv/bin/activate
```

3. Install dependencies:
```bash
pip install -r requirements.txt
```

4. Create `.env` file from `.env.example`:
```bash
cp .env.example .env
```

5. Update the `.env` file with your configuration.

### Database Setup

1. Create PostgreSQL database:
```sql
CREATE DATABASE travel_planner;
```

2. The tables will be created automatically when you run the application.

## Running the Application

### Development Mode

```bash
python main.py
```

or with uvicorn:

```bash
uvicorn main:app --reload --port 3000
```

The API will be available at:
- API: http://localhost:3000
- Docs (Swagger UI): http://localhost:3000/api/docs
- ReDoc: http://localhost:3000/api/redoc

### Production Mode

```bash
uvicorn main:app --host 0.0.0.0 --port 3000
```

## API Endpoints

### Trips
- `POST /trips` - Create a new trip
- `GET /trips` - Get all trips
- `GET /trips/{trip_id}` - Get trip by ID
- `PUT /trips/{trip_id}` - Update trip
- `PUT /trips/{trip_id}/status` - Update trip status
- `DELETE /trips/{trip_id}` - Delete trip

### Participants
- `POST /participants` - Add participant to trip
- `GET /participants/trip/{trip_id}` - Get trip participants
- `GET /participants/{participant_id}` - Get participant by ID
- `DELETE /participants/{participant_id}` - Remove participant

### Questionnaires
- `POST /questionnaires` - Create questionnaire
- `GET /questionnaires/trip/{trip_id}` - Get trip questionnaires
- `GET /questionnaires/{questionnaire_id}` - Get questionnaire by ID
- `POST /questionnaires/responses` - Submit response
- `GET /questionnaires/{questionnaire_id}/responses` - Get all responses
- `DELETE /questionnaires/{questionnaire_id}` - Delete questionnaire

### Itineraries
- `GET /itineraries/trip/{trip_id}` - Get trip itineraries
- `GET /itineraries/{itinerary_id}` - Get itinerary by ID
- `POST /itineraries/generate/{trip_id}` - Generate new itinerary
- `DELETE /itineraries/{itinerary_id}` - Delete itinerary

### Authentication
- `POST /auth/login` - User login
- `POST /auth/register` - User registration
- `POST /auth/logout` - User logout

## Development

### Code Style

The project follows PEP 8 style guidelines. Format your code with:

```bash
black .
```

### Testing

Run tests with:

```bash
pytest
```

## Migration from NestJS

This FastAPI backend replaces the previous NestJS implementation with equivalent functionality:

- **Controllers → Routers**: API endpoints moved to `routers/`
- **Services → Direct DB access**: Business logic in route handlers
- **Entities → Models**: TypeORM entities converted to SQLAlchemy models
- **DTOs → Schemas**: Class-validator DTOs converted to Pydantic schemas
- **Modules → Routers**: Module structure flattened to router-based organization

## Next Steps

1. Install dependencies: `npm install`
2. Set up PostgreSQL database
3. Configure `.env` file
4. Run migrations (if any)
5. Start the Python AI model service
6. Start the backend: `npm run start:dev`

## Development Notes

- TypeScript errors about missing modules are expected until dependencies are installed
- Authentication is currently a stub and needs to be implemented
- External API services have mock data for development
- Email service for invitations needs to be implemented
