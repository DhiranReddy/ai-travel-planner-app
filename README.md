# WandrAI

Plan less. Wander more. WandrAI builds a day-by-day trip plan in minutes and lets a group decide, budget and travel together.

**Live:** <https://wandrai.dhiranreddy.cyou> · **Phone app:** <https://wandrai.dhiranreddy.cyou/get-app>

![The WandrAI landing page](docs/media/landing.gif)

| Open a trip and its day-by-day plan | Split costs and settle up | Start a new trip |
|:---:|:---:|:---:|
| ![Home, a trip overview and its itinerary](docs/media/plan.gif) | ![Expenses, budget and who owes whom](docs/media/money.gif) | ![The three-step new trip flow](docs/media/newtrip.gif) |

<sub>Recorded on a local copy with demo data.</sub>

## What it does

- Generates a full itinerary from a destination, dates, budget and the group's answers to a short questionnaire. Restaurants and sights are checked against OpenStreetMap, so places that are closed on the day are skipped.
- Collects everyone's preferences, runs votes on stays and activities, and splits expenses in any currency with the fewest transfers to settle up.
- Shows every stop on a map, builds a packing list, and keeps documents and photos with the trip.
- Answers questions about the trip through a built-in assistant.
- Shares a read-only link (optionally password-protected) with people who have no account.
- Turns trip photos into location-verified passport stamps.

## Get the app

The apps are not in the App Store or Google Play yet. Both are free:

