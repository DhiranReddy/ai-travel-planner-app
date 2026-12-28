'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { ChevronRight } from 'lucide-react';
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
    <div className="space-y-5 md:space-y-6 max-md:-mt-4">
      {/* Phones show the trip's name in the top bar; this header is for wider screens. */}
      <header className="hidden space-y-2 md:block">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm text-neutral-500 print:hidden">
          <Link href="/trips" className="hover:text-ink">My trips</Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          <Link href={base} className="max-w-[16rem] truncate hover:text-ink">{trip?.name ?? 'Trip'}</Link>
        </nav>
        {trip ? (
          <>
            <h1 className="animate-fade-in font-serif text-4xl leading-tight text-neutral-950">{trip.name}</h1>
            <p className="figures flex animate-fade-in flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-500">
              {destination && <span>{destination}</span>}
              <span>
                {format(parseISO(trip.start_date), 'd MMM')} to {format(parseISO(trip.end_date), 'd MMM yyyy')}
              </span>
            </p>
          </>
        ) : (
          <div className="h-10 w-64 animate-pulse rounded-lg bg-line" aria-hidden />
        )}
      </header>
      <TripSectionNav tripId={tripId} />
      <div>{children}</div>
    </div>
  );
}
