# Architecture

WandrAI is one FastAPI service, one Next.js web app and two thin phone shells. The API
owns every domain (trips, plans, money, files, passport) and talks to one MongoDB
database. The AI planner is a separate FastAPI app in `ai-model/`, but in production it is
mounted inside the API process. That keeps the whole backend on one free Render instance,
with no second service to wake from sleep.

```mermaid
flowchart LR
  subgraph Clients
    W[Web app<br/>Next.js on Vercel]
    A[Android app<br/>Capacitor shell]
    I[iPhone<br/>home-screen web app]
  end
  subgraph Render["Render (Singapore)"]
    API[FastAPI API<br/>REST + WebSocket]
    AI[AI planner<br/>ai-model, in-process]
    BK[Weekly backup job]
  end
  DB[(MongoDB Atlas<br/>Mumbai)]
  B2[(Backblaze B2<br/>files + backups)]
  AUTH[[auth.dhiranreddy.cyou<br/>Google sign-in]]
  LLM[[NVIDIA-hosted LLM]]
  OSM[[OpenStreetMap<br/>Overpass, Nominatim]]
  WX[[OpenWeather]]
  RS[[Resend email]]
  SE[[Sentry]]

  W -- HTTPS, cookies --> API
  A -- loads the live site --> W
  I -- loads the live site --> W
  W -- Google sign-in --> AUTH
  API <--> DB
  API --> AI --> LLM
  API --> OSM
  API --> WX
  API --> B2
  BK --> B2
  API --> RS
  API --> SE
  W --> SE
```

## Request path

1. The browser (or the phone shell, which loads the same site) calls the API with an
   HttpOnly session cookie. Native clients that need tokens send `X-Client-Platform: native`
   and get bearer tokens instead.
2. Each access token carries a session id. The API checks that session in MongoDB on every
   request, so signing a device out in Settings ends it at once.
3. Routers validate input with Pydantic, load documents with Beanie and check that the user
   belongs to the trip before reading or writing anything in it.

## Making a plan

```mermaid
sequenceDiagram
  participant U as Traveller
  participant W as Web app
  participant API
  participant AI as AI planner
  participant OSM as OpenStreetMap
  U->>W: Destination, dates, budget
  W->>API: POST /trips
  U->>W: Questionnaire answers (each member)
  W->>API: POST /questionnaires/responses
  W->>API: POST /itineraries/generate/{trip}
  API->>AI: Trip + readable answers
  AI-->>API: Day-by-day draft
  API->>API: Check diet, pace, must-include, avoid (plan_rules)
  API->>OSM: Is each place open that day and time?
  OSM-->>API: Opening hours, closures
  API->>AI: Second pass if anything failed
  API-->>W: Saved plan, version 1
```

A plan can't be generated until the person asking has answered the trip questionnaire.
The answers become hard rules the draft is checked against before it is saved.

## Backend layout

```text
backend/
  main.py              app assembly: middleware, routers, startup, AI mount, backup schedule
  routers/             one module per area (trip, itinerary, expense, passport, explore, ...)
  models/              Beanie documents
  schemas/             request and response models
  services/            plan_rules, place_verification, osm_tools, db_backup, email, storage, ...
  dependencies/auth.py session-checked current user
  tests/               pytest suite
ai-model/
  main.py              planner and chat API
  services/            itinerary_generator, recommendation_engine, destination_knowledge
frontend/
  app/                 Next.js App Router pages ((auth), (dashboard), shared, get-app, ...)
  components/          UI, phone layouts, dialogs
  lib/                 API client, auth, offline mode, install prompt, error tracking
  android/, ios/       Capacitor projects
```

## Data

MongoDB holds users, sessions, trips, participants, questionnaires and responses,
itineraries (versioned), expenses and settlements, polls, packing items, files metadata,
passport stamps and published itineraries. File bytes live in Backblaze B2. A full database
dump goes to B2 once a week.
