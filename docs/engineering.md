# Engineering notes

The decisions that shaped WandrAI, and why.

## Plans are checked, not trusted

- **The group's answers are rules, not hints.** `services/plan_rules.py` turns
  questionnaire answers into checks: dietary needs, places to avoid, things that must be
  included, and pace. A draft that breaks one gets a second, corrected pass when the first left
  enough of the 170-second generation budget for it.
- **Places are checked against OpenStreetMap.** `services/place_verification.py` asks
  Overpass about every restaurant and sight. A place is flagged when OSM says it has closed
  for good, or when its opening hours say it is shut on the day or at the time the plan puts
  it. A place OSM doesn't know is kept: coverage is patchy, and a missing entry isn't
  evidence of closure.
- **The check has a time budget.** Verification gives up after 35 seconds and keeps the
  plan, so a slow mirror never blocks a trip.
- **Plans are versioned, with a daily cap.** Each regeneration is a new version, and a trip
  and an owner can each make only a few a day, which keeps AI spend bounded.

## One backend process on a free plan

The AI planner (`ai-model/`) is its own FastAPI app, and it runs as a separate container
locally. In production `services/ai_inprocess.py` mounts it inside the API process. On
Render's free plan a second service would sleep separately and add a cold start to every
first plan of the day. A Cloudflare Worker (`keepalive/`) pings the API from 9 AM to 9 PM in
India, so the one instance stays awake through the day within the free hours.

## Sign-in and sessions

- The web app uses HttpOnly cookies, so scripts on the page never see a token.
- Every access token names a session stored in MongoDB. Settings lists signed-in devices,
  and signing one out ends it on the next request.
- Google sign-in goes through the shared auth service at `auth.dhiranreddy.cyou`. It hands
  back a one-time code, and the browser only accepts it if it started that sign-in in the
  last ten minutes.
- Sign-in, password reset, AI and lookup routes are rate limited.

## Privacy

- Passport photos are copied with their location and camera details stripped
  (`services/image_privacy.py`). Only the verified place and date are kept.
- Hometown verification keeps only the result, never the photo or the location.
- Share, invite and passport links are capability tokens. Page-view analytics replace
  them with `[token]` before anything leaves the browser, and the shared pages carry
  `noindex`.
- Analytics set no cookies. Errors go to Sentry.
- Deleting an account removes the user's trips, files and stamps (`services/account_deletion.py`).

## Money

Expenses are stored in the currency they were paid in and converted for summaries. Splits
must add up to the total to the cent, and every payer and split must be a member of the
trip. Settlement pairs whoever owes with whoever is owed into a short list of transfers, and each transfer
can be marked done or undone.

## Phones without app stores

The Android app is a Capacitor shell that loads the live site. iPhone users install the
same site from Safari. A shipped web fix reaches both at once, and the only thing to
rebuild is the APK, when native code changes. The site works as an installed web app:
manifest, icons, a service worker that keeps opened pages readable offline, and an
install button on `/get-app`.

## Reliability

- `/health/live` checks the process; `/health/ready` checks MongoDB, the AI planner and
  storage. A Sentry uptime check calls it every five minutes and emails after about 15
  minutes of failures.
- A full MongoDB dump goes to Backblaze B2 every week.
- CI runs lint, type checks, 221 pytest and 66 Jest tests, and an Android build.

## Tests

```sh
backend/venv/bin/python -m pytest backend/tests -q        # 221 tests
cd frontend && npx jest && npx eslint app components lib --quiet && npx tsc --noEmit
```
