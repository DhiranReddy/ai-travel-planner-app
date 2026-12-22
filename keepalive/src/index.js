/**
 * Pings each Render service listed in TARGETS so it doesn't spin down. Runs on the cron in wrangler.toml.
 * /health/live answers without touching the database or the AI provider, so a ping costs
 * nothing beyond keeping the instance awake.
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

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      pingAll(env.TARGETS).then((results) => {
        for (const r of results) console.log(JSON.stringify(r));
      }),
    );
  },

  // Nothing to see over HTTP: the worker only runs on its schedule.
  async fetch() {
    return new Response('Not found', { status: 404 });
  },
};
