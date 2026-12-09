# WandrAI Product Readiness Plan

**Audit snapshot:** 25 October 2026  
**Purpose:** Turn the current codebase into a dependable, supportable travel-planning product for web, Android, and iOS.  
**Status:** Planning document based on a repository-wide code/configuration sweep. It is not a claim that the listed work has already been completed.

## Executive summary

WandrAI already has substantial product surface area: trip planning, participant questionnaires, AI itineraries and chat, itinerary editing, maps, weather, collaboration, expenses, files/photos, sharing, Explore, passport, PWA support, and Capacitor Android/iOS projects. The repository contains 35 Next.js page routes, 23 FastAPI router modules, 19 backend model modules, and a separate AI service.

The main release risk is **trust and completeness across the full journey**, rather than a lack of features. The app currently has mock travel estimates and fallback map data; AI-generated venue names are not guaranteed to be real; the native apps load the hosted web product; and deployment has no production TLS/reverse proxy, managed database authentication, or operational runbook defined in the repository. The UI also has legacy and duplicate routes, and frontend lint reports warnings.

The recommendation is to launch a **focused, invite-only MVP** first, with planning, collaboration, grounded itinerary generation, and trip expenses. Treat every secondary feature as hidden or clearly labeled until its full flow has passed end-to-end QA. Do not advertise real-time booking or verified venue information until those integrations and validation exist.

## What was reviewed

- Frontend routes, shared layout/providers, API clients, image loading, PWA/service worker, Capacitor configuration, Android and iOS project structure.
- FastAPI routers, services, models, auth dependencies, database lifecycle, config, health endpoints, Dockerfiles, and environment examples.
- AI service endpoints, provider client, itinerary generation/parsing, recommendation engine, fallback behavior, Dockerfile, and environment example.
- Docker Compose, GitHub Actions, package/dependency manifests, tests, and project READMEs.

The local `.env` files were not read. This was a code/configuration review, not a production security assessment, user-journey test, app-store review, or live-provider integration test.

## Current product and architecture map

| Area | Current implementation | Readiness note |
|---|---|---|
| Web frontend | Next.js App Router, React, TypeScript, Tailwind, React Query | Production build and TypeScript check passed in the latest frontend pass. Last complete ESLint report showed 26 warnings and zero errors. Browser preview was blocked by local port binding restrictions, so visual runtime QA is still required. |
| Backend | FastAPI with MongoDB/Motor/Beanie, 23 router modules | Broad feature API exists. Access-control consistency, schema/API contracts, database operations, and route-level integration need a deliberate launch audit. |
| AI | Separate FastAPI service calling Hugging Face Inference | Service-token gate exists, but provider availability, output truthfulness, structured validation, cost/rate control, and latency need production treatment. CI installs and import-checks this service but does not run an AI behavior evaluation. |
| Web installability | Web manifest and service worker | Useful app-shell support exists; offline behavior is limited and must not imply that authenticated trip data is available offline. |
| Android/iOS | Capacitor projects and secure native token storage integration | Native projects exist. `CAPACITOR_SERVER_URL` points the shell at the hosted web app, so native apps depend on that origin and network availability. CI builds Android debug and an unsigned iOS simulator target; store-ready signing/distribution is separate work. |
| Deployment | Docker Compose for MongoDB, AI service, backend, and frontend | Good local orchestration baseline. Production still needs managed secrets, HTTPS ingress, production database configuration, backups, monitoring, rollout/rollback, and verified public origins. |

## Release blockers and product risks

### P0 — Must resolve before inviting real users

