import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NIGHT_CRON, pingAll, targetsFor } from './index.js';

const env = { TARGETS: 'https://wandrai.example/health/live', ALWAYS_TARGETS: 'https://sdlc.example/health' };

test('daytime runs ping both the nightly-paused and the always-on services', () => {
  assert.deepEqual(targetsFor('*/10 0-20,22-23 * * *', env).split(','), [env.TARGETS, env.ALWAYS_TARGETS]);
});

test('the night-hour run pings only the always-on services', () => {
  assert.equal(targetsFor(NIGHT_CRON, env), env.ALWAYS_TARGETS);
});

test('the night cron constant matches wrangler.toml', () => {
  const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
  assert.ok(toml.includes(`"${NIGHT_CRON}"`));
});

test('pingAll skips blanks and reports failures without throwing', async () => {
  const seen = [];
  const fake = async (url) => {
    seen.push(url);
    if (url.includes('down')) throw new Error('timeout');
    return { status: 200 };
  };
  const results = await pingAll(' https://up.example/h ,, https://down.example/h ', fake);
  assert.deepEqual(seen, ['https://up.example/h', 'https://down.example/h']);
  assert.equal(results[0].status, 200);
  assert.equal(results[1].status, 0);
});
