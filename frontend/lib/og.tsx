// Link-preview cards (WhatsApp, iMessage, X…) drawn with next/og. Server-only.
import { ImageResponse } from 'next/og';
import { format, parseISO } from 'date-fns';

export const OG_SIZE = { width: 1200, height: 630 };
const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, '');

export interface SharedPreview { name: string; destinations: string[]; start_date?: string; end_date?: string }

// Only an open link has a preview; password-protected (428), revoked or missing trips return null.
export async function getSharedPreview(token: string): Promise<SharedPreview | null> {
  try {
    const res = await fetch(`${API_URL}/trips/shared/${encodeURIComponent(token)}`, { next: { revalidate: 300 } });
    if (!res.ok) return null;
    const trip = await res.json();
    return trip?.name ? trip : null;
  } catch {
    return null;
  }
}

export function tripDates(trip: SharedPreview): string {
  try {
    if (!trip.start_date) return '';
    const start = parseISO(trip.start_date);
    if (!trip.end_date) return format(start, 'd MMM yyyy');
    const end = parseISO(trip.end_date);
    return format(start, 'yyyy-MM') === format(end, 'yyyy-MM')
      ? `${format(start, 'd')}–${format(end, 'd MMM yyyy')}`
      : `${format(start, 'd MMM')} – ${format(end, 'd MMM yyyy')}`;
  } catch {
    return '';
  }
}

// The brand serif, fetched once per server instance; falls back to the built-in sans if Google is unreachable.
let serif: Promise<ArrayBuffer | null> | undefined;
function loadSerif() {
  serif ??= (async () => {
    try {
      const css = await (await fetch('https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@72,500', {
        headers: { 'User-Agent': 'Mozilla/4.0' }, // old UA makes Google serve TTF, which next/og can read
      })).text();
      const url = css.match(/src: url\((.+?)\)/)?.[1];
      return url ? await (await fetch(url)).arrayBuffer() : null;
    } catch {
      return null;
    }
  })();
  return serif;
}

const FOREST = '#0b2e28';
const CREAM = '#f3ece1';
const GOLD = '#c9a46b';

function Mark() {
  return (
    <svg width="64" height="64" viewBox="0 0 32 32">
      <rect width="32" height="32" rx="8.5" fill={CREAM} />
      <path d="M6.6 10.2c1.5 6 2.6 13.3 5 13.3 2.3 0 3-8.6 4.4-8.6s2.1 8.6 4.4 8.6c2.4 0 3.5-7.3 5-13.3" stroke={FOREST} strokeWidth="2.9" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="6.6" cy="9" r="2.5" fill={CREAM} stroke={FOREST} strokeWidth="1.9" />
      <circle cx="25.4" cy="8.6" r="3" fill={GOLD} />
    </svg>
  );
}

// headline in the serif, one supporting line, footer with the brand.
export async function renderCard({ headline, detail, footer }: { headline: string; detail: string; footer: string }) {
  const font = await loadSerif();
  const size = headline.length > 34 ? 76 : headline.length > 20 ? 92 : 112;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '72px 80px', background: FOREST, color: CREAM }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <Mark />
          <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: -0.5 }}>WandrAI</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ fontFamily: font ? 'Newsreader' : undefined, fontSize: size, lineHeight: 1.02, letterSpacing: -2, maxWidth: 1000 }}>
            {headline.length > 60 ? `${headline.slice(0, 58)}…` : headline}
          </div>
          {detail && <div style={{ fontSize: 34, color: GOLD }}>{detail}</div>}
        </div>
        <div style={{ fontSize: 26, opacity: 0.7 }}>{footer}</div>
      </div>
    ),
    { ...OG_SIZE, fonts: font ? [{ name: 'Newsreader', data: font, weight: 500, style: 'normal' }] : undefined },
  );
}

export const siteCard = () =>
  renderCard({
    headline: 'Plan less. Wander more.',
    detail: 'Day-by-day trip plans, made for groups',
    footer: 'wandrai.dhiranreddy.cyou',
  });
