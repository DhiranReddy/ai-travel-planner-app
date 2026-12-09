# WandrAI Web and Mobile Clients

Next.js App Router, React, TypeScript, Tailwind, and TanStack Query power the web application. The same web experience is hosted in Capacitor Android and iOS shells; current native configuration uses a remote hosted web URL (`CAPACITOR_SERVER_URL`).

## Local web development

Requirements: Node.js 22 and npm. Configure `NEXT_PUBLIC_API_URL` in `.env.local` (local default: `http://localhost:8000`), then:

```sh
npm ci
npm run dev
```

Open <http://localhost:3001>. The API must be running at the configured URL.

## Quality checks

```sh
npm run lint
npm run type-check
npm test -- --runInBand
npm run build
```

`NEXT_PUBLIC_API_URL` is embedded during the production build; rebuild after changing it. Use the root [environment guide](../ENVIRONMENT_SETUP.md) for the full stack and staging checks.

## Routes and native clients

Canonical paths are `/`, `/login`, `/register`, `/dashboard`, `/trips`, `/trips/new`, `/trips/[id]`, `/explore`, `/saved`, `/passport`, and `/settings`; trip-specific screens live under `/trips/[id]`. Premium legacy paths redirect to the canonical pages.

Capacitor commands: `npm run mobile:sync`, `npm run mobile:android`, `npm run mobile:ios`, and `npm run mobile:doctor`. Set `CAPACITOR_SERVER_URL` to the HTTPS web origin for device/staging builds. Native sync/build does not sign an app-store release. Check `.github/workflows/ci.yml` for Android debug and unsigned iOS simulator build jobs.

## Current limits

The service worker caches the app shell/static files, not authenticated API data; v1 does not promise offline trip editing. Complete responsive/device QA, screen-reader checks, deep-link verification, and signed release configuration are still launch tasks.
