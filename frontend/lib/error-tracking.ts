// Browser error reporting to Sentry. Off unless NEXT_PUBLIC_SENTRY_DSN is set; the SDK is only
// downloaded when it is, so an unconfigured build ships nothing extra.
type Sentry = typeof import('@sentry/browser');

const DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;
let sentry: Promise<Sentry | null> | null = null;

const SECRET_PARAMS = /([?&](?:token|code|password|key)=)[^&#]*/gi;

function stripSecrets(url?: string) {
  return url ? url.replace(SECRET_PARAMS, '$1[removed]') : url;
}

export function initErrorTracking(): Promise<Sentry | null> {
  if (!DSN || typeof window === 'undefined') return Promise.resolve(null);
  sentry ??= import('@sentry/browser')
    .then((S) => {
      S.init({
        dsn: DSN,
        environment: process.env.NODE_ENV,
        sendDefaultPii: false,
        // Errors only; no performance traces or session replays.
        tracesSampleRate: 0,
        beforeSend(event) {
          if (event.request) {
            event.request.url = stripSecrets(event.request.url);
            delete event.request.cookies;
            delete event.request.headers;
            delete event.request.query_string;
          }
          return event;
        },
        beforeBreadcrumb(crumb) {
          if (crumb.data?.url) crumb.data.url = stripSecrets(String(crumb.data.url));
          return crumb;
        },
      });
      return S;
    })
    .catch(() => null);
  return sentry;
}

/** True for failures worth a report: code errors and server errors, not "not found" or "signed out". */
export function isReportable(error: unknown): error is Error {
  if (!(error instanceof Error)) return false;
  const status = (error as { response?: { status?: number } }).response?.status;
  if (status !== undefined) return status >= 500;
  // A request that never got an answer (offline, cold start) is the network, not a bug.
  return (error as { code?: string }).code !== 'ERR_NETWORK' && error.name !== 'CanceledError';
}

export function reportError(data: unknown, where?: string) {
  // The window error/rejection handlers pass { error } / { reason }; report the Error inside.
  const wrapped = data as { error?: unknown; reason?: unknown } | null;
  const error = data instanceof Error ? data : (wrapped?.error ?? wrapped?.reason);
  if (!DSN || !isReportable(error)) return;
  void initErrorTracking().then((S) => S?.captureException(error, where ? { tags: { where } } : undefined));
}
