# WandrAI

WandrAI is a collaborative travel planning product for the web, with Capacitor shells for Android and iOS. The current stack is a Next.js/TypeScript frontend, a FastAPI backend, MongoDB, and a separate FastAPI AI service.

## Repository map

```text
frontend/    Next.js app, PWA, Capacitor Android/iOS projects
backend/     FastAPI REST/WebSocket API and MongoDB/Beanie models
ai-model/    Private FastAPI service for AI itinerary/chat features
docker-compose.yml  Local multi-service stack
.github/workflows/ci.yml  Web/backend/AI/native CI
```

## Run locally

Requirements: Node.js 22/npm, Python 3.11 for direct service development, and Docker Compose v2 for the full stack.

1. Follow [Environment and Staging Setup](ENVIRONMENT_SETUP.md#local-first-run) to create local environment files and generate secrets.
2. Start services:

   ```sh
   docker compose up --build
   ```

3. Open the web app at <http://localhost:3001>. API docs are at <http://localhost:8000/docs> and readiness is at <http://localhost:8000/health/ready>.

The AI service (port 8001) and MongoDB are internal to the Compose network. The local Compose stack and example credentials are for development only; use managed secrets, private networking, HTTPS, backups, and object storage for staging/production. Configure provider keys to enable live AI/maps/weather/email features; without them those features report that they are unavailable.

## Deploy

Production runs on Vercel (web), Render (API + AI, via `render.yaml`) and MongoDB Atlas under one custom domain. Follow [DEPLOYMENT.md](DEPLOYMENT.md).

## Validation

The canonical clean-checkout commands and staging smoke-check list are in [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md). Current product decisions are recorded as proposals in [PRODUCT_DECISIONS.md](PRODUCT_DECISIONS.md). Product launch phases and release gates are in [PRODUCT_READINESS_PLAN.md](PRODUCT_READINESS_PLAN.md).

## Product identity and routes

Use **WandrAI** in user-facing copy and current documentation. Canonical signed-in routes are `/dashboard`, `/trips`, `/trips/new`, and `/trips/[id]`. `/dashboard-premium` and `/login-premium` redirect to their canonical paths. Refer to `PRODUCT_DECISIONS.md` for the full route map and pending MVP decisions.
