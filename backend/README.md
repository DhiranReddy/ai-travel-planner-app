# WandrAI API

FastAPI REST/WebSocket service. The data layer is **MongoDB with Motor and Beanie**; it is not PostgreSQL/SQLAlchemy. The AI service is a separate private FastAPI process.

## Run

For the complete local stack, follow the repository [README](../README.md) and [environment guide](../ENVIRONMENT_SETUP.md). For direct development, use Python 3.11, install `requirements.txt`, configure `backend/.env` from `.env.example`, start MongoDB and the AI service, then run from the repository root:

```sh
python -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

Local API: <http://localhost:8000>; OpenAPI: <http://localhost:8000/docs>; liveness: `/health/live`; readiness: `/health/ready`. Do not expose the interactive API docs publicly in production without an explicit decision.

## API areas

Routers cover authentication, trips, participants, questionnaires, itineraries, invitations, external services, files, expenses, packing lists, weather, currency, maps, chatbot, group voting, collaboration, calendar export, advanced expenses, analytics, map builder, Explore, and passport. Exact schemas and routes are published from the running app's OpenAPI document.

## Configuration and security

Copy `.env.example` to `.env` for local use. Required values include MongoDB URL, a unique JWT secret, the AI service URL/token, and the frontend URL. Production config validation requires strong secrets and email configuration. Production must use authenticated TLS MongoDB, private service networking, managed secrets, exact HTTPS CORS origins, object storage, backups, and monitoring. Never commit `.env` files or reuse local credentials.

The backend currently uses MongoDB/Beanie initialization at startup; the repository does not currently define an Alembic migration system. Plan and review database/index changes as a deployment operation. Mock/fallback responses in external API services must be clearly labeled and must not be presented as provider-confirmed data.

## Checks

From the repository root, after installing backend requirements in a Python 3.11 virtual environment:

```sh
python -m flake8 backend --count --select=E9,F63,F7,F82 --show-source --statistics --exclude=venv,__pycache__
python -m pytest backend/tests -q
```

See [staging checks](../ENVIRONMENT_SETUP.md#staging-topology-and-checks) and the [product launch plan](../PRODUCT_READINESS_PLAN.md).
