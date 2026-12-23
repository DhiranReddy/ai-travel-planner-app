'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { tripService } from '@/lib/trip-service';
import TripSectionNav from '@/components/TripSectionNav';
import { usePageTitle } from '@/lib/use-page-title';

const SECTION_TITLES: Record<string, string> = {
  itinerary: 'Itinerary',
  expenses: 'Expenses',
  participants: 'People',
  voting: 'Voting',
  'planning-tools': 'Tools',
  questionnaires: 'Questionnaires',
  photos: 'Photos',
  files: 'Files',
  timeline: 'Timeline',
  analytics: 'Spending',
  edit: 'Edit trip',
  preferences: 'Preferences',
};

/**
 * Every trip page shares one header: breadcrumb, trip name and the section tabs.
 * The overview draws its own photo hero (with the same tabs), and the edit form
 * stands alone, so those two only get the page title.
 */
export default function TripLayout({ children }: { children: React.ReactNode }) {
  const params = useParams();
  const pathname = usePathname() || '';
  const tripId = params?.id as string;
  const base = `/trips/${tripId}`;
  const section = pathname.slice(base.length + 1).split('/')[0];
  const standalone = !section || section === 'edit' || section === 'preferences';

  const { data: trip, isError } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  const sectionTitle = SECTION_TITLES[section];
  usePageTitle([sectionTitle, trip?.name]);

  if (standalone || isError) return <>{children}</>;

  const destination = trip?.destinations?.[0] || trip?.destination;

  return (
    <div className="space-y-5 md:space-y-6">
      <header className="space-y-2">
        <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-sm text-neutral-500 md:flex print:hidden">
          <Link href="/trips" className="hover:text-ink">My trips</Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          <Link href={base} className="max-w-[16rem] truncate hover:text-ink">{trip?.name ?? 'Trip'}</Link>
        </nav>
        {trip ? (
          <div className="flex items-center gap-3">
            {/* Phones: one compact row, back to the trip, so the section starts near the top. */}
            <Link
              href={base}
              aria-label={`Back to ${trip.name}`}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line text-ink md:hidden print:hidden"
            >
              <ArrowLeft className="h-[18px] w-[18px]" aria-hidden />
            </Link>
            <div className="min-w-0">
              <h1 className="animate-fade-in truncate font-serif text-xl leading-tight text-neutral-950 md:whitespace-normal md:text-4xl">{trip.name}</h1>
              <p className="figures flex animate-fade-in flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-neutral-500 md:mt-2 md:gap-x-4 md:text-sm">
                {destination && <span className="truncate">{destination}</span>}
                <span className="whitespace-nowrap">
                  {format(parseISO(trip.start_date), 'd MMM')} to {format(parseISO(trip.end_date), 'd MMM yyyy')}
                </span>
              </p>
            </div>
          </div>
        ) : (
          <div className="h-10 w-64 animate-pulse rounded-lg bg-line" aria-hidden />
        )}
      </header>
      <TripSectionNav tripId={tripId} />
      <div>{children}</div>
    </div>
  );
}