1. **Publishing and sharing must require explicit consent.** The code paths are now separated: creating an unlisted token link does not publish to Explore; revoking the link leaves a separate Explore publication intact; password-protected links store password hashes and hide passwords from responses; and `/shared/[token]` checks link permissions before returning itinerary details. The Explore visibility control confirms publication and describes which details become public. Remaining: browser/device QA, password-attempt rate limits, link expiry, moderation/takedown, and staging checks for legacy published records.
2. **Do a route-by-route authorization audit.** Verify owner, collaborator, participant, invitee, and public-link access separately for every trip-scoped endpoint. In particular check read, update, delete, export, file download, questionnaire response, analytics, and collaboration/WebSocket paths. Add negative tests proving one user cannot access another user's trip or files by changing an ID.
3. **No unmarked synthetic travel data.** `backend/services/external_api_service.py`, `backend/services/map_builder_service.py`, and `backend/routers/external.py` contain mock/fallback results; flight, hotel, and car estimates are explicitly mock implementations. Production must either integrate a licensed/live provider or label the feature as a rough estimate/mock and never present synthetic locations, routes, availability, or prices as live facts.
4. **Ground and label AI recommendations.** Prompts that request real venues do not establish that generated venues exist. Validate venues against a live Places/geocoding provider or verified source; return source, checked-at time, and confidence; distinguish generated suggestions from confirmed facts; make the UI's uncertainty clear. Reject malformed or incomplete plans instead of silently turning them into plausible-looking fabricated data.
5. **Production deployment and secrets.** Define production DNS and HTTPS ingress, exact CORS/origin values, secret-manager ownership and rotation, MongoDB authentication/network policy, persistent object storage, backup/restore, and safe deployment/rollback. Remove development-only service-token defaults from production paths and fail closed when required production configuration is absent.
6. **Complete critical user journeys on real clients.** Test registration/login/refresh/logout, create trip, invite/join, submit preferences, generate/edit/share itinerary, add/view/delete expense, upload/download trip file, and account deletion or documented support process on desktop web, mobile web, Android, and iOS.

### P1 — Required for a stable public launch

- Provide an operational owner for support, incident response, privacy requests, AI/provider outages, and billing questions (if monetization is enabled).
- Add service-level observability: structured correlated request IDs across frontend/backend/AI; redacted error reporting; latency/error dashboards; provider failure and rate-limit alerts; uptime checks.
- Move long-running generation out of a synchronous request path or establish safe limits, cancellation, retries, and progress reporting. The backend's AI timeout is currently configured as a long HTTP request; provider latency and anonymous Hugging Face quotas are not a reliable product contract.
- Add pagination and bounded responses to growing collections; verify indexes for user, trip, dates, invitation token, cache expiry, and common analytics filters.
- Establish retention/deletion rules for trip data, chat memory, files, cached provider data, and logs. Keep secrets, tokens, full prompts with personal data, and uploaded content out of logs.
- Add accessible and localized form validation, keyboard/screen-reader flows, reduced-motion behavior, contrast checks, and consistent loading/empty/error states.
- Consolidate the design system and route structure. The app has 35 pages, including premium/legacy duplicate dashboard and login pages; decide the canonical product paths and remove/redirect or feature-flag duplicates.
- Make mobile navigation and every core screen usable at small phone widths, with safe-area insets, touch-sized controls, keyboard handling, and no horizontal overflow.

### P2 — After the MVP is reliable

- Real booking/search partnerships, price alerts, payments/subscriptions, richer offline edits/sync, push notifications, broader localization, richer Explore moderation, and advanced itinerary personalization.
- Fine-grained AI preference memory and evaluation-driven personalization after privacy controls and deletion semantics are in place.
- Replace manual/manual-like fallback data with curated, licensed destination data and/or provider integrations with clear attribution.

## Recommended MVP boundary

### Ship in the first public product

1. Account creation, email verification, login/session renewal, password reset, and logout.
2. Create/update a trip with destination and dates; invite participants; collect preferences.
3. Generate a grounded itinerary, inspect sources and confidence, make manual edits, and save versions.
4. Share privately with invited collaborators; public publishing is a separate explicit consent flow.
5. Basic trip expenses with clear currency handling and group totals.
6. Maps and weather only when provider-backed; show a clear unavailable state when a provider is not configured.
7. Responsive web app with Android/iOS shells using the same deployed product, with deep links and secure session handling verified.

### Gate or label until ready

- Flight/hotel/car prices and any booking-like affordance: currently mock estimates; label prominently or hide.
- Explore/public trip publishing: private by default, explicit publishing, reporting/moderation, takedown, and privacy review required.
- Advanced expense settlement, transfers, and financial-looking totals: correctness tests for rounding, currencies, duplicates, and concurrent updates.
- Passport, image discovery, packing AI, and advanced tools: retain only if they have complete empty/loading/error states and are supported operationally; otherwise feature-flag them for the MVP.
- Offline mode: communicate exactly what is cached and what cannot be edited offline; never cache private API responses in the shared service-worker cache.

