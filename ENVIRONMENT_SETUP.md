# Environment and Staging Setup

This guide describes the repository's current local stack and the minimum staging topology. It does not contain production credentials.

## Local prerequisites

- Node.js 22 and npm (matches the frontend CI setup).
- Python 3.11 for backend/AI development (matches the container and CI runtimes).
- Docker Engine with Compose v2 for the full stack.
- Optional provider credentials: Hugging Face inference token, Google Maps key, weather key, and SMTP credentials. Features that need an absent provider may return unavailable or fallback data; fallback values are not verified live results.

## Local first run

From the repository root (`ai-travel-planner-app`):

```sh
cp .env.example .env
cp backend/.env.example backend/.env
cp ai-model/.env.example ai-model/.env
```

Set the **same random `AI_SERVICE_TOKEN`** in `.env`, `backend/.env`, and `ai-model/.env`. Generate a local-only value with `python -c 'import secrets; print(secrets.token_urlsafe(48))'`. Set local `JWT_SECRET_KEY` in `backend/.env` to another random value. Never reuse development values in staging or production. Put provider credentials in the matching service's local env file.

Then run:

```sh
docker compose config
docker compose up --build
```

Open `http://localhost:3001` for the web app, `http://localhost:8000/health/live` for API liveness, `http://localhost:8000/health/ready` for API dependencies, and `http://localhost:8000/docs` for local OpenAPI docs. The AI service listens on port 8001 inside the private Compose network and is intentionally not published to the host. MongoDB is also private to Compose. To stop the stack, run `docker compose down`; use `docker compose down -v` only when you intentionally want to delete local database and upload volumes.

The frontend's `NEXT_PUBLIC_API_URL` is embedded at build time. Rebuild the frontend after changing it. Compose currently uses local service defaults and local file storage; it is for development and staging smoke checks, not direct production deployment.

## Environment variable ownership

