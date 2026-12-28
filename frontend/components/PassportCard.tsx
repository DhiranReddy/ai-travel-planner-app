'use client';

import { format } from 'date-fns';
import { parseTimestamp } from '@/lib/utils';
import { type DigitalPassport, type PassportStamp } from '@/lib/passport-service';

interface PassportCardProps {
  passport: DigitalPassport;
  stamps: PassportStamp[];
  /** The cover when false, the two-page spread when true. The page owns the toggle button. */
  open: boolean;
  /** Makes the cover clickable (opens the booklet). */
  onToggle?: () => void;
}

/** Ink colours for the stamp impressions, all from the WandrAI palette plus two classic visa inks. */
const INKS = ['#0f5246', '#9a3b34', '#b08a52', '#344e86', '#0b2e28', '#6b4a8a'];
const SHAPES = ['rounded-full', 'rounded-[14px]', 'rounded-full', 'rounded-[6px]'];
const SLOTS = 6;

function stampDate(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : format(date, 'd MMM yyyy');
}

function InkStamp({ stamp, index }: { stamp: PassportStamp; index: number }) {
  const ink = INKS[index % INKS.length];
  const rotation = [-9, 6, -3, 11, -12, 4][index % 6];
  const date = stampDate(stamp.date_taken);
  const place = stamp.city || stamp.location_name || 'Arrived';
  return (
    <div
      className={`relative grid aspect-square w-full place-items-center border-[2.5px] p-1.5 text-center ${SHAPES[index % SHAPES.length]}`}
      style={{ borderColor: ink, color: ink, transform: `rotate(${rotation}deg)`, opacity: 0.82 }}
    >
      <span className={`pointer-events-none absolute inset-[3px] border ${SHAPES[index % SHAPES.length]}`} style={{ borderColor: ink }} aria-hidden />
      <span className="min-w-0 px-1 leading-tight">
        <span className={`line-clamp-2 break-words font-serif font-semibold ${place.length > 11 ? 'text-[10.5px]' : 'text-[13px]'}`}>{place}</span>
        {date && <span className="mt-0.5 block text-[9px] tabular-nums">{date}</span>}
        {stamp.country && <span className="block truncate text-[9px]">{stamp.country}</span>}
      </span>
    </div>
  );
}

/**
 * The traveller's passport booklet. Closed, it is a forest-green cover with brass foil;
 * open, a two-page spread with the holder's details on the left and ink stamps on the right.
 * The page decides when it opens, so the same card works in the app and on the shared page.
 */