## Execution plan

This is an ordered plan, not a promise that the full product can be made launch-ready in three days. A focused MVP can be release-candidate ready in three days only if deployment credentials, a production-like environment, provider keys, and a tester are available and no P0 security or data-integrity issue is found. Otherwise launch must wait for the relevant gate.

### Phase 0 — Product decisions and reproducible baseline

**Current progress (26 October 2026):** Proposed defaults and a route map are recorded in `PRODUCT_DECISIONS.md`; local/staging variables and health-check steps are in `ENVIRONMENT_SETUP.md`; the root and service READMEs describe the current stack; service display names and examples have been aligned with WandrAI. Unlisted link sharing is separate from Explore publication, password-protected links hash credentials, and the shared-trip page checks permissions before returning itinerary data. The authorization sweep fixed live-collaborator presence access, calendar-export access, questionnaire fail-open lookups and anonymous response writes, missing trip checks on itinerary routes, participant role escalation, file membership lookups, expense mutation/reference validation, passport trip access, private timeline access, and private trip duplication. Invitation acceptance now checks account email and binds existing participant records safely. Passport shares now use explicit revocable capability links; public responses omit precise coordinates and internal IDs. The map builder now checks real trip ownership/membership and reads the current itinerary model; group-voting, weather-cache, trip, invitation, and Explore queries use explicit Mongo filters. Packing and chatbot paths require accepted trip membership and chat memory is queried by both user and trip; analytics now excludes pending participants. External provider routes now share a 20 requests/minute quota per authenticated user, bound their inputs, and avoid returning provider exception text that could expose API keys. Google distance and place searches now surface provider failures instead of invented random results. Backend suite: 140 passed; selected backend critical-error lint: 0 findings; `git diff --check` passes; frontend type check, tests (41), production build (including `/passport/share/[shareToken]`), and quiet lint pass; the earlier complete ESLint report had 26 warnings. Compose validation and AI byte-compile pass. Product decisions remain drafts pending owner and (for legal/privacy) counsel review. Staging has not been provisioned or measured; provider credentials and target domains are not in the repository. A secure public respondent flow has not been implemented; the current dashboard submission flow now requires the trip owner. The broader route-by-route sweep, browser/device QA, and production integration checks remain outstanding.

**Work**

- Approve the proposed canonical brand/product naming and route map in `PRODUCT_DECISIONS.md`; update the decisions if the owner chooses differently.
- Decide target user, supported countries/currencies, exact MVP scope, public sharing policy, age/eligibility policy, analytics/consent policy, and whether this release handles payments.
- Provision a staging environment that mirrors production service topology. `ENVIRONMENT_SETUP.md` documents the variable ownership, health checks, and release record; record required secrets and external providers in the hosting platform, without committing their values.
- Capture baseline web vitals, route bundle sizes, API error/latency, AI generation success/latency, and install/build results.

**Done when**

- Product scope and privacy defaults are written down and approved.
- A clean checkout can install, lint, type-check, test, build, and start with documented environment configuration. Commands are recorded in `ENVIRONMENT_SETUP.md`; execute them in CI or on a clean checkout before marking this complete.
- Staging has working health checks for frontend, API, database, object storage, and AI-provider reachability. The backend readiness endpoint checks database, AI-process, and storage reachability; an explicit model-provider smoke request is still required.

### Phase 1 — Privacy, authorization, and data safety

**Work**

