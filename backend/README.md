# Surfr Backend - FastAPI

Python FastAPI backend for the AI-powered collaborative travel planning platform.

## Features

- **RESTful API** with automatic OpenAPI documentation
- **PostgreSQL** database with SQLAlchemy ORM
- **JWT Authentication** with secure password hashing
- **Email Service** with HTML templates
- **AI Integration** for itinerary generation
- **External APIs** (Google Maps, Weather)
- **File Upload** system with validation
- **Invitation System** with email notifications
- **Data Validation** with Pydantic
- **CORS** enabled for frontend integration
- **Type Hints** throughout the codebase

## Project Structure

```
backend/
â”œâ”€â”€ main.py                    # Application entry point
â”œâ”€â”€ database.py                # Database configuration
â”œâ”€â”€ requirements.txt           # Python dependencies
â”œâ”€â”€ .env.example              # Environment variables template
â”œâ”€â”€ dependencies/             # Auth middleware
â”‚   â””â”€â”€ auth.py
â”œâ”€â”€ models/                   # SQLAlchemy database models
â”‚   â”œâ”€â”€ __init__.py
â”‚   â”œâ”€â”€ user.py
â”‚   â”œâ”€â”€ trip.py
â”‚   â”œâ”€â”€ participant.py
â”‚   â”œâ”€â”€ questionnaire.py
â”‚   â”œâ”€â”€ itinerary.py
â”‚   â”œâ”€â”€ invitation.py
â”‚   â””â”€â”€ file.py
â”œâ”€â”€ schemas/                  # Pydantic schemas for validation
â”‚   â”œâ”€â”€ __init__.py
â”‚   â”œâ”€â”€ user.py
â”‚   â”œâ”€â”€ trip.py
â”‚   â”œâ”€â”€ participant.py
â”‚   â”œâ”€â”€ questionnaire.py
â”‚   â”œâ”€â”€ itinerary.py
â”‚   â”œâ”€â”€ invitation.py
â”‚   â””â”€â”€ file.py
â”œâ”€â”€ routers/                  # API route handlers
â”‚   â”œâ”€â”€ __init__.py
â”‚   â”œâ”€â”€ auth.py              # Authentication endpoints
â”‚   â”œâ”€â”€ trip.py              # Trip management
â”‚   â”œâ”€â”€ participant.py       # Participant management
â”‚   â”œâ”€â”€ questionnaire.py     # Questionnaires
â”‚   â”œâ”€â”€ itinerary.py         # AI-powered itineraries
â”‚   â”œâ”€â”€ invitation.py        # Email invitations
â”‚   â”œâ”€â”€ external.py          # External APIs (Maps, Weather)
â”‚   â””â”€â”€ files.py             # File upload/download
â””â”€â”€ services/                 # Business logic services
    â”œâ”€â”€ auth_service.py       # JWT & password hashing
    â”œâ”€â”€ email_service.py      # Email sending
    â”œâ”€â”€ ai_client.py          # AI model integration
    â”œâ”€â”€ external_api_service.py  # Google Maps, Weather
    â””â”€â”€ file_storage_service.py  # File handling
```

## Installation

### Prerequisites

- Python 3.9+
- PostgreSQL 13+ (or use Supabase)

### Setup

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

5. Update the `.env` file with your configuration:
   - Database credentials (or use provided Supabase)
   - JWT secret key (generate with: `python -c "import secrets; print(secrets.token_urlsafe(32))"`)
   - Optional: Google Maps API key, SMTP credentials, Weather API key

### Database Setup

The database tables will be created automatically when you run the application.

For production, use Alembic migrations:
```bash
alembic init alembic
alembic revision --autogenerate -m "Initial migration"
alembic upgrade head
```

## Running the Application

### Development Mode

**From the project root:**
```bash
cd ..
uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
```

