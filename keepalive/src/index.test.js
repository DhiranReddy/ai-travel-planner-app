import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LAST_DAY_CRON, pingAll, targetsFor } from './index.js';

const env = { TARGETS: 'https://shared.example/health', ALWAYS_TARGETS: 'https://alone.example/health' };
const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
const crons = [...toml.match(/^crons = \[([^\]]*)\]/m)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);

// Every number a cron field stands for: "3", "4-14", "*/10", "25-55/10", "0,10,15".
function values(field, min, max) {
  return field.split(',').flatMap((part) => {
    const [range, step = '1'] = part.split('/');
    const [from, to = from] = range === '*' ? [min, max] : range.split('-').map(Number);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((n) => (n - from) % step === 0);
  });
}

// The pings a service gets on a day of the month, as minutes after midnight in India (UTC+5:30).
function pings(url, day) {
  return crons
    .filter((cron) => targetsFor(cron, env).split(',').includes(url))
    .filter((cron) => values(cron.split(' ')[2], 1, 31).includes(day))
    .flatMap((cron) => {
      const [minutes, hours] = cron.split(' ');
      return values(hours, 0, 23).flatMap((h) => values(minutes, 0, 59).map((m) => h * 60 + m + 330));
    })
    .sort((a, b) => a - b);
}

const SLEEPS_AFTER = 15; // idle minutes before Render stops a free service

function assertAwakeNineToNine(times) {
  assert.ok(times[0] <= 9 * 60 - 2, 'woken before 9 AM');
  assert.ok(times.at(-1) + SLEEPS_AFTER >= 21 * 60, 'still awake at 9 PM');
  for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] < SLEEPS_AFTER, 'no gap long enough to sleep');
}

test('every service is awake 9 AM to 9 PM in India on days 1 to 30', () => {
  assertAwakeNineToNine(pings(env.TARGETS, 1));
  assertAwakeNineToNine(pings(env.TARGETS, 30));
  assertAwakeNineToNine(pings(env.ALWAYS_TARGETS, 30));
});

test('on the 31st only the services alone in their workspace are kept awake', () => {
  assertAwakeNineToNine(pings(env.ALWAYS_TARGETS, 31));
  assert.deepEqual(pings(env.TARGETS, 31), []);
});

test('two services sharing a workspace leave 20 of its 750 hours free', () => {
  const times = pings(env.TARGETS, 1);
  const hoursADay = (times.at(-1) + SLEEPS_AFTER - times[0]) / 60;
  assert.ok(2 * 30 * hoursADay <= 730, `${2 * 30 * hoursADay} hours`);
});

test('the last-day cron constant matches wrangler.toml', () => {
  assert.ok(crons.includes(LAST_DAY_CRON));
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