- Audit every trip-scoped API and WebSocket authorization path, including private share links and public Explore objects. Fixed and regression-tested collaborator presence, calendar export, questionnaire parent-trip handling and response writes, itinerary access, file trip membership, expense ownership, settlement ownership, expense participant/receipt references, passport stamp/share access, map-builder trip access, timeline access, trip duplication, and invitation account binding. Participant creation now rejects owner-role escalation. Still review remaining trip routers and add broader cross-user route tests before calling this complete. If invitees need to answer without an account, implement participant-bound expiring response tokens before reopening anonymous submission.
- Separate share-link creation from public publishing; add consent, expiry, and revocation controls, plus tests. Link creation, password handling, revocation behavior, and the public shared-trip endpoint are implemented and covered by focused tests. Explore publication has an explicit confirmation describing exposed fields. Remaining: a richer visibility preview, link expiry, brute-force rate limiting, moderation/takedown, legacy-public-record review, and browser/device QA.
- Review cookie/CSRF/bearer/native auth behavior, refresh rotation/revocation, allowed origins, deep links, logging, and account/session invalidation.
- Harden uploads: size and MIME/content validation, quotas, private-by-default access, malware scanning or a documented compensating control, signed short-lived download links, and object lifecycle policy.
- Configure production MongoDB users/TLS/network access; define backup frequency, retention, restore drill, and user-data deletion workflow.
- Rate-limit by authenticated user and IP across multiple instances; set request/body limits and AI per-user quotas.

**Done when**

- Cross-user access tests cover every data class and fail closed.
- No sensitive trip information is exposed by a guessed identifier, public cache, logs, or unintended public share.
- Restore and deletion procedures are demonstrated against staging data.

### Phase 2 — AI and travel-data quality

**Work**

- Introduce explicit versioned request/response schemas for itinerary, recommendation, packing, optimize, and chat output; validate date coverage, required fields, currency/amount shapes, and maximum sizes.
- Add provider timeouts, bounded concurrency, retry/backoff for transient failures, request IDs, per-user rate/cost limits, cancellation, and a clear fallback state. Avoid unbounded in-process work queues.
- Ground place names against a licensed or approved Places/geocoding data source; retain provider IDs/attribution and a verification timestamp.
- Calculate travel time/distance from a route provider when available; otherwise mark as estimates. Validate time ordering and opening-hour constraints where data exists.
- Mark synthetic outputs as synthetic. Disable mock responses in production unless the response and UI explicitly label them.
- Create a versioned AI evaluation set for representative destinations, dates, mobility needs, dietary constraints, children, budget, group preferences, and adversarial prompts. Score schema validity, place verification, preference adherence, safety, and hallucination rate.
- Review user-input prompt injection, private-data leakage between trips, unsafe recommendations, and what chat history is retained/deleted.

**Done when**

- Every generated venue is provider-confirmed or visibly unverified; no model-only claim is labeled “real-time” or “verified.”
- Invalid AI output is rejected or shown as an explicit failure, never silently presented as factual.
- Evaluation and failure thresholds are versioned and block releases; provider outage behavior is exercised.

### Phase 3 — Frontend productization and UX

**Work**

- Establish design tokens and shared components for the reference visual language (DM Sans, ink/lime/white/fog palette, cards, form controls, badges, dialogs, status, spacing, focus states). Remove one-off palette overrides as individual screens are migrated.
- Consolidate dashboard/auth variants; define navigation and route ownership; remove dead pages and duplicated UI.
- Design and validate the main path: first session → create trip → invite group → collect preferences → AI draft → review/edit → share/use trip.
- Add reliable skeleton, empty, error, retry, stale-data, permission-denied, and offline states to every core page.
- Make forms preserve user input on recoverable failure, validate client and server, prevent duplicate submits, and confirm destructive actions.
- Audit small-screen layouts, safe-area padding, sticky behavior, map controls, long text, tables/charts, keyboard avoidance, and dialogs on iOS/Android browsers.
- Replace direct remote image loading with a controlled image delivery strategy; set dimensions/sizes, lazy load below-the-fold imagery, and optimize formats/quality. Avoid remote map screenshots as a substitute for an interactive route.
- Resolve the existing ESLint warning backlog rather than suppressing it; add bundle and Web Vitals budgets.
- Add Playwright browser smoke tests for major breakpoints and axe/accessibility checks for core flows.

**Done when**

- Core journey passes on desktop, tablet, and narrow phone widths without overflow or dead ends.
- Keyboard-only and screen-reader checks pass for auth, trip setup, itinerary editing, and sharing.
- No broken images, unhandled client errors, or console errors occur in the smoke suite.
- Route-level JS, LCP, INP, CLS, and image transfer meet budgets agreed in Phase 0.

### Phase 4 — Backend/API reliability and data lifecycle