**Or from the backend directory with PYTHONPATH:**
```bash
PYTHONPATH=.. uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

cd '/Applications/Projects/AI Travel Planner/ai-travel-planner-app' && ./backend/venv/bin/uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000

**Or using Python directly:**
```bash
python main.py
```

The application will be available at:
- API: http://localhost:8000
- API Documentation (Swagger): http://localhost:8000/docs
- API Documentation (ReDoc): http://localhost:8000/redoc

### Production Mode

```bash
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --workers 4
```

## API Endpoints

### Authentication (`/auth`)
- `POST /auth/register` - Register new user
- `POST /auth/login` - Login with email/password
- `GET /auth/me` - Get current user profile
- `PUT /auth/me` - Update user profile
- `POST /auth/change-password` - Change password
- `POST /auth/forgot-password` - Request password reset
- `POST /auth/reset-password` - Reset password with token
- `POST /auth/logout` - Logout

### Trips (`/trips`)
- `POST /trips` - Create new trip
- `GET /trips` - Get all trips
- `GET /trips/{trip_id}` - Get trip by ID
- `PUT /trips/{trip_id}` - Update trip
- `PUT /trips/{trip_id}/status` - Update trip status
- `DELETE /trips/{trip_id}` - Delete trip

### Itineraries (`/itineraries`) - AI-Powered
- `POST /itineraries/generate/{trip_id}` - Generate itinerary with AI
- `GET /itineraries/trip/{trip_id}` - Get trip itineraries
- `GET /itineraries/{id}` - Get itinerary by ID
- `POST /itineraries/{id}/optimize` - Optimize itinerary
- `DELETE /itineraries/{id}` - Delete itinerary

### Invitations (`/invitations`) - Email Integration
- `POST /invitations` - Send email invitation
- `GET /invitations/{token}` - Get invitation details
- `POST /invitations/{token}/accept` - Accept invitation
- `POST /invitations/{token}/decline` - Decline invitation
- `POST /invitations/resend/{id}` - Resend invitation
- `GET /invitations/trip/{trip_id}` - List trip invitations

### Files (`/files`)
- `POST /files/upload/{trip_id}` - Upload file (10MB max)
- `GET /files/{file_id}/download` - Download file
- `GET /files/trip/{trip_id}` - List trip files
- `GET /files/{file_id}` - Get file details
- `PUT /files/{file_id}` - Update file metadata
- `DELETE /files/{file_id}` - Delete file
- `GET /files/shared/{file_id}` - Get public file (no auth)

### External APIs (`/external`)
- `POST /external/maps/distance-matrix` - Calculate distances
- `POST /external/maps/directions` - Get directions
- `GET /external/maps/geocode` - Geocode address
- `POST /external/places/search` - Search places
- `GET /external/places/{place_id}` - Get place details
- `POST /external/weather/current` - Current weather
- `POST /external/weather/forecast` - Weather forecast
- `POST /external/pricing/*` - Price estimates (flights, hotels, car rentals)

### Plus: Participants, Questionnaires (see API docs for full list)

## Environment Variables

See `.env.example` for all configuration options:

### Required
- `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE` - Database credentials
- `JWT_SECRET_KEY` - Secret key for JWT tokens
- `FRONTEND_URL` - Frontend URL for CORS and email links

### Optional
- `GOOGLE_MAPS_API_KEY` - For maps integration
- `WEATHER_API_KEY` - For weather data
- `SMTP_*` - For email functionality
- `AI_MODEL_URL` - AI service URL (default: http://localhost:8000)
- `UPLOAD_DIR` - File upload directory (default: ./uploads)
- `MAX_FILE_SIZE` - Max file size in bytes (default: 10MB)

## Testing

Run tests with pytest:
```bash
pytest

# With coverage
pytest --cov=.

# Specific test file
pytest tests/test_auth.py
```

## Integration with AI Service

Make sure the AI model service is running:
```bash
cd ../ai-model
python main.py
```

The AI service should be running at http://localhost:8000

## Code Quality

Format code with black:
```bash
black .
```

Lint with flake8:
```bash
flake8 .
```

Type check with mypy:
```bash
mypy .
```

## Production Deployment

### Recommended Stack:
- **Server**: Ubuntu 20.04+ with Nginx reverse proxy
- **Database**: PostgreSQL (managed service like AWS RDS or Supabase)
- **File Storage**: AWS S3 or Google Cloud Storage
- **Process Manager**: systemd or supervisord
- **Container**: Docker (optional)

### Security Checklist:
- [ ] Change JWT_SECRET_KEY to secure random value
- [ ] Use HTTPS with SSL certificate
- [ ] Set NODE_ENV=production
- [ ] Configure firewall rules
- [ ] Enable database SSL
- [ ] Set up backup strategy
- [ ] Configure rate limiting
- [ ] Enable logging and monitoring
- [ ] Review CORS settings
- [ ] Use environment-specific secrets

## Documentation

- Complete API documentation available at `/api/docs` (Swagger UI)
- See `../API_DOCUMENTATION.md` for detailed endpoint reference
- See `../QUICK_START.md` for quick start guide

## Support

For issues or questions:
1. Check the API documentation at `/api/docs`
2. Review the logs in the terminal
3. Check `.env` configuration
4. Ensure database is accessible
5. Verify AI service is running (for itinerary generation)

## License

MIT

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
â”œâ”€â”€ main.py                 # Application entry point
â”œâ”€â”€ database.py            # Database configuration
â”œâ”€â”€ requirements.txt       # Python dependencies
â”œâ”€â”€ .env.example          # Environment variables template
â”œâ”€â”€ models/               # SQLAlchemy database models
â”‚   â”œâ”€â”€ __init__.py
â”‚   â”œâ”€â”€ trip.py
â”‚   â”œâ”€â”€ participant.py
â”‚   â”œâ”€â”€ questionnaire.py
â”‚   â””â”€â”€ itinerary.py
â”œâ”€â”€ schemas/              # Pydantic schemas for validation
â”‚   â”œâ”€â”€ __init__.py
â”‚   â”œâ”€â”€ trip.py
â”‚   â”œâ”€â”€ participant.py
â”‚   â”œâ”€â”€ questionnaire.py
â”‚   â””â”€â”€ itinerary.py
â””â”€â”€ routers/              # API route handlers
    â”œâ”€â”€ __init__.py
    â”œâ”€â”€ auth.py
    â”œâ”€â”€ trip.py
    â”œâ”€â”€ participant.py
    â”œâ”€â”€ questionnaire.py
    â””â”€â”€ itinerary.py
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
uvicorn main:app --reload --port 8000
```

The API will be available at:
- API: http://localhost:8000
- Docs (Swagger UI): http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc

### Production Mode

```bash
uvicorn main:app --host 0.0.0.0 --port 8000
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

- **Controllers â†’ Routers**: API endpoints moved to `routers/`
- **Services â†’ Direct DB access**: Business logic in route handlers
- **Entities â†’ Models**: TypeORM entities converted to SQLAlchemy models
- **DTOs â†’ Schemas**: Class-validator DTOs converted to Pydantic schemas
- **Modules â†’ Routers**: Module structure flattened to router-based organization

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

