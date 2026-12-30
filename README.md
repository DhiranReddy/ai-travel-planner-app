<p align="center">
  <img src="docs/media/wandrai-mark.svg" width="72" alt="WandrAI logo">
</p>

<h1 align="center">WandrAI</h1>

<p align="center">
  <b>Group trip planning where the AI plan is checked against what everyone asked for and what is actually open.</b>
</p>

<p align="center">
  <a href="https://wandrai.dhiranreddy.cyou"><b>Live app</b></a> ·
  <a href="https://wandrai.dhiranreddy.cyou/get-app"><b>Get the phone app</b></a> ·
  <a href="docs/architecture.md">Architecture</a> ·
  <a href="docs/engineering.md">Engineering</a> ·
  <a href="DEPLOYMENT.md">Deployment</a> ·
  <a href="docs/development.md">Development and API</a>
</p>

<p align="center">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js_16-000?logo=nextdotjs&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React_19-149ECA?logo=react&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white">
  <img alt="Python" src="https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white">
  <img alt="MongoDB" src="https://img.shields.io/badge/MongoDB_Atlas-47A248?logo=mongodb&logoColor=white">
  <img alt="Capacitor" src="https://img.shields.io/badge/Capacitor_8-119EFF?logo=capacitor&logoColor=white">
  <img alt="Tests" src="https://img.shields.io/badge/tests-287-0f5246">
  <img alt="Render" src="https://img.shields.io/badge/API-Render-46E3B7?logo=render&logoColor=white">
  <img alt="Vercel" src="https://img.shields.io/badge/Web-Vercel-000?logo=vercel&logoColor=white">
</p>

<p align="center">
  <a href="https://wandrai.dhiranreddy.cyou"><img src="docs/media/landing.gif" width="900" alt="The WandrAI landing page"></a>
  <br><sub>The live site at wandrai.dhiranreddy.cyou. The phone recordings below use a local copy with demo data.</sub>
</p>

---

## What WandrAI is

Planning a trip with friends or family usually means a group chat, a spreadsheet and
someone doing all the research. WandrAI asks each person a few questions, then writes a
day-by-day plan around everyone's answers. Before the plan is saved it is **checked**:
dietary needs, places to avoid and must-sees are treated as rules, and every restaurant
and sight is looked up on OpenStreetMap so places that are shut that day are left out.
The same trip then holds the votes, the shared costs, the packing list and the photos.

It ships as a **web app**, an **Android app** and an **iPhone home-screen app**, backed by a
**REST API** with 158 endpoints. All of it is live in production.

> Designed, built, tested and deployed end to end by **Dhiran Reddy**.
> This repository is the full source: web app, API, AI planner, phone shells, tests and CI.

---

## Product tour

### Start a trip in three steps

<table><tr>
<td width="300"><img src="docs/media/newtrip.gif" width="300" alt="The three-step new trip flow"></td>
<td>Where you're going, when, and a few optional details: a budget and anything the plan
should know. Your hometown fills in the starting point, and an Indian hometown sets the
currency to rupees. Each member then answers a short questionnaire about stays, pace,
food and what they want to do.</td>
</tr></table>

### A day-by-day plan, checked before you see it

<table><tr>
<td width="300"><img src="docs/media/plan.gif" width="300" alt="Home, a trip overview and its itinerary"></td>
<td>Every day has timed stops, meals and a cost estimate, and every stop opens on the map.
The draft is checked against the group's answers and against OpenStreetMap opening
hours, and a corrected second pass runs when something fails. Each regeneration is a new
version, so the previous plan is never lost.</td>
</tr></table>

### Ask about your trip

<table><tr>
<td width="300"><img src="docs/media/ask.gif" width="300" alt="The trip assistant answering a question"></td>
<td>The assistant knows the trip's plan, dates and budget. Ask which day suits the beach,
what to book ahead or how to cut costs, and it answers from the actual itinerary.</td>
</tr></table>

### Decide together

<table><tr>
<td width="300"><img src="docs/media/vote.gif" width="300" alt="Creating a poll and voting"></td>
<td>Polls for destinations, activities or dates. Members vote, and the owner can pick the
winner or let the votes decide.</td>
</tr></table>

### Split costs and settle up

<table><tr>
<td width="300"><img src="docs/media/money.gif" width="300" alt="Expenses, budget and who owes whom"></td>
<td>Log what each person paid, in any currency. WandrAI tracks the budget, converts
totals, and turns the balances into a short list of transfers. Each one can be marked
settled or undone.</td>
</tr></table>

### Pack from the plan

<table><tr>
<td width="300"><img src="docs/media/packing.gif" width="300" alt="Generating and ticking off a packing list"></td>
<td>A packing list built from the destination, dates and activities, grouped by category,
that everyone can tick off.</td>
</tr></table>