**Work**

- Document OpenAPI contracts; define consistent error envelope, pagination, filtering, sorting, validation, and API versioning policy.
- Use centralized permission checks and consistent not-found/forbidden semantics; remove broad exception handling that turns internal/provider details into client errors.
- Review Mongo indexes and query patterns for all list/report endpoints; paginate files, expenses, participants, notifications, and Explore feeds.
- Introduce explicit model/schema migrations or a reviewed deployment migration process. Avoid relying on an unreviewed live schema/index mutation during application startup.
- Make create/update/delete operations safe to retry where clients/network can replay requests; use idempotency keys for expensive generation and uploads when applicable.
- Move long AI generation to a job lifecycle with persisted state/progress if the UX requires long waits; make retries and duplicate requests safe.
- Add audit events for security-sensitive actions (sharing, publishing, invitations, account/session changes, file access) without recording secrets or sensitive prompt bodies.
- Centralize timestamp/time-zone policy and money calculations; test currency conversion, rounding, mixed-currency expenses, and date boundaries.

**Done when**

- OpenAPI is accurate and frontend clients consume typed schemas or contract tests.
- Load tests cover expected pilot concurrency and large trips; database queries remain bounded.
- Failed external service requests produce actionable, redacted errors and do not corrupt saved trip state.

### Phase 5 — Mobile and installable web

**Work**

- Choose the delivery model explicitly: PWA plus Capacitor remote web app is the current setup; decide whether that is acceptable for v1 or whether locally bundled web assets are required.
- Verify iOS Universal Links/Android App Links, OAuth/email links, logout, token refresh, secure storage, app resume, back behavior, file/photo access, camera permissions, keyboard, status bar, and offline/error fallback.
- Ensure native app config colors, app names, identifiers, icons, splash assets, permissions, and links match current brand and release environment (config colors now use the ink/fog palette; splash and icon image assets still need a brand review).
- Add signed Android release build, iOS archive/TestFlight build, store metadata/privacy labels, signing-key custody, versioning, crash reporting, and upgrade testing.
- Test PWA install/update behavior and service-worker cache versioning. Verify that private authenticated data and stale session pages are never served from shared caches.

**Done when**

- The same critical journeys pass on supported iOS and Android versions/devices and on mobile browsers.
- Store builds use production HTTPS origins, secure secrets/signing, approved permissions, and privacy declarations.
- Offline behavior and the limits of remote-hosted Capacitor clients are documented to users and support.

### Phase 6 — Production operations and launch controls

**Work**

- Add HTTPS ingress/reverse proxy, DNS, canonical frontend/API origins, restrictive CORS, request/body/time limits, and security headers at the edge.
- Provision managed MongoDB with authentication, TLS, least privilege, backups, restore alarms, and capacity monitoring; provision object storage/CDN with encryption and lifecycle rules.
- Store secrets in the hosting provider’s secret manager; rotate JWT, AI service, email, storage, maps, and model-provider credentials. Never rely on compose fallback secrets in production.
- Add structured logs, error tracking, dashboards, uptime alerts, deployment notifications, and a simple incident/rollback runbook.
- Add staging-to-production promotion, immutable image tags, SBOM/dependency scan, container scanning, and one-click rollback.
- Set pilot caps for signups, AI use, upload volume, and cost; define support response and incident ownership.

**Done when**

- A production-like deployment is created from a clean commit with no manual source edits.
- Health/readiness, alert delivery, rollback, backup, and restore have been exercised.
- A release checklist and named incident owner exist.

### Phase 7 — Closed pilot, release candidate, and public launch

**Work**

- Run a small invited pilot across target personas and devices. Record funnel completion, time-to-first-plan, generation success, edits, invite acceptance, and support issues.
- Triage every privacy, data-loss, incorrect-publication, payment, and account-access issue before polishing low-impact visual details.
- Re-run all release gates after each change; retain reproducible test evidence and release notes.

**Done when**

- No unresolved P0 or P1 defects remain; all accepted risks have an owner and mitigation.
- Pilot users complete the core journey without staff database edits or manual provider workarounds.
- Product, engineering, operations, and support explicitly approve the launch candidate.

## Release gates and measurable targets

