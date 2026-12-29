# WandrAI

Plan less. Wander more. WandrAI builds a day-by-day trip plan in minutes and lets a group decide, budget and travel together, on the web, Android and iOS.

**Live:** <https://wandrai.dhiranreddy.cyou>

## What it does

- Generates a full itinerary from a destination, dates and budget, with restaurants and sights checked against OpenStreetMap so closed places are skipped.
- Collects everyone's preferences, runs votes on stays and activities, and splits expenses in any currency.
- Shows every stop on a map, builds a packing list, and keeps documents and photos with the trip.
- Shares a read-only link (optionally password-protected) with people who have no account.
- Turns trip photos into location-verified passport stamps.

## Stack

| Part | Built with | Runs on |
|---|---|---|
| Web app | Next.js 16, React 19, TypeScript, Tailwind, TanStack Query | Vercel |
| API | FastAPI, Beanie/Motor | Render (Singapore) |
| AI | FastAPI app in `ai-model/`, loaded inside the API process in production | Render, with the API |
| Database | MongoDB | Atlas (Mumbai) |
| Files and weekly backups | S3-compatible storage | Backblaze B2 |
| Phone apps | Capacitor shells that load the live web app | App Store, Google Play |

Sign-in supports email/password and Google. Errors go to Sentry; email goes through Resend.

## Repository map

```text
frontend/    Next.js app, PWA, and the Capacitor android/ and ios/ projects
backend/     FastAPI REST/WebSocket API, MongoDB models, tests
ai-model/    AI itinerary and chat service (separate container locally, in-process in production)
docker-compose.yml        Local stack: web, API, AI service, MongoDB
.github/workflows/ci.yml  Lint, tests and builds for web, API, AI, Android and iOS
```

## Run locally

Requirements: Node.js 22, Python 3.11 and Docker Compose v2.

1. Create the local environment files and secrets: see [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md#local-first-run).
2. Start everything:

   ```sh
   docker compose up --build
   ```

3. Open <http://localhost:3001>. API docs are at <http://localhost:8000/docs>; readiness is at <http://localhost:8000/health/ready>.

AI, maps, weather and email need provider keys; without them those features say they are unavailable. The example credentials are for local development only.

## Tests

```sh
cd frontend && npm test && npx eslint app components lib --quiet
backend/venv/bin/python -m pytest backend/tests -q
```

## Deploy

Pushing to `master` deploys the web app (Vercel) and, when `backend/`, `ai-model/` or `render.yaml` change, the API (Render). Setup from scratch, environment variables, the smoke test and the phone-app release steps are in [DEPLOYMENT.md](DEPLOYMENT.md).

## More docs

- [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md): local setup and staging checks
- [PRODUCT_DECISIONS.md](PRODUCT_DECISIONS.md): product decisions and the route map
- [PRODUCT_READINESS_PLAN.md](PRODUCT_READINESS_PLAN.md): launch phases and release gates