### Share it, or publish it

<table><tr>
<td width="300"><img src="docs/media/explore.gif" width="300" alt="Explore feed and a published itinerary"></td>
<td>Send a read-only link, with an optional password, to people without an account. It
shows a preview card in chats. Or publish the plan to Explore, where others can save it
or copy it into their own trips.</td>
</tr></table>

### More

- **Passport:** photos taken on the trip become location-verified stamps. The photo's
  location and camera details are stripped before it is stored.
- **Files and photos** for each trip, and **calendar export** to iCal and Google Calendar.
- **Signed-in devices** in Settings, and in-app account deletion.

---

## Plans that are checked, not trusted

The rule everywhere: **the model writes, the code checks, and a draft that fails is
corrected before it is saved whenever there is time to.**

- **The group's answers are rules.** Diet, pace, places to avoid and must-sees become
  checks the draft must pass (`backend/services/plan_rules.py`).
- **Closed places are left out.** Restaurants and sights are checked against OpenStreetMap
  opening hours and closure tags for the day and time they are planned
  (`backend/services/place_verification.py`). A place OSM doesn't know about is kept,
  because a missing entry isn't proof it has closed.
- **The AI has a budget.** Generation has a 170-second limit, verification 35 seconds,
  and each trip and each owner have a daily cap on new versions.
- **No plan without answers.** A plan can't be generated until the person asking has
  answered the trip questionnaire.

---

## Get the app

| Platform | Install | Notes |
| --- | --- | --- |
| **Android** 7+ | [Download the APK](https://wandrai.dhiranreddy.cyou/downloads/wandrai.apk) | Not on Google Play yet. If Android asks, allow your browser to install apps. |
| **iPhone** | Open [the site](https://wandrai.dhiranreddy.cyou) in Safari, tap Share, then **Add to Home Screen** | Opens full screen like any other app. |
| **Web** | [wandrai.dhiranreddy.cyou](https://wandrai.dhiranreddy.cyou) | Chrome and Edge can also install it as an app. |

The Android app is a Capacitor shell around the live site, so web releases reach it
without an update.

---

## How it works

```mermaid
flowchart LR
  P[Android shell / iPhone web app] --> W[Web app<br/>Next.js · Vercel]
  W --> API[FastAPI API<br/>Render]
  API <--> DB[(MongoDB Atlas)]
  API --> AI[AI planner<br/>in-process]
  AI --> LLM[[NVIDIA-hosted LLM]]
  API --> OSM[[OpenStreetMap<br/>hours · places · routes]]
  API --> B2[(Backblaze B2<br/>files · weekly backups)]
```

More detail, including the plan-generation sequence, is in [Architecture](docs/architecture.md).

## Tech stack

| Layer | Technology |
| --- | --- |
| **Web** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, TanStack Query; installable web app with offline pages |
| **API** | Python 3.11, FastAPI, Pydantic, Beanie/Motor |
| **AI** | Separate FastAPI planner (`ai-model/`), mounted in the API process in production; NVIDIA-hosted LLM |
| **Data** | MongoDB Atlas; Backblaze B2 for files and weekly database backups |
| **Places** | OpenStreetMap (Overpass for places and opening hours, Nominatim for geocoding, OSRM for routes); OpenWeather |
| **Phones** | Capacitor 8 (Android APK); home-screen web app on iPhone |
| **Auth** | HttpOnly cookie sessions checked on every request, device sign-out, Google sign-in through a shared auth service |
| **Email** | Resend |
| **Ops** | Render (API), Vercel (web), Sentry errors and uptime, Vercel Web Analytics (no cookies), Cloudflare Worker keep-alive |
| **Quality** | 221 pytest and 66 Jest tests, ESLint, TypeScript checks and an Android build in CI |

## By the numbers

| | |
| --- | --- |
| API endpoints | **158** ([full list](docs/development.md#api)) |
| Application code | **~43k lines** (Python, TypeScript) |
| Tests | **287** (221 pytest, 66 Jest) |
| Deployed on | Render (API) · Vercel (web) · MongoDB Atlas · Backblaze B2 |

---

## Read more

- [**Architecture**](docs/architecture.md): how the pieces fit together, and the plan-generation flow
- [**Engineering**](docs/engineering.md): plan checks, sessions, privacy, money and reliability decisions
- [**Deployment**](DEPLOYMENT.md): production setup, environment variables and phone builds
- [**Development and API**](docs/development.md): running WandrAI locally, tests and every endpoint
- [**Product decisions**](PRODUCT_DECISIONS.md): what was decided and the route map

<p align="center"><sub>© Dhiran Reddy. All rights reserved. Shared for portfolio review.</sub></p>