Use these as proposed initial targets; confirm or adjust them during Phase 0.

| Gate | Proposed target |
|---|---|
| Build quality | Clean install, lint with zero errors, type check, frontend/backend tests, AI contract/evaluation suite, web production build, Android release build, and iOS simulator/archive build all pass in CI. |
| Authorization | 100% of trip-scoped API/WebSocket resources covered by positive and cross-user negative tests; no open high-severity security finding. |
| Privacy | Public sharing is opt-in; deletion and data export/support paths documented; logs contain no passwords, tokens, full payment data, or unredacted sensitive prompts. |
| AI quality | 100% of output passes schema/date validation; verified venue claims have source IDs/timestamps; unverified claims are labeled; release-blocking evaluation thresholds agreed before pilot. |
| Core flows | 100% of the six MVP journeys pass in automated web smoke coverage and manual iOS/Android device QA. |
| Reliability | Pilot target of at least 99.5% monthly API availability; alert on provider failure, elevated 5xx, auth failure spikes, database/storage readiness, and AI cost/rate anomalies. |
| Performance | Set route-specific budgets from measured staging data; target Core Web Vitals “good” for the key pages and measure on representative mobile hardware/networks. |
| Recovery | Successful staging backup restore and documented rollback before first public cohort. |

## First three work blocks

These are the best next increments to execute one by one:

1. **Launch boundary + P0 security:** approve MVP, make sharing private by default, verify authorization and session handling, remove production mock-data ambiguity, and validate required production secrets/config.
2. **AI truthfulness + core journey:** add structured validation and provider grounding/attribution, set failure and cost limits, then automate the trip creation → preferences → generated plan → edit → share path.
3. **Responsive UI + staging release:** consolidate duplicate routes, finish the agreed design system and mobile layouts, establish staging with monitoring/backups, then complete browser and native device QA.

## Repository-specific follow-up notes

- `backend/README.md`, `frontend/README.md`, and `ai-model/README.md` now describe the current MongoDB/Beanie, Next.js/Capacitor, and Hugging Face setup. Keep them aligned as the implementation changes.
- `ai-model/README.md` now states that generated venue names are unverified until grounded against a provider; implement that grounding in Phase 2.
- `docker-compose.yml` remains a local stack, not a complete production deployment definition. It uses local service env files and now requires an explicit service token instead of a development fallback. Production still needs managed secrets, HTTPS, and managed data services.
- `.github/workflows/ci.yml` has a frontend lint/typecheck/test/build lane and native build checks. The AI lane installs dependencies and import-checks the service; add behavior/contract tests. Ensure the test lane runs on a clean checkout and has no hidden state dependency.
- Frontend last lint snapshot: 26 warnings, zero errors. Warnings include effect-driven form/data state, missing dependencies, a React Hook Form compiler warning, and internal navigation via `window.location.href`. Resolve by fixing behavior; do not hide them by weakening lint rules.
- Native config colors (`frontend/capacitor.config.ts`, `frontend/mobile/*.html`, manifest, status bar) now use the ink/fog palette; regenerate platform config with `npm run mobile:sync`. `frontend/mobile/index.html` still tells the user to set a hosted URL, and splash/icon images need a brand review. Produce a reproducible release setup.
- `backend/database.py` retries MongoDB startup in the background. Decide whether production should fail startup or remain live-but-not-ready; ensure the orchestrator behavior and alerting match that decision.
- Keep share tokens out of collaborator responses, never return share passwords or password hashes, and preserve explicit confirmation when changing Explore visibility.
- AI fallbacks and external API mocks should be environment-gated, observable, and impossible to mistake for provider-confirmed results.
- The authenticated external maps, weather, image-search, and pricing endpoints now share a per-user limit and have request-size/value bounds. Production still needs a shared rate-limit store across replicas, provider-level quotas, and cost alerts. Flight, hotel, and car estimates are currently mock implementations and must remain labeled as estimates until real provider contracts are integrated.

## Suggested working tracker

For each task, record: **owner, priority, affected route/API, dependency, acceptance criteria, test evidence, rollout/rollback, and status**. Keep P0 tasks blocking release; avoid declaring the product launch-ready based on compilation alone.