export default function PassportCard({ passport, stamps, open, onToggle }: PassportCardProps) {
  const name = passport.user_name || 'Traveller';
  const number = `WA ${(passport.id || '000000').slice(-6).toUpperCase()}`;
  const joined = passport.member_since || passport.created_at;
  const since = joined ? format(parseTimestamp(joined), 'd MMM yyyy') : null;
  const shown = stamps.slice(0, SLOTS);
  const interactive = Boolean(onToggle);

  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggle}
        disabled={!interactive}
        // The page's "Open passport" button is the accessible control; the cover is a mouse shortcut.
        tabIndex={-1}
        aria-hidden
        className="group relative block aspect-[71/100] w-full max-w-[210px] animate-book-close overflow-hidden rounded-[22px] rounded-l-[10px] text-left shadow-[0_30px_60px_-28px_rgb(11_46_40/.7),0_2px_0_0_#123c34] transition-transform duration-300 ease-out hover:-translate-y-1 disabled:cursor-default disabled:hover:translate-y-0 sm:max-w-[312px]"
        style={{ background: 'radial-gradient(120% 80% at 30% 0%, #164a40 0%, #0b2e28 55%, #082420 100%)' }}
      >
        {/* spine and foil frame */}
        <span className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/25 to-transparent" aria-hidden />
        <span className="absolute inset-4 rounded-[14px] border border-brass/45" aria-hidden />
        {/* A column, not fixed offsets, so nothing overlaps when the cover shrinks on small phones. */}
        <span className="absolute inset-0 flex flex-col items-center justify-between px-8 pb-9 pt-12 text-center sm:pt-14">
          <span className="text-[13px] text-brass">WandrAI</span>
          <span className="flex flex-col items-center">
            <span className="grid h-20 w-20 place-items-center rounded-full border border-brass/60 sm:h-24 sm:w-24">
              <span className="grid h-[66px] w-[66px] place-items-center rounded-full border border-dashed border-brass/45 sm:h-[78px] sm:w-[78px]">
                <svg viewBox="2.5 4.5 27 21.5" fill="none" className="h-8 w-10 text-brass sm:h-9 sm:w-11" aria-hidden>
                  <path d="M6.6 10.2c1.5 6 2.6 13.3 5 13.3 2.3 0 3-8.6 4.4-8.6s2.1 8.6 4.4 8.6c2.4 0 3.5-7.3 5-13.3" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="6.6" cy="9" r="2.3" fill="#0d342e" stroke="currentColor" strokeWidth={1.3} />
                  <circle cx="25.4" cy="8.6" r="2.5" fill="currentColor" />
                </svg>
              </span>
            </span>
            <span className="mt-6 font-serif text-[30px] leading-none text-[#e3cfa6] sm:mt-8 sm:text-[34px]">Passport</span>
            <span className="mt-3 max-w-full truncate text-sm text-white/70">{name}</span>
          </span>
          <span className="text-xs text-brass">{stamps.length === 1 ? '1 stamp' : `${stamps.length} stamps`}</span>
        </span>
        {interactive && (
          <span className="absolute inset-x-0 bottom-0 h-1 origin-left scale-x-0 bg-brass/70 transition-transform duration-500 ease-out group-hover:scale-x-100" aria-hidden />
        )}
      </button>
    );
  }

  const stats = [
    ['Countries', passport.total_countries],
    ['Cities', passport.total_cities],
    ['Trips', passport.total_trips],
    ['Stamps', passport.total_stamps],
  ] as const;

  return (
    <div className="w-full max-w-[780px] origin-left animate-book-open">
      <div className="relative grid overflow-hidden rounded-[20px] border border-line bg-white shadow-[0_30px_60px_-30px_rgb(11_46_40/.45)] grid-cols-1 md:grid-cols-2">
        {/* fold */}
        <span className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-10 -translate-x-1/2 bg-gradient-to-r from-transparent via-black/[.06] to-transparent md:block" aria-hidden />

        {/* left page: holder */}
        <section
          aria-label="Passport holder"
          className="relative flex min-w-0 flex-col justify-between gap-8 border-b border-line p-5 sm:p-8 md:border-b-0"
          style={{ backgroundImage: 'repeating-radial-gradient(circle at 0 100%, transparent 0 14px, rgb(15 82 70 / .045) 14px 15px)' }}
        >
          <div>
            <p className="text-xs text-muted">Holder</p>
            <div className="mt-3 flex items-center gap-4">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-forest font-serif text-3xl text-[#e3cfa6] sm:h-16 sm:w-16">
                {name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate font-serif text-2xl leading-tight text-neutral-950">{name}</p>
                <p className="mt-1 text-xs text-muted">
                  Passport no. <span className="tabular-nums text-neutral-700">{number}</span>
                </p>
                {since && <p className="text-xs text-muted">Member since {since}</p>}
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-4 divide-x divide-line rounded-2xl border border-line bg-white/80">
            {stats.map(([label, value]) => (
              <div key={label} className="min-w-0 px-1 py-3 text-center sm:px-2">
                <dt className="truncate text-[10px] text-muted sm:text-[11px]">{label}</dt>
                <dd className="mt-0.5 font-serif text-2xl tabular-nums text-neutral-950">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="flex items-end justify-between border-t border-line pt-3">
            <span className="text-[11px] text-muted">Holder&apos;s signature</span>
            <span className="font-serif text-lg italic text-neutral-800">{name}</span>
          </div>
        </section>

        {/* right page: stamps */}
        <section aria-label="Stamps" className="relative min-w-0 p-5 sm:p-8">
          <div className="flex items-baseline justify-between">
            <p className="text-xs text-muted">Entries</p>
            {stamps.length > SLOTS && <p className="text-xs text-muted">Showing {SLOTS} of {stamps.length}</p>}
          </div>
          <div className="mt-5 grid grid-cols-3 gap-4 sm:gap-5">
            {Array.from({ length: SLOTS }).map((_, i) =>
              shown[i] ? (
                <div key={shown[i].id} className="animate-stamp-in" style={{ animationDelay: `${180 + i * 70}ms` }}>
                  <InkStamp stamp={shown[i]} index={i} />
                </div>
              ) : (
                <span key={`empty-${i}`} className="aspect-square rounded-full border border-dashed border-line" aria-hidden />
              ),
            )}
          </div>
          {stamps.length === 0 && (
            <p className="mt-5 text-sm leading-6 text-muted">Stamps from your trip photos land on this page.</p>
          )}
        </section>
      </div>
    </div>
  );
}
