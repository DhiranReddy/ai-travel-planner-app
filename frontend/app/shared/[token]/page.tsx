'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, LockKeyhole, MapPin, Wallet } from 'lucide-react';
import { tripService } from '@/lib/trip-service';

interface SharedTrip {
  name: string;
  origin?: string;
  destinations: string[];
  start_date?: string;
  end_date?: string;
  description?: string;
  budget?: number;
  daily_schedule: Array<{
    day?: number;
    date?: string;
    theme?: string;
    activities?: Array<{ time?: string; activity?: string; title?: string; location?: string; notes?: string }>;
    restaurants?: Array<{ meal?: string; name?: string; address?: string; tip?: string }>;
    attractions?: Array<{ name?: string; address?: string; tip?: string }>;
  }>;
}

export default function SharedTripPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const { data: trip, isLoading, error } = useQuery<SharedTrip>({
    queryKey: ['shared-trip', token],
    queryFn: () => tripService.getSharedTrip(token),
    enabled: Boolean(token),
    retry: false,
  });

  const accessMutation = useMutation({
    mutationFn: () => tripService.accessPasswordProtectedTrip(token, password),
    onSuccess: (data) => {
      setPasswordError('');
      queryClient.setQueryData(['shared-trip', token], data);
    },
    onError: (requestError: any) => {
      setPasswordError(requestError.response?.data?.detail || 'The password was not accepted. Try again.');
    },
  });

  const submitPassword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordError('');
    accessMutation.mutate();
  };

  const status = (error as any)?.response?.status;

  if (isLoading) {
    return <main className="grid min-h-screen place-items-center bg-[#f8f8f8] text-[#292928]">Loading shared trip…</main>;
  }

  if (!trip && status === 428) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f8f8f8] px-4 py-10 text-[#292928]">
        <form onSubmit={submitPassword} className="w-full max-w-md rounded-3xl border border-black/10 bg-white p-7 shadow-sm">
          <LockKeyhole className="h-8 w-8" />
          <h1 className="mt-5 text-2xl font-semibold">Password protected trip</h1>
          <p className="mt-2 text-sm text-[#777773]">Enter the password provided by the trip owner to view this itinerary.</p>
          <label htmlFor="share-password" className="mt-6 block text-sm font-medium">Password</label>
          <input id="share-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-black/15 px-4 py-3 outline-none focus:ring-2 focus:ring-[#c3f832]" />
          {passwordError && <p role="alert" className="mt-2 text-sm text-red-700">{passwordError}</p>}
          <button type="submit" disabled={accessMutation.isPending} className="mt-5 w-full rounded-xl bg-[#292928] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">{accessMutation.isPending ? 'Checking…' : 'View trip'}</button>
        </form>
      </main>
    );
  }

  if (!trip) {
    const message = status === 403
      ? 'The trip owner has disabled viewing for this link.'
      : 'This share link is invalid or has been revoked.';
    return (
      <main className="grid min-h-screen place-items-center bg-[#f8f8f8] px-4 text-center text-[#292928]">
        <div className="max-w-md rounded-3xl border border-black/10 bg-white p-8">
          <h1 className="text-2xl font-semibold">Trip unavailable</h1>
          <p className="mt-3 text-sm text-[#777773]">{message}</p>
          <Link href="/" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold"><ArrowLeft className="h-4 w-4" /> WandrAI home</Link>
        </div>
      </main>
    );
  }

  const dates = trip.start_date && trip.end_date
    ? `${new Date(trip.start_date).toLocaleDateString()} – ${new Date(trip.end_date).toLocaleDateString()}`
    : null;

  return (
    <main className="min-h-screen bg-[#f8f8f8] px-4 py-8 text-[#292928] sm:px-6">
      <div className="mx-auto max-w-4xl">
        <Link href="/" className="inline-flex items-center gap-2 text-sm text-[#777773] hover:text-[#292928"><ArrowLeft className="h-4 w-4" /> WandrAI</Link>
        <article className="mt-6 overflow-hidden rounded-3xl border border-black/10 bg-white">
          <header className="border-b border-black/10 p-6 sm:p-9">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#777773]">Shared trip</p>
            <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">{trip.name}</h1>
            {trip.description && <p className="mt-3 max-w-2xl text-sm leading-6 text-[#777773]">{trip.description}</p>}
            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-3 text-sm text-[#555550]">
              {trip.destinations?.length > 0 && <span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4" />{trip.destinations.join(' · ')}</span>}
              {dates && <span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4" />{dates}</span>}
              {trip.budget != null && <span className="inline-flex items-center gap-2"><Wallet className="h-4 w-4" />Budget estimate: ${trip.budget.toLocaleString()}</span>}
            </div>
          </header>
          <section className="p-6 sm:p-9">
            <h2 className="text-xl font-semibold">Itinerary</h2>
            {trip.daily_schedule?.length ? (
              <div className="mt-5 space-y-5">
                {trip.daily_schedule.map((day, index) => (
                  <section key={`${day.day ?? index}-${day.date ?? ''}`} className="rounded-2xl border border-black/10 p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#777773]">Day {day.day ?? index + 1}{day.date ? ` · ${new Date(day.date).toLocaleDateString()}` : ''}</p>
                    {day.theme && <h3 className="mt-1 text-lg font-semibold">{day.theme}</h3>}
                    <ul className="mt-4 space-y-4">
                      {day.activities?.map((activity, itemIndex) => <li key={`activity-${itemIndex}`} className="border-l-2 border-[#c3f832] pl-3"><p className="text-sm font-medium">{activity.time ? `${activity.time} · ` : ''}{activity.activity || activity.title || 'Activity'}</p>{activity.location && <p className="mt-1 text-xs text-[#777773]">{activity.location}</p>}{activity.notes && <p className="mt-1 text-xs text-[#777773]">{activity.notes}</p>}</li>)}
                      {day.attractions?.map((place, itemIndex) => <li key={`attraction-${itemIndex}`} className="border-l-2 border-[#c3f832] pl-3"><p className="text-sm font-medium">{place.name}</p>{place.address && <p className="mt-1 text-xs text-[#777773]">{place.address}</p>}</li>)}
                      {day.restaurants?.map((place, itemIndex) => <li key={`restaurant-${itemIndex}`} className="border-l-2 border-[#c3f832] pl-3"><p className="text-sm font-medium">{place.meal ? `${place.meal} · ` : ''}{place.name}</p>{place.address && <p className="mt-1 text-xs text-[#777773]">{place.address}</p>}</li>)}
                    </ul>
                  </section>
                ))}
              </div>
            ) : <p className="mt-4 text-sm text-[#777773]">The owner has not added itinerary details yet.</p>}
            <p className="mt-7 border-t border-black/10 pt-4 text-xs text-[#777773]">Travel details are shared by the trip owner. Confirm venue details and prices with providers before travel.</p>
          </section>
        </article>
      </div>
    </main>
  );
}
