# Product Decisions — WandrAI MVP (Draft)

**State: proposed defaults; owner approval is pending.** These defaults make implementation and staging concrete. They are not legal advice or an assertion that the product owner has approved them.

| Decision | Proposed MVP default | Approval |
|---|---|---|
| Canonical product name | **WandrAI** for the user-facing product. “Surfr” is a legacy/internal name and should not appear in user-facing screens or current docs. | Pending product owner |
| Target user | Adults organizing leisure trips with friends, family, or a small group. | Pending product owner |
| Minimum age | 18+ for the initial pilot, subject to legal review of launch markets and applicable consent requirements. Do not enable broad public access until reviewed. | Pending product + legal review |
| Initial access | Invite-only pilot; public registration may be enabled after release gates pass. | Pending product owner |
| MVP capabilities | Accounts, trip creation, participant invitations/preferences, AI-assisted draft itinerary, user editing, private collaboration, maps/weather when provider-backed, and basic expense tracking. | Pending product owner |
| Booking and payments | No booking, payment collection, or transfer of funds in MVP. Travel prices are estimates only; expense tracking is a user-managed ledger. | Pending product owner |
| Destinations and currency | International destination entry; English UI initially. USD is the initial display/default currency, with other currencies only where conversion data is available and labeled with its update time. | Pending product owner |
| Time and dates | Store timestamps in UTC where applicable; present trip dates in the trip destination's local time zone when known. Treat date-only itinerary entries as local calendar dates. | Pending engineering/product confirmation |
| Trip privacy | Private by default. Invited collaborators can access only the trip they joined. Public Explore publication is a separate, explicit action with a preview and revoke/unpublish path. | Pending product owner; required P0 |
| Analytics | Collect operational telemetry needed for reliability. Product analytics should be disclosed, minimized, and configurable to meet launch-market privacy requirements. Do not send trip descriptions, exact locations, private messages, or questionnaire answers as analytics properties. | Pending product + privacy review |
| AI data use | Send only trip details needed to perform the requested feature to the configured model provider. Disclose provider processing and retention; provide a way to delete stored chat/trip data. Never claim venue verification without provider evidence. | Pending product + privacy review |
| Offline behavior | Cache app shell/static assets only for v1. Do not promise offline trip editing or cache authenticated API responses in the service worker. | Proposed default |
| Native delivery | Capacitor iOS and Android shells load the canonical HTTPS web app for the pilot. Native release acceptance requires supported-device testing and robust offline/error handling. | Pending product owner |

## Canonical brand and route map

The current application metadata, public landing page, Capacitor app name, and most new dashboard UI use WandrAI. Adopt that as the single user-facing name. Update API titles, README files, app icons/labels, email sender text, generated platform configuration, and old “Surfr” log messages where user-visible. Preserve historical identifiers and database fields unless a migration is specifically required.

| Route | Canonical purpose |
|---|---|
| `/` | Public landing page |
| `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` | Account flows |
| `/dashboard` | Signed-in trip workspace (canonical dashboard) |
| `/trips` | Trip list |
| `/trips/new` | Create a trip |
| `/trips/[id]` | Trip overview |
| `/trips/[id]/itinerary` | Primary itinerary view/editor |
| `/trips/[id]/planning-tools?tool=…` | Consolidated trip planning tools |
| `/trips/[id]/expenses`, `/participants`, `/questionnaires`, `/photos`, `/files`, `/timeline`, `/analytics`, `/voting`, `/edit` | Trip-scoped capabilities; each must verify access to the parent trip |
| `/explore`, `/explore/[id]` | Explicitly public/published itinerary discovery |
| `/shared/[token]` | Unlisted, revocable trip link; anyone with the capability URL can view, with optional password verification |
| `/saved`, `/passport`, `/settings` | Personal library and account settings |
| `/invitations/[token]` | Invitation acceptance |

`/dashboard-premium` and `/login-premium` were removed in December 2026 and now return 404. `/trips/[id]/itinerary-enhanced` redirects to `/trips/[id]/itinerary`, and `/trips/[id]/review` (a former mock checkout with fake prices and payment confirmation) redirects to `/trips/[id]`; preserve those redirects until old links have expired. `/itineraries` and `/participants` are currently global pages; decide whether to keep as cross-trip indexes or redirect them after checking usage. Do not create new duplicate “premium” paths.

## Required approvals before public launch

1. Approve or edit the audience, MVP scope, launch markets/age policy, currency, public-sharing default, telemetry, AI-provider disclosure, and native delivery model above.
2. Have qualified counsel review the age rule, privacy policy, data deletion/export, AI-provider disclosure, cookies/analytics, public user content, and launch-market requirements.
3. Record the final decisions here with decision owner and date; then update `PRODUCT_READINESS_PLAN.md` and ship gates to match.