| Setting | Consumer | Local source | Staging/production source |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | Browser bundle/frontend build | Root `.env` | CI build arg or hosting build configuration; must be the public HTTPS API origin |
| `FRONTEND_URL` | Backend CORS and email links | `backend/.env` / root Compose override | Backend runtime secret/config; exact canonical HTTPS origin |
| `MONGODB_URL`, `MONGODB_DB_NAME` | Backend | `backend/.env` (Compose overrides local URL to service name) | Managed MongoDB URL from secret manager; TLS/auth enabled |
| `COOKIE_DOMAIN` | Backend auth cookies | empty | Parent domain shared by web app and API, e.g. `.yourdomain.com` |
| `JWT_SECRET_KEY` | Backend session signing | `backend/.env` | Secret manager; random, unique, rotated with an explicit session invalidation plan |
| `AI_SERVICE_TOKEN` | Backend ↔ AI service | same local random value in backend and AI env files; Compose override | Secret manager injection into both services; unique per environment |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` (or `HF_API_TOKEN`, `HF_MODEL`) | AI service | `ai-model/.env` | Provider credential and an approved, deployable model/provider |
| `GOOGLE_MAPS_API_KEY`, weather credentials | Backend provider clients | `backend/.env` | Restricted provider keys, budgets/quotas, rotation and alerts |
| SMTP settings | Backend email | `backend/.env` | Production mail provider credentials, verified sender/domain, delivery monitoring |
| S3 settings / `STORAGE_BACKEND` | Backend file service | local filesystem by default | Managed object storage, private bucket, encryption, lifecycle and CORS policy |
| `CAPACITOR_SERVER_URL` | Capacitor native sync | not needed for local web; hosted test URL for device tests | Canonical HTTPS web origin for each release channel |

## Staging topology and checks

Use isolated staging instances for the web app, API, AI service, MongoDB, and object storage. Staging should mirror production versions, TLS, public-origin behavior, auth cookies/deep links, and storage policy, while using separate credentials and non-production/test data. Prefer a managed staging MongoDB and object storage if those are the intended production services. Do not expose MongoDB or the AI API directly to the public internet. Do not use production user data in staging.

Before staging deploy:

1. Build immutable images from one commit SHA; set all origins and secrets via the hosting platform, not committed files.
2. Confirm frontend build-time API origin and backend `FRONTEND_URL`, CORS origins, email URLs, and Capacitor URLs agree with staging HTTPS domains.
3. Configure MongoDB auth/TLS, private network access, backups, object storage permissions, and provider quotas.
4. Deploy MongoDB, AI, API, and frontend; wait for readiness in dependency order.
5. Check frontend HTTP success, `/health/live`, `/health/ready`, storage health, AI `/health`, and authenticated API health. Verify the AI provider with a controlled smoke request; `/health` alone only proves the AI process is running.
6. Exercise register/login/refresh/logout, trip create/read, private invitation, a small AI itinerary request, file upload/download, and revoke/delete paths using disposable staging accounts.
7. Record build SHA, test results, health responses, provider status, timings, warnings, and any mock/fallback behavior. Never paste secrets or personal data into the release record.

`/health/ready` on the backend checks MongoDB, AI service process reachability, and storage. It currently does not prove model-provider inference works; keep the explicit AI smoke check. The Compose health checks are local orchestration checks and are not a substitute for deployed monitoring or alert delivery.

## Clean-checkout validation

Frontend commands, from `frontend/`:

```sh
npm ci
npm run lint
npm run type-check
npm test
npm run build
```

Backend commands, from the repository root after installing `backend/requirements.txt` in a Python 3.11 virtual environment:

```sh
python -m flake8 backend --count --select=E9,F63,F7,F82 --show-source --statistics --exclude=venv,__pycache__
python -m pytest backend/tests -q
```

AI service install and import check (same as current CI; does not validate model/provider behavior):

```sh
cd ai-model && pip install -r requirements.txt && python -c "import main; assert main.app"
```

Full native checks are currently defined in `.github/workflows/ci.yml`: Android debug assembly and an unsigned iOS Simulator build. A successful CI native compile is not store-release approval; signed release/archive, links, permissions, and physical-device checks remain separate gates.

## Baseline snapshot

Snapshot recorded during the October 2026 repository pass; collect again from a clean staging release before comparing changes:

- Frontend: 35 page routes; latest checked-in implementation passed TypeScript and Next production build. Last full ESLint run reported 26 warnings, 0 errors. Warning-free lint remains a release-quality task.
- Validation run for this Phase 0 update: Docker Compose config validation passed; backend flake8's CI error/undefined-name rules reported 0 findings; backend pytest passed 109 tests on local Python 3.12.13; AI byte-compile passed; frontend lint exited successfully with 26 warnings; frontend TypeScript passed; Jest passed 41 tests across 3 suites; Next production build passed. CI specifies Python 3.11, so repeat backend tests in that exact runtime before release.
- Local Next build artifacts: approximately 2.8 MB in `.next/static` JavaScript and 4.7 MB in `.next/server` at the time measured. Largest single shared JS file was approximately 67 KB gzip. These are build artifacts, not the user's compressed initial route transfer; measure actual route-level transfer and Web Vitals in a browser.
- Backend/AI: no representative deployed API latency, error rate, AI completion rate, provider outage rate, or generation cost has been measured yet. Establish these from staging traffic before setting numeric product claims or service-level objectives.
- Mobile: native source projects and CI build lanes exist; no physical-device journey or store-signed release was verified in this pass.

## Staging release record template

```text
Environment / release channel:
Commit SHA / image tags:
Deployed at (UTC):
Frontend origin / API origin:
Frontend build and route transfer:
API p50 / p95 and 5xx rate:
AI provider/model / smoke result / latency:
MongoDB and object-storage readiness:
Auth + create trip + invite + itinerary + file smoke:
Web/iOS/Android device and OS versions:
Lint / typecheck / tests / build / native CI:
Fallbacks, known issues, and release owner:
Rollback target and backup/restore evidence:
```
