/**
 * Pings Render services so they don't spin down. Runs on the crons in wrangler.toml.
 * The endpoints answer without calling an AI provider (sdlc's /health runs one `SELECT 1`), so a
 * ping costs nothing beyond keeping the instance awake.
 */
export async function pingAll(targets, fetchImpl = fetch) {
  const urls = targets.split(',').map((url) => url.trim()).filter(Boolean);
  return Promise.all(
    urls.map(async (url) => {
      const started = Date.now();
      try {
        // A sleeping instance takes about a minute to start; the next ping will find it awake.
        const res = await fetchImpl(url, {
          headers: { 'user-agent': 'wandrai-keepalive' },
          signal: AbortSignal.timeout(90_000),
        });
        return { url, status: res.status, ms: Date.now() - started };
      } catch (error) {
        return { url, status: 0, ms: Date.now() - started, error: String(error) };
      }
    }),
  );
}

// The night-time cron in wrangler.toml: only the services meant to stay awake around the clock.
export const NIGHT_CRON = '*/10 21 * * *';

/** The URLs to ping for a cron run: ALWAYS_TARGETS every time, TARGETS outside the night hour. */
export function targetsFor(cron, env) {
  const always = env.ALWAYS_TARGETS ?? '';
  return cron === NIGHT_CRON ? always : [env.TARGETS ?? '', always].join(',');
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      pingAll(targetsFor(event.cron, env)).then((results) => {
        for (const r of results) console.log(JSON.stringify(r));
      }),
    );
  },

  // Nothing to see over HTTP: the worker only runs on its schedule.
  async fetch() {
    return new Response('Not found', { status: 404 });
  },
};