- **Android:** download the APK from [/get-app](https://wandrai.dhiranreddy.cyou/get-app) and open it (Android 7 or later). Chrome can also install the site as an app.
- **iPhone:** open the site in Safari, tap Share, then Add to Home Screen. It opens full screen like any other app.

## Stack

| Part | Built with | Runs on |
|---|---|---|
| Web app | Next.js 16, React 19, TypeScript, Tailwind, TanStack Query | Vercel |
| API | FastAPI, Beanie/Motor | Render (Singapore) |
| AI | FastAPI app in `ai-model/`, loaded inside the API process in production | Render, with the API |
| Database | MongoDB | Atlas (Mumbai) |
| Files and weekly backups | S3-compatible storage | Backblaze B2 |
| Phone apps | Capacitor shell (Android) and installable web app (iPhone), both loading the live site | APK download, home screen |

Sign-in supports email/password and Google. Errors and uptime go to Sentry; email goes through Resend; visits are counted with Vercel Web Analytics (no cookies).

## API

Base URL: `https://api.wandrai.dhiranreddy.cyou`. Interactive docs are served only locally, at <http://localhost:8000/docs>.

- **Auth:** the web app signs in with HttpOnly cookies. Other clients send `X-Client-Platform: native` to `/auth/login`, which then returns `access_token` and `refresh_token`; send the access token as `Authorization: Bearer <token>` and renew it with `/auth/refresh`.
- **Errors:** JSON with a `detail` message. Sign-in, password reset, AI, sharing and map lookups are rate limited and answer `429` when exceeded.
- **Health:** `/health/live` checks the process; `/health/ready` (also `/health`) checks the database, AI and storage.

All 158 endpoints, grouped by area. "Sign-in" means the route needs a signed-in user.

<!-- generated from backend routes: 158 endpoints -->
<details>
<summary><b>Accounts and sign-in</b> (16)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `POST` | `/auth/register` | no | Register a new user account |
| `POST` | `/auth/login` | no | Login with email and password |
| `POST` | `/auth/oauth/exchange` | no | Finish Google sign-in: swap the auth service's one-time code for a WandrAI session |
| `GET` | `/auth/me` | yes | Get current authenticated user profile |
| `PUT` | `/auth/me` | yes | Update current user profile |
| `POST` | `/auth/change-password` | yes | Change user password |
| `POST` | `/auth/forgot-password` | no | Request password reset token |
| `POST` | `/auth/send-verification-email` | yes | Send account verification email to current user |
| `POST` | `/auth/verify-email` | no | Verify account email using verification token |
| `POST` | `/auth/reset-password` | no | Reset password using reset token |
| `POST` | `/auth/refresh` | no | Swap a refresh token for a new access token |
| `POST` | `/auth/delete-account` | yes | Permanently delete the signed-in account and its data (see services/account_deletion) |
| `POST` | `/auth/logout` | no | Logout current user |
| `GET` | `/auth/sessions` | yes | List signed-in devices |
| `DELETE` | `/auth/sessions` | yes | Sign out every device except the one named in `keep` (this device) |
| `DELETE` | `/auth/sessions/{session_id}` | yes | Sign out one device |

</details>

<details>
<summary><b>Trips and sharing</b> (14)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `POST` | `/trips` | yes | Create a new trip (requires authentication) |
| `GET` | `/trips` | yes | Get all trips for the authenticated user (owned + joined as participant) |
| `GET` | `/trips/{trip_id}` | yes | Get a trip by ID (requires authentication and ownership) |
| `PUT` | `/trips/{trip_id}` | yes | Update a trip (requires authentication and ownership) |
| `PUT` | `/trips/{trip_id}/status` | yes | Update trip status (requires authentication and ownership) |
| `POST` | `/trips/{trip_id}/duplicate` | yes | Duplicate a trip, creating a new copy in planning status |
| `DELETE` | `/trips/{trip_id}` | yes | Delete a trip (requires authentication and ownership) |
| `GET` | `/trips/{trip_id}/timeline` | yes | Get trip timeline with activities and expenses organized by date |
| `POST` | `/trips/{trip_id}/share` | yes | Generate a shareable link for the trip |
| `PUT` | `/trips/{trip_id}/share/settings` | yes | Update sharing settings for a trip |
| `DELETE` | `/trips/{trip_id}/share` | yes | Revoke the share link for a trip |
| `GET` | `/trips/shared/{share_token}` | no | Get an unlisted shared trip by token |
| `POST` | `/trips/shared/{share_token}/access` | no | Verify a password before returning a password-protected shared trip |
| `GET` | `/trips/{trip_id}/budget-alerts` | yes | Get budget alerts for a trip based on expense tracking |

</details>

<details>
<summary><b>Trip members</b> (4)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `POST` | `/participants` | yes | Create a new participant (requires authentication and trip ownership) |
| `GET` | `/participants/trip/{trip_id}` | yes | Get all participants for a trip (requires authentication) |
| `GET` | `/participants/{participant_id}` | yes | Get a participant by ID (requires authentication) |
| `DELETE` | `/participants/{participant_id}` | yes | Delete a participant (requires authentication and trip ownership) |

</details>

<details>
<summary><b>Questionnaires</b> (8)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `POST` | `/questionnaires` | yes | Create a new questionnaire (requires authentication and trip ownership) |
| `POST` | `/questionnaires/trip/{trip_id}/default` | yes | Give a trip the standard preferences questionnaire (trips made before it was automatic) |
| `GET` | `/questionnaires/trip/{trip_id}` | yes | Get all questionnaires for a trip (requires authentication) |
| `GET` | `/questionnaires/{questionnaire_id}` | yes | Get a questionnaire by ID (requires authentication) |
| `POST` | `/questionnaires/responses` | yes | Submit a response from the authenticated trip dashboard |
| `PUT` | `/questionnaires/responses/{response_id}` | yes | Update a response after authenticating the trip owner |
| `GET` | `/questionnaires/{questionnaire_id}/responses` | yes | Get all responses for a questionnaire (requires authentication) |
| `DELETE` | `/questionnaires/{questionnaire_id}` | yes | Delete a questionnaire (requires authentication and trip ownership) |

</details>

<details>
<summary><b>Itineraries (AI plans)</b> (9)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `POST` | `/itineraries/warm-up` | yes | Wake the AI service while the person is still looking around, so generating is quick |
| `GET` | `/itineraries/trip/{trip_id}` | yes | Get all itineraries for a trip |
| `GET` | `/itineraries/{itinerary_id}` | yes | Get an itinerary by ID |
| `GET` | `/itineraries/generation-status/{trip_id}` | yes | Whether a plan is being generated for this trip, so a page opened mid-run can wait for it |
| `POST` | `/itineraries/generate/{trip_id}` | yes | Generate a new itinerary for a trip using AI |
| `POST` | `/itineraries/{itinerary_id}/optimize` | yes | Optimize an existing itinerary based on feedback |
| `DELETE` | `/itineraries/{itinerary_id}` | yes | Delete an itinerary |
| `PATCH` | `/itineraries/{itinerary_id}/schedule` | yes | Update itinerary schedule and return overlap warnings |
| `POST` | `/itineraries/packing-list/{trip_id}` | yes | Generate an AI-powered packing list for a trip |

</details>

<details>
<summary><b>Invitations</b> (6)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `POST` | `/invitations` | yes | Send a trip invitation via email |
| `GET` | `/invitations/{token}` | no | Get invitation details by token (public endpoint) |
| `POST` | `/invitations/{token}/accept` | no | Accept a trip invitation |
| `POST` | `/invitations/{token}/decline` | no | Decline a trip invitation |
| `POST` | `/invitations/resend/{participant_id}` | yes | Resend invitation to a participant |
| `GET` | `/invitations/trip/{trip_id}` | yes | Get all invitations for a trip |

</details>

<details>
<summary><b>Maps, places and weather (provider proxy)</b> (9)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `POST` | `/external/maps/distance-matrix` | yes | Calculate distances and travel times between multiple locations |
| `POST` | `/external/maps/directions` | yes | Get detailed directions between locations with optional waypoints |
| `GET` | `/external/maps/geocode` | yes | Convert an address to geographic coordinates (latitude/longitude) |
| `GET` | `/external/maps/reverse-geocode` | yes | Convert coordinates to an address |
| `POST` | `/external/places/search` | yes | Search for places like restaurants, attractions, hotels, etc |
| `GET` | `/external/places/{place_id}` | yes | Get detailed information about a specific place |
| `POST` | `/external/weather/current` | yes | Get current weather for a location |
| `POST` | `/external/weather/forecast` | yes | Get weather forecast for a location |
| `GET` | `/external/image` | yes | Return a cached image URL for the given search query |

</details>

<details>
<summary><b>Files and photos</b> (9)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `POST` | `/files/upload/{trip_id}` | yes | Upload a file to a trip |
| `GET` | `/files/{file_id}/download` | yes | Download a file by ID |
| `GET` | `/files/trip/{trip_id}` | yes | Get all files for a trip |
| `GET` | `/files/{file_id}` | yes | Get file details by ID |
| `PUT` | `/files/{file_id}` | yes | Update file metadata (description, category, visibility) |
| `DELETE` | `/files/{file_id}` | yes | Delete a file |
| `GET` | `/files/shared/{file_id}` | no | Get a shared (public) file without authentication |
| `GET` | `/files/trip/{trip_id}/photos` | yes | Get all photos for a trip (filtered by image mime types) |
| `PUT` | `/files/{file_id}/caption` | yes | Update photo caption and location |

</details>

<details>
<summary><b>Expenses and settlement</b> (13)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `POST` | `/expenses` | yes | Create a new expense (requires authentication) |
| `GET` | `/expenses/trip/{trip_id}` | yes | Get all expenses for a trip (requires authentication) |
| `GET` | `/expenses/trip/{trip_id}/summary` | yes | Get expense summary for a trip (requires authentication) |
| `GET` | `/expenses/trip/{trip_id}/settlement` | yes | Who owes whom, with the fewest transfers |
| `POST` | `/expenses/trip/{trip_id}/settlement/complete` | yes | Mark matching unpaid splits as paid for a settlement transfer |
| `GET` | `/expenses/trip/{trip_id}/settlement/history` | yes | Return settlement transfer audit history for a trip |
| `POST` | `/expenses/trip/{trip_id}/settlement/undo/{transfer_id}` | yes | Undo a previously completed settlement transfer |
| `POST` | `/expenses/trip/{trip_id}/settlement/settle-all` | yes | Complete all currently suggested settlement transfers |
| `GET` | `/expenses/{expense_id}` | yes | Get a specific expense (requires authentication) |
| `PATCH` | `/expenses/{expense_id}` | yes | Update an expense (requires authentication) |
| `PATCH` | `/expenses/{expense_id}/mark-paid` | yes | Mark a participant's split as paid/unpaid (requires authentication) |
| `GET` | `/expenses/trip/{trip_id}/analytics` | yes | Get detailed expense analytics for charts and visualizations |
| `DELETE` | `/expenses/{expense_id}` | yes | Delete an expense (requires authentication) |

</details>

<details>
<summary><b>Packing list</b> (6)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `POST` | `/packing-list/generate` | yes | Generate AI-powered packing list based on trip details |
| `POST` | `/packing-list` | yes | Create a packing list item |
| `GET` | `/packing-list/trip/{trip_id}` | yes | Get packing list for a trip |
| `GET` | `/packing-list/trip/{trip_id}/summary` | yes | Get packing list summary with completion stats |
| `PATCH` | `/packing-list/{item_id}` | yes | Update a packing item |
| `DELETE` | `/packing-list/{item_id}` | yes | Delete a packing item |

</details>

<details>
<summary><b>Weather</b> (3)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `GET` | `/weather/trip/{trip_id}` | yes | Get weather forecast for entire trip Fetches forecasts for all destinations across trip dates Results are cach |
| `GET` | `/weather/destination/{destination}` | yes | Get weather forecast for a specific destination Useful for planning tools |
| `DELETE` | `/weather/cache/{trip_id}` | yes | Clear cached weather data for a trip Forces fresh fetch on next request |

</details>

<details>
<summary><b>Currency</b> (4)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `GET` | `/currency/rates` | yes | Get exchange rates relative to base currency |
| `GET` | `/currency/supported` | yes | Get supported currency codes |
| `POST` | `/currency/convert` | yes | Convert an amount between two currencies |
| `GET` | `/currency/trip/{trip_id}/summary` | yes | Convert trip expense totals and category totals to target currency |

</details>

<details>
<summary><b>Trip map</b> (1)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `GET` | `/maps/trip/{trip_id}/locations` | yes | Return map-ready locations extracted from trip and latest itinerary |

</details>

<details>
<summary><b>Trip assistant</b> (3)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `GET` | `/chatbot/history` | yes | Load persisted chatbot history for current user and optional trip |
| `DELETE` | `/chatbot/history` | yes | Clear persisted chatbot history for current user and optional trip |
| `POST` | `/chatbot/message` | yes | Get an AI chatbot response for travel planning support |

</details>

<details>
<summary><b>Group voting</b> (8)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `POST` | `/group-voting/trips/{trip_id}/polls` | yes | Create a poll for destination/activity/date voting |
| `GET` | `/group-voting/trips/{trip_id}/polls` | yes | List all polls for a trip |
| `POST` | `/group-voting/polls/{poll_id}/vote` | yes | Cast or update a participant vote for one poll option |
| `POST` | `/group-voting/polls/{poll_id}/auto-pick` | yes | Auto-pick the poll winner based on current votes and close poll |
| `POST` | `/group-voting/trips/{trip_id}/auto-pick-winners` | yes | Auto-pick winners for all open polls in a trip |
| `POST` | `/group-voting/polls/{poll_id}/reopen` | yes | Open a closed poll again so people can keep voting; its winner is cleared |
| `DELETE` | `/group-voting/polls/{poll_id}` | yes | Delete a poll |
| `GET` | `/group-voting/trips/{trip_id}/winners` | yes | Get latest winner by category for destination/activity/date decisions |

</details>

<details>
<summary><b>Live collaboration</b> (2)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `WS` | `/collaboration/ws/itinerary/{itinerary_id}` | yes | Live edits and presence for an itinerary |
| `GET` | `/collaboration/itineraries/{itinerary_id}/collaborators` | yes | Get list of users currently collaborating on an itinerary |

</details>

<details>
<summary><b>Calendar export</b> (3)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `GET` | `/calendar-export/itineraries/{itinerary_id}/ical` | yes | Export itinerary as iCal (.ics) file for import into calendar applications |
| `POST` | `/calendar-export/trips/{trip_id}/google-calendar` | yes | Generate Google Calendar creation link for a trip |
| `GET` | `/calendar-export/itineraries/{itinerary_id}/export-formats` | yes | Get available export formats for an itinerary |

</details>

<details>
<summary><b>Itemized expenses</b> (5)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `POST` | `/advanced-expenses/trips/{trip_id}/create-itemized` | yes | Create itemized expense |
| `POST` | `/advanced-expenses/trips/{trip_id}/calculate-settlements` | yes | Calculate settlements |
| `GET` | `/advanced-expenses/trips/{trip_id}/summary` | yes | Get expense summary |
| `GET` | `/advanced-expenses/trips/{trip_id}/expenses` | yes | List trip expenses |
| `POST` | `/advanced-expenses/expenses/{expense_id}/mark-settled` | yes | Mark expense settled |

</details>

<details>
<summary><b>Trip analytics</b> (6)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `GET` | `/analytics/trips/{trip_id}/overview` | yes | Get spending overview for a trip |
| `GET` | `/analytics/trips/{trip_id}/spending-by-category` | yes | Get spending breakdown by expense category |
| `GET` | `/analytics/trips/{trip_id}/spending-by-person` | yes | Get per-person spending breakdown |
| `GET` | `/analytics/trips/{trip_id}/budget-status` | yes | Get budget status for a trip |
| `GET` | `/analytics/trips/{trip_id}/settlements-summary` | yes | Get summary of settlement status |
| `GET` | `/analytics/trips/{trip_id}/full-report` | yes | Get comprehensive analytics report for trip |

</details>

<details>
<summary><b>Map builder and routes</b> (5)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `GET` | `/map-builder/trips/{trip_id}/map-view` | yes | Get the complete map view of the trip's itinerary |
| `POST` | `/map-builder/trips/{trip_id}/optimize-route` | yes | Optimize the order of POIs for a specific day to minimize travel distance |
| `POST` | `/map-builder/map/geocode` | yes | Convert an address to geographic coordinates |
| `POST` | `/map-builder/map/nearby-pois` | yes | Find nearby points of interest |
| `GET` | `/map-builder/trips/{trip_id}/route-summary` | yes | Get route summary for a specific day |

</details>

<details>
<summary><b>Explore (published trips)</b> (8)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `POST` | `/explore/publish/{trip_id}` | yes | Publish a completed trip's itinerary to the Explore feed |
| `GET` | `/explore/feed` | yes | Paginated explore feed with filters and sorting |
| `GET` | `/explore/{itinerary_id}` | yes | Get full detail of a published itinerary |
| `POST` | `/explore/{itinerary_id}/like` | yes | Toggle like on a published itinerary |
| `POST` | `/explore/{itinerary_id}/save` | yes | Toggle save/bookmark on a published itinerary |
| `GET` | `/explore/saved/list` | yes | Get current user's saved/bookmarked published itineraries |
| `POST` | `/explore/{itinerary_id}/clone` | yes | Clone a published itinerary into the user's own trips |
| `DELETE` | `/explore/{itinerary_id}` | yes | Remove a published itinerary (owner only) |

</details>

<details>
<summary><b>Passport stamps</b> (9)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `POST` | `/passport/stamp/{trip_id}` | yes | Upload a photo, extract EXIF GPS, reverse-geocode, and create a passport stamp |
| `GET` | `/passport` | yes | Get current user's digital passport data |
| `GET` | `/passport/card` | yes | Generate passport card data with stats and top stamps for rendering |
| `GET` | `/passport/stamps` | yes | List all stamps for the current user, optionally filtered by trip |
| `DELETE` | `/passport/stamps/{stamp_id}` | yes | Remove a stamp |
| `GET` | `/passport/stamps/{stamp_id}/image` | yes | Serve a stamp photo to its owner only (the original keeps EXIF GPS) |
| `POST` | `/passport/share-link` | yes | Explicitly create or reuse an unguessable public passport link |
| `DELETE` | `/passport/share-link` | yes | Revoke passport share link |
| `GET` | `/passport/share/{share_token}` | no | View a passport only through an explicitly issued capability link |

</details>

<details>
<summary><b>Hometown</b> (3)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `PUT` | `/hometown` | yes | Set or change the hometown |
| `POST` | `/hometown/verify/photo` | yes | Prove the hometown with a photo whose GPS location is near it |
| `POST` | `/hometown/verify/selfie` | yes | Prove the hometown with a fresh selfie and the device's current location |

</details>

<details>
<summary><b>Health</b> (4)</summary>

| Method | Path | Sign-in | What it does |
|---|---|---|---|
| `GET` | `/` | no | API name and version |
| `GET` | `/health/live` | no | Report whether the API process can serve requests |
| `GET` | `/health/ready` | no | Report whether the API and everything it needs (database, AI, storage) work |
| `GET` | `/health` | no | Report whether the API and everything it needs (database, AI, storage) work |

</details>

## Repository map

```text
frontend/    Next.js app, installable web app, and the Capacitor android/ and ios/ projects
backend/     FastAPI REST/WebSocket API, MongoDB models, tests
ai-model/    AI itinerary and chat service (separate container locally, in-process in production)
docs/media/  README recordings
docker-compose.yml        Local stack: web, API, AI service, MongoDB
.github/workflows/ci.yml  Lint, tests and builds for web, API, AI and Android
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

Pushing to `master` deploys the web app (Vercel) and, when `backend/`, `ai-model/` or `render.yaml` change, the API (Render). Setup from scratch, environment variables, the smoke test and how to rebuild the Android APK are in [DEPLOYMENT.md](DEPLOYMENT.md).

## More docs

- [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md): local setup and staging checks
- [DEPLOYMENT.md](DEPLOYMENT.md): hosting, environment variables and phone app builds
- [PRODUCT_DECISIONS.md](PRODUCT_DECISIONS.md): product decisions and the route map
- [PRODUCT_READINESS_PLAN.md](PRODUCT_READINESS_PLAN.md): launch phases and release gates
